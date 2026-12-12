'use strict';

const axios = require('axios');
const openaiService = require('./openaiService');
const travelpayoutsService = require('./travelpayoutsService');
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

  // Hospedagem: sem fonte real disponível (a API de hotéis da
  // Travelpayouts, Hotellook, foi encerrada a 20/10/2025) — fica a null
  // com o motivo em warnings, nunca inventada.
  const accommodations = null;
  warnings.push(travelpayoutsService.HOTELS_WARNING);

  let transports = null;
  let flightsPriceNote = null;

  if (!travelpayoutsService.isConfigured()) {
    warnings.push(
      'Token Travelpayouts em falta (TRAVELPAYOUTS_TOKEN): voos reais não foram consultados.'
    );
  } else {
    let originCode = null;
    let destCode = null;
    try {
      originCode = await travelpayoutsService.getCityCode(origin);
      destCode = await travelpayoutsService.getCityCode(destination);
    } catch (error) {
      warnings.push(error.message);
    }

    if (originCode && destCode) {
      try {
        transports = await travelpayoutsService.getFlightOffers(
          originCode,
          destCode,
          { departureDate: startDate, returnDate: endDate, people }
        );
        flightsPriceNote = travelpayoutsService.PRICE_NOTE;
        if (transports.length === 0) {
          warnings.push(
            'A Travelpayouts/Aviasales não devolveu preços de voos em cache para esta rota e datas (a cache depende de pesquisas recentes de utilizadores).'
          );
        }
      } catch (error) {
        warnings.push(error.message);
      }
    } else {
      warnings.push(
        'Sem códigos IATA para origem/destino (autocomplete Travelpayouts); voos não consultados.'
      );
    }
  }

  return {
    summary: `Roteiro: ${origin} → ${destination}`,
    coordinates,
    accommodations,
    transports,
    flightsPriceNote,
    practicalInfo: aiData.practicalInfo,
    itinerary: aiData.itinerary,
    recommendations: aiData.recommendations,
    warnings,
  };
};

module.exports = { generateFullPlan, getCoordinates };
