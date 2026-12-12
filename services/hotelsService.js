'use strict';

const axios = require('axios');
const { AppError, hasRealValue } = require('./errors');

// Hospedagem real via SerpApi (engine google_hotels): dados reais do
// Google Hotels para destino/datas/adultos — nome, preço por noite e
// total da estadia, avaliação e nº de comentários quando o Google os
// devolve, classe do hotel, comodidades, imagem e link. Nada é
// inventado: campos que a API não devolve ficam a null e propriedades
// sem nome ou sem qualquer preço são descartadas. Os anúncios pagos
// (campo `ads` da resposta) nunca são mapeados — só `properties`.
//
// Porquê a SerpApi: plano Free real e renovável (250 pesquisas/mês,
// até 50/hora, registo gratuito sem cartão — verificado em 12/12/2026),
// 1 pesquisa por plano gerado. Alternativas avaliadas e rejeitadas:
// LiteAPI/Nuitee só é gratuita em sandbox (dados de teste, não reais;
// produção exige cartão e carteira financiada), Booking.com Demand API
// e Expedia Rapid exigem contrato/aprovação de parceiro, e as APIs de
// hotéis da RapidAPI têm tiers gratuitos de ~10–20 pedidos/mês.
// A Hotellook (Travelpayouts) foi encerrada a 20/10/2025.
//
// Autenticação: a SerpApi só aceita a chave no parâmetro `api_key`.
// Nunca registar o URL completo em logs (conteria a chave).
const PRICE_NOTE =
  'Preços de hospedagem do Google Hotels via SerpApi: valores reais devolvidos na consulta para as datas e o número de adultos indicados (máx. 6 adultos por consulta). Confirme disponibilidade, impostos/taxas e o total final no link antes de reservar.';

const MISSING_KEY_WARNING =
  'Chave de hotéis em falta (HOTELS_API_KEY): hospedagem real não foi consultada. Crie a conta gratuita da SerpApi (250 pesquisas/mês, sem cartão) e defina HOTELS_API_KEY no .env do backend — sem chave, não mostramos hotéis inventados.';

// HOTELS_API_KEY é o nome principal; SERPAPI_API_KEY é aceite como alias.
const getApiKey = () => {
  if (hasRealValue(process.env.HOTELS_API_KEY)) {
    return process.env.HOTELS_API_KEY.trim();
  }
  if (hasRealValue(process.env.SERPAPI_API_KEY)) {
    return process.env.SERPAPI_API_KEY.trim();
  }
  return null;
};

const isConfigured = () => getApiKey() !== null;

const requireApiKey = () => {
  const key = getApiKey();
  if (!key) {
    throw new AppError(
      'MISSING_HOTELS_API_KEY',
      'Chave de hotéis em falta: defina HOTELS_API_KEY (chave gratuita da SerpApi, engine Google Hotels) no ficheiro .env do backend para consultar hospedagem real.',
      503
    );
  }
  return key;
};

// O Google Hotels exige check-out posterior ao check-in. Viagens de um
// só dia (fim = início) consultam 1 noite: check-out = check-in + 1.
const normalizeStayDates = (checkInDate, checkOutDate) => {
  const checkIn = String(checkInDate || '');
  let checkOut = String(checkOutDate || '');
  if (!checkOut || checkOut <= checkIn) {
    const next = new Date(`${checkIn}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    checkOut = next.toISOString().slice(0, 10);
  }
  const nights = Math.round(
    (new Date(`${checkOut}T00:00:00Z`) - new Date(`${checkIn}T00:00:00Z`)) /
      86400000
  );
  return { checkInDate: checkIn, checkOutDate: checkOut, nights };
};

const MAX_ADULTS = 6; // limite da engine google_hotels da SerpApi

const buildSearchParams = (
  destination,
  { checkInDate, checkOutDate, people = 1, currency = 'EUR' } = {}
) => {
  const stay = normalizeStayDates(checkInDate, checkOutDate);
  const adults = Math.min(
    Math.max(parseInt(people, 10) || 1, 1),
    MAX_ADULTS
  );
  return {
    engine: 'google_hotels',
    q: `hotéis em ${String(destination || '').trim()}`,
    check_in_date: stay.checkInDate,
    check_out_date: stay.checkOutDate,
    adults,
    currency,
    gl: 'pt',
    hl: 'pt',
    sort_by: 3, // preço mais baixo primeiro (ordenação do Google)
  };
};

const amountOrNull = (value) => {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
};

const httpsLinkOrNull = (value) => {
  if (!value || typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
};

// Converte `properties` reais da SerpApi/Google Hotels. Só campos que a
// API devolve: sem rating/classe/comodidades inventados (null/[] quando
// ausentes). Ordenado pelo preço real mais baixo (total, senão/noite).
const mapHotelOffers = (properties, { currency = 'EUR', nights = null } = {}) =>
  (Array.isArray(properties) ? properties : [])
    .filter((property) => property && typeof property.name === 'string' && property.name.trim())
    .map((property) => {
      const perNight = amountOrNull(property.rate_per_night?.extracted_lowest);
      const total = amountOrNull(property.total_rate?.extracted_lowest);
      return {
        name: property.name.trim(),
        type: property.type || null,
        pricePerNight: perNight
          ? { amount: perNight, currency }
          : null,
        totalPrice: total ? { amount: total, currency } : null,
        nights,
        rating: Number.isFinite(Number(property.overall_rating))
          ? Number(property.overall_rating)
          : null,
        reviews: Number.isFinite(Number(property.reviews))
          ? Number(property.reviews)
          : null,
        hotelClass: Number.isFinite(Number(property.extracted_hotel_class))
          ? Number(property.extracted_hotel_class)
          : null,
        amenities: Array.isArray(property.amenities)
          ? property.amenities.filter((item) => typeof item === 'string').slice(0, 6)
          : [],
        image: httpsLinkOrNull(property.images?.[0]?.thumbnail),
        coordinates:
          Number.isFinite(Number(property.gps_coordinates?.latitude)) &&
          Number.isFinite(Number(property.gps_coordinates?.longitude))
            ? {
                lat: Number(property.gps_coordinates.latitude),
                lon: Number(property.gps_coordinates.longitude),
              }
            : null,
        link: httpsLinkOrNull(property.link),
        source: 'Google Hotels via SerpApi',
        priceNote: PRICE_NOTE,
      };
    })
    .filter((hotel) => hotel.pricePerNight || hotel.totalPrice)
    .sort((a, b) => {
      const priceA = a.totalPrice?.amount ?? a.pricePerNight?.amount ?? Infinity;
      const priceB = b.totalPrice?.amount ?? b.pricePerNight?.amount ?? Infinity;
      return priceA - priceB;
    })
    .slice(0, 6);

const getHotelOffers = async (
  destination,
  { checkInDate, checkOutDate, people = 1, currency = 'EUR' } = {}
) => {
  const apiKey = requireApiKey();
  const params = buildSearchParams(destination, {
    checkInDate,
    checkOutDate,
    people,
    currency,
  });
  const { nights } = normalizeStayDates(checkInDate, checkOutDate);
  let data;
  try {
    const response = await axios.get('https://serpapi.com/search.json', {
      params: { ...params, api_key: apiKey },
      timeout: 20000,
    });
    data = response.data;
  } catch (error) {
    const status = error?.response?.status;
    const detail = status ? ` (HTTP ${status})` : '';
    // Mensagem sem URL nem chave: só o estado HTTP, quando existe.
    throw new AppError(
      'HOTELS_UPSTREAM_ERROR',
      `Falha ao consultar hospedagem (SerpApi/Google Hotels)${detail}. Verifique a chave HOTELS_API_KEY e a quota do plano (Free: 250 pesquisas/mês, 50/hora).`,
      502
    );
  }
  if (!data || data.error) {
    throw new AppError(
      'HOTELS_UPSTREAM_ERROR',
      'Falha ao consultar hospedagem (SerpApi/Google Hotels): a API devolveu um erro. Verifique a chave HOTELS_API_KEY e a quota do plano (Free: 250 pesquisas/mês, 50/hora).',
      502
    );
  }
  return mapHotelOffers(data.properties, { currency, nights });
};

module.exports = {
  isConfigured,
  getHotelOffers,
  mapHotelOffers,
  buildSearchParams,
  normalizeStayDates,
  PRICE_NOTE,
  MISSING_KEY_WARNING,
  MAX_ADULTS,
};
