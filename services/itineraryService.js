'use strict';

const axios = require('axios');
const openaiService = require('./openaiService');
const amadeusService = require('./amadeusService');
const { AppError } = require('./errors');

// Geocodificação Nominatim (OpenStreetMap): API real, sem chave.
const getCoordinates = async (address) => {
  const response = await axios.get('https://nominatim.openstreetmap.org/search', {
    params: { format: 'json', limit: 1, q: address },
    headers: { 'User-Agent': 'RoteirizAI/1.0 (planeamento de viagens)' },
    timeout: 5000,
  });
  if (Array.isArray(response.data) && response.data.length > 0) {
    return {
      lat: parseFloat(response.data[0].lat),
      lon: parseFloat(response.data[0].lon),
      displayName: response.data[0].display_name,
    };
  }
  return null;
};

// Sem modo demo e sem dados fictícios: cada secção vem da API real
// correspondente ou fica a null com um aviso explícito em `warnings`.
const generateFullPlan = async (tripDetails) => {
  const { origin, destination, startDate, endDate, people } = tripDetails;
  const warnings = [];

  // Falha rápida e clara se não houver chave de IA (o roteiro é o núcleo).
  if (!openaiService.isConfigured()) {
    throw new AppError(
      'MISSING_AI_KEY',
      'Chave de IA em falta: defina GROQ_API_KEY (ou OPENAI_API_KEY) no ficheiro .env do backend. Sem chave não é gerado nenhum roteiro.',
      503
    );
  }

  let coordinates = null;
  try {
    coordinates = await getCoordinates(destination);
    if (!coordinates) {
      warnings.push(`Não foi possível localizar "${destination}" no mapa (Nominatim).`);
    }
  } catch {
    warnings.push('Geocodificação (Nominatim) indisponível neste momento; mapa sem localização.');
  }

  const aiData = await openaiService.generateItinerary(tripDetails);

  let accommodations = null;
  let transports = null;

  if (!amadeusService.isConfigured()) {
    warnings.push(
      'Chaves Amadeus em falta (AMADEUS_CLIENT_ID/AMADEUS_CLIENT_SECRET): voos e hotéis reais não foram consultados.'
    );
  } else {
    let originCode = null;
    let destCode = null;
    try {
      originCode = await amadeusService.getCityCode(origin);
      destCode = await amadeusService.getCityCode(destination);
    } catch (error) {
      warnings.push(error.message);
    }

    if (destCode) {
      try {
        accommodations = await amadeusService.getHotelOffers(destCode, {
          checkInDate: startDate,
          checkOutDate: endDate,
          adults: people,
        });
        if (accommodations.length === 0) {
          warnings.push('A Amadeus não devolveu ofertas de hotéis para este destino e datas.');
        }
      } catch (error) {
        warnings.push(error.message);
      }
    } else if (amadeusService.isConfigured()) {
      warnings.push(`A Amadeus não encontrou código de cidade para "${destination}"; hotéis não consultados.`);
    }

    if (originCode && destCode) {
      try {
        transports = await amadeusService.getFlightOffers(
          originCode,
          destCode,
          startDate,
          people
        );
        if (transports.length === 0) {
          warnings.push('A Amadeus não devolveu ofertas de voos para esta rota e data.');
        }
      } catch (error) {
        warnings.push(error.message);
      }
    } else if (amadeusService.isConfigured()) {
      warnings.push('Sem códigos de cidade Amadeus para origem/destino; voos não consultados.');
    }
  }

  return {
    summary: `Roteiro: ${origin} → ${destination}`,
    coordinates,
    accommodations,
    transports,
    practicalInfo: aiData.practicalInfo,
    itinerary: aiData.itinerary,
    recommendations: aiData.recommendations,
    warnings,
  };
};

module.exports = { generateFullPlan, getCoordinates };
