'use strict';

const axios = require('axios');
const { AppError, hasRealValue } = require('./errors');

// Travelpayouts (Aviasales Data API): preços reais de voos vindos da cache
// de pesquisas recentes dos utilizadores da Aviasales (o método principal
// devolve os bilhetes mais baratos encontrados nas últimas 48h; os dados são
// guardados até 7 dias). Não é disponibilidade ao vivo nem reserva: o preço
// é por adulto em classe económica e o total real confirma-se no link de
// reserva da Aviasales. Sem token, as funções lançam um erro claro; nunca
// são inventados preços, ratings ou ofertas.
//
// Hotéis: a API de hotéis da Travelpayouts era a Hotellook, encerrada a
// 20/10/2025; atualmente nenhuma marca de hotéis oferece API aos parceiros
// Travelpayouts. Por isso a hospedagem fica a null com um aviso honesto —
// sem alternativa fictícia.
const HOTELS_WARNING =
  'Hospedagem não consultada: a API de hotéis da Travelpayouts (Hotellook) foi encerrada a 20/10/2025 e, de momento, nenhuma marca de hotéis oferece API aos parceiros Travelpayouts. Sem fonte real, não mostramos hotéis inventados.';

const PRICE_NOTE =
  'Preços de voos da Travelpayouts/Aviasales: reais, mas de cache de pesquisas recentes (bilhetes mais baratos encontrados nas últimas 48h; dados guardados até 7 dias). Preço por adulto em classe económica — confirme o total real para o número de pessoas no link de reserva.';

const isConfigured = () => hasRealValue(process.env.TRAVELPAYOUTS_TOKEN);

const requireToken = () => {
  if (!isConfigured()) {
    throw new AppError(
      'MISSING_TRAVELPAYOUTS_TOKEN',
      'Token Travelpayouts em falta: defina TRAVELPAYOUTS_TOKEN no ficheiro .env do backend para consultar voos reais (Aviasales).',
      503
    );
  }
  return process.env.TRAVELPAYOUTS_TOKEN.trim();
};

const upstreamError = (context, error) => {
  const status = error?.response?.status;
  const detail = status ? ` (HTTP ${status})` : '';
  return new AppError(
    'TRAVELPAYOUTS_UPSTREAM_ERROR',
    `Falha ao consultar a Travelpayouts (${context})${detail}.`,
    502
  );
};

// Código IATA da cidade a partir do nome, via autocomplete público da
// Travelpayouts (sem token). Se o utilizador já escrever um código IATA
// de 3 letras, é usado diretamente.
const getCityCode = async (cityName) => {
  const term = String(cityName || '').trim();
  if (/^[A-Za-z]{3}$/.test(term)) return term.toUpperCase();
  let data;
  try {
    const response = await axios.get(
      'https://autocomplete.travelpayouts.com/places2',
      {
        params: { term, locale: 'pt', 'types[]': ['city', 'airport'] },
        timeout: 8000,
      }
    );
    data = response.data;
  } catch (error) {
    throw upstreamError('código da cidade', error);
  }
  const places = Array.isArray(data) ? data : [];
  const cities = places.filter((place) => place.type === 'city' && place.code);
  const exact = cities.find(
    (place) => place.name?.toLowerCase() === term.toLowerCase()
  );
  const best =
    exact ||
    cities.sort((a, b) => (b.weight || 0) - (a.weight || 0))[0] ||
    places.find((place) => place.code);
  return best ? best.code : null;
};

// Link de reserva da Aviasales: o campo `link` da API é relativo e junta-se
// a https://www.aviasales.com. O número de adultos vai codificado nos
// dígitos finais do caminho /search/ORIGEMddmmDESTINO[ddmm]adultos[crianças][bebés];
// ajustamos o dígito dos adultos ao número de pessoas pedido (máx. 9) para
// o total mostrado lá corresponder ao grupo. O marker de afiliado, se
// configurado, vai como parâmetro `marker`.
const buildBookingLink = (link, people = 1) => {
  if (!link || typeof link !== 'string') return null;
  let url;
  try {
    url = new URL(link, 'https://www.aviasales.com');
  } catch {
    return null;
  }
  const adults = Math.min(Math.max(parseInt(people, 10) || 1, 1), 9);
  url.pathname = url.pathname.replace(
    /^(\/search\/[A-Z]{3}\d{4}[A-Z]{3}(?:\d{4})?)(\d)(\d)?(\d)?$/,
    (match, route, _adults, children, infants) =>
      `${route}${adults}${children || ''}${infants || ''}`
  );
  if (hasRealValue(process.env.TRAVELPAYOUTS_MARKER)) {
    url.searchParams.set('marker', process.env.TRAVELPAYOUTS_MARKER.trim());
  }
  return url.toString();
};

// 80 -> '1h 20m'; 45 -> '45m'; 60 -> '1h'
const formatDurationMinutes = (minutes) => {
  const total = Number(minutes);
  if (!Number.isFinite(total) || total <= 0) return null;
  const hours = Math.floor(total / 60);
  const rest = Math.round(total % 60);
  const parts = [];
  if (hours) parts.push(`${hours}h`);
  if (rest) parts.push(`${rest}m`);
  return parts.join(' ') || null;
};

// Converte registos reais de prices_for_dates. Sem rating nem pros/cons:
// a API não os devolve e não são inventados. A frescura do preço
// (found_at/expires_at) só é exposta quando a API a fornece.
const mapFlightOffers = (data, { people = 1, currency = 'EUR' } = {}) =>
  (Array.isArray(data) ? data : [])
    .filter((item) => item && Number.isFinite(Number(item.price)))
    .map((item) => ({
      type: 'Avião',
      origin: item.origin || null,
      destination: item.destination || null,
      originAirport: item.origin_airport || item.origin || null,
      destinationAirport: item.destination_airport || item.destination || null,
      airline: item.airline || null,
      flightNumber: item.flight_number || null,
      departureAt: item.departure_at || null,
      returnAt: item.return_at || null,
      stops: Number.isFinite(Number(item.transfers)) ? Number(item.transfers) : null,
      returnStops: Number.isFinite(Number(item.return_transfers))
        ? Number(item.return_transfers)
        : null,
      duration: formatDurationMinutes(item.duration_to ?? item.duration),
      durationMinutes: Number.isFinite(Number(item.duration_to ?? item.duration))
        ? Number(item.duration_to ?? item.duration)
        : null,
      price: {
        total: Number(item.price),
        currency: (item.currency || currency).toUpperCase(),
        perAdult: true,
        cabin: 'economy',
      },
      priceNote: PRICE_NOTE,
      foundAt: item.found_at || null,
      expiresAt: item.expires_at || null,
      bookingLink: buildBookingLink(item.link, people),
    }))
    .sort((a, b) => a.price.total - b.price.total)
    .slice(0, 6);

const getFlightOffers = async (
  originCode,
  destinationCode,
  { departureDate, returnDate, people = 1, currency = 'eur' } = {}
) => {
  const token = requireToken();
  const oneWay = !returnDate || returnDate <= departureDate;
  const params = {
    origin: originCode,
    destination: destinationCode,
    departure_at: departureDate,
    one_way: oneWay,
    currency,
    sorting: 'price',
    limit: 10,
    page: 1,
  };
  if (!oneWay) params.return_at = returnDate;
  let data;
  try {
    const response = await axios.get(
      'https://api.travelpayouts.com/aviasales/v3/prices_for_dates',
      {
        params,
        headers: { 'X-Access-Token': token },
        timeout: 10000,
      }
    );
    data = response.data;
  } catch (error) {
    throw upstreamError('ofertas de voos', error);
  }
  if (!data || data.success === false) {
    throw new AppError(
      'TRAVELPAYOUTS_UPSTREAM_ERROR',
      `Falha ao consultar a Travelpayouts (ofertas de voos)${data?.error ? `: ${data.error}` : ''}.`,
      502
    );
  }
  return mapFlightOffers(data.data, { people, currency });
};

module.exports = {
  isConfigured,
  getCityCode,
  getFlightOffers,
  mapFlightOffers,
  buildBookingLink,
  formatDurationMinutes,
  HOTELS_WARNING,
  PRICE_NOTE,
};
