'use strict';

const Amadeus = require('amadeus');
const { AppError, hasRealValue } = require('./errors');

// Amadeus: só dados reais da API. Sem chaves, as funções lançam um erro
// claro; nunca são inventados preços, ratings ou ofertas.
const isConfigured = () =>
  hasRealValue(process.env.AMADEUS_CLIENT_ID) &&
  hasRealValue(process.env.AMADEUS_CLIENT_SECRET);

const getClient = () => {
  if (!isConfigured()) {
    throw new AppError(
      'MISSING_AMADEUS_KEYS',
      'Chaves Amadeus em falta: defina AMADEUS_CLIENT_ID e AMADEUS_CLIENT_SECRET no ficheiro .env do backend para consultar voos e hotéis reais.',
      503
    );
  }
  const options = {
    clientId: process.env.AMADEUS_CLIENT_ID,
    clientSecret: process.env.AMADEUS_CLIENT_SECRET,
  };
  // O SDK usa o ambiente de teste por omissão; AMADEUS_HOSTNAME=production
  // muda para o ambiente real quando as chaves forem de produção.
  if (process.env.AMADEUS_HOSTNAME) {
    options.hostname = process.env.AMADEUS_HOSTNAME;
  }
  return new Amadeus(options);
};

const upstreamError = (context, error) => {
  const status = error?.response?.statusCode;
  const detail = status ? ` (HTTP ${status})` : '';
  return new AppError(
    'AMADEUS_UPSTREAM_ERROR',
    `Falha ao consultar a Amadeus (${context})${detail}.`,
    502
  );
};

const getCityCode = async (cityName) => {
  const amadeus = getClient();
  try {
    const response = await amadeus.referenceData.locations.get({
      keyword: cityName,
      subType: Amadeus.location.city,
    });
    const location = (response.data || []).find((loc) => loc.iataCode);
    return location ? location.iataCode : null;
  } catch (error) {
    throw upstreamError('código da cidade', error);
  }
};

// Converte ofertas reais da Hotel Search API. Sem rating nem pros/cons:
// a API não os devolve nesta resposta e não são inventados.
const mapHotelOffers = (data) => {
  const hotels = (Array.isArray(data) ? data : [])
    .map((entry) => {
      const offers = Array.isArray(entry.offers) ? entry.offers : [];
      if (!entry.hotel?.name || offers.length === 0) return null;
      const cheapest = offers.reduce((best, offer) => {
        const total = parseFloat(offer.price?.total);
        if (!Number.isFinite(total)) return best;
        if (!best || total < parseFloat(best.price.total)) return offer;
        return best;
      }, null);
      if (!cheapest) return null;
      return {
        name: entry.hotel.name,
        hotelId: entry.hotel.hotelId || null,
        price: {
          total: cheapest.price.total,
          currency: cheapest.price.currency || null,
        },
        checkInDate: cheapest.checkInDate || null,
        checkOutDate: cheapest.checkOutDate || null,
        room:
          cheapest.room?.description?.text ||
          cheapest.room?.typeEstimated?.category ||
          null,
        boardType: cheapest.boardType || null,
      };
    })
    .filter(Boolean);

  return hotels
    .sort((a, b) => parseFloat(a.price.total) - parseFloat(b.price.total))
    .slice(0, 6);
};

const getHotelOffers = async (cityCode, { checkInDate, checkOutDate, adults }) => {
  const amadeus = getClient();
  let hotelIds;
  try {
    const list = await amadeus.referenceData.locations.hotels.byCity.get({
      cityCode,
    });
    hotelIds = (list.data || [])
      .map((hotel) => hotel.hotelId)
      .filter(Boolean)
      .slice(0, 12);
  } catch (error) {
    throw upstreamError('lista de hotéis', error);
  }
  if (hotelIds.length === 0) return [];

  try {
    const response = await amadeus.shopping.hotelOffersSearch.get({
      hotelIds: hotelIds.join(','),
      adults: String(adults),
      checkInDate,
      checkOutDate,
      roomQuantity: '1',
    });
    return mapHotelOffers(response.data);
  } catch (error) {
    throw upstreamError('ofertas de hotéis', error);
  }
};

// 'PT2H50M' -> '2h 50m'; 'PT45M' -> '45m'; 'PT1H' -> '1h'
const formatDuration = (iso) => {
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?$/.exec(String(iso || ''));
  if (!match) return String(iso || '');
  const [, hours, minutes] = match;
  const parts = [];
  if (hours) parts.push(`${hours}h`);
  if (minutes) parts.push(`${minutes}m`);
  return parts.join(' ') || '0m';
};

const mapFlightOffers = (data) =>
  (Array.isArray(data) ? data : []).map((offer) => {
    const itinerary = offer.itineraries?.[0] || {};
    const segments = (itinerary.segments || []).map((segment) => ({
      from: segment.departure?.iataCode || null,
      to: segment.arrival?.iataCode || null,
      departureAt: segment.departure?.at || null,
      arrivalAt: segment.arrival?.at || null,
      carrier: segment.carrierCode || null,
      flightNumber: segment.number || null,
    }));
    return {
      type: 'Avião',
      price: {
        total: offer.price?.total || null,
        currency: offer.price?.currency || null,
      },
      duration: formatDuration(itinerary.duration),
      stops: Math.max(segments.length - 1, 0),
      segments,
    };
  });

const getFlightOffers = async (originCode, destinationCode, date, people) => {
  const amadeus = getClient();
  try {
    const response = await amadeus.shopping.flightOffersSearch.get({
      originLocationCode: originCode,
      destinationLocationCode: destinationCode,
      departureDate: date,
      adults: String(people),
      max: 5,
    });
    return mapFlightOffers(response.data);
  } catch (error) {
    throw upstreamError('ofertas de voos', error);
  }
};

module.exports = {
  isConfigured,
  getCityCode,
  getHotelOffers,
  getFlightOffers,
  mapHotelOffers,
  mapFlightOffers,
  formatDuration,
};
