'use strict';

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const openaiService = require('../services/openaiService');
const amadeusService = require('../services/amadeusService');

const KEY_VARS = [
  'GROQ_API_KEY',
  'OPENAI_API_KEY',
  'AMADEUS_CLIENT_ID',
  'AMADEUS_CLIENT_SECRET',
];

beforeEach(() => {
  for (const name of KEY_VARS) delete process.env[name];
});

test('sem chave de IA: isConfigured é falso e generateItinerary falha com erro claro', async () => {
  assert.equal(openaiService.isConfigured(), false);
  await assert.rejects(
    () =>
      openaiService.generateItinerary({
        origin: 'Lisboa',
        destination: 'Porto',
        startDate: '2026-03-15',
        endDate: '2026-03-18',
        people: 2,
      }),
    (error) => error.code === 'MISSING_AI_KEY' && error.status === 503
  );
});

test('placeholders do .env.example contam como chave em falta', () => {
  process.env.GROQ_API_KEY = 'gsk_XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX';
  process.env.AMADEUS_CLIENT_ID = 'SEU_AMADEUS_CLIENT_ID_AQUI';
  process.env.AMADEUS_CLIENT_SECRET = 'SUA_AMADEUS_CLIENT_SECRET_AQUI';
  assert.equal(openaiService.isConfigured(), false);
  assert.equal(amadeusService.isConfigured(), false);
});

test('configuração de IA: Groq tem prioridade, OpenAI usa endpoint oficial', () => {
  process.env.OPENAI_API_KEY = 'sk-teste';
  let config = openaiService.getAiConfig();
  assert.equal(config.provider, 'OpenAI');
  assert.equal(config.baseURL, undefined);

  process.env.GROQ_API_KEY = 'gsk_teste';
  config = openaiService.getAiConfig();
  assert.equal(config.provider, 'Groq');
  assert.equal(config.baseURL, 'https://api.groq.com/openai/v1');
  assert.equal(config.model, 'llama-3.3-70b-versatile');
});

test('sem chaves Amadeus: funções falham com MISSING_AMADEUS_KEYS', async () => {
  assert.equal(amadeusService.isConfigured(), false);
  await assert.rejects(
    () => amadeusService.getCityCode('Porto'),
    (error) => error.code === 'MISSING_AMADEUS_KEYS'
  );
  await assert.rejects(
    () => amadeusService.getFlightOffers('LIS', 'OPO', '2026-03-15', 2),
    (error) => error.code === 'MISSING_AMADEUS_KEYS'
  );
});

test('mapHotelOffers usa só dados reais da oferta, sem rating inventado', () => {
  const data = [
    {
      hotel: { name: 'Hotel B', hotelId: 'HB' },
      offers: [
        {
          price: { total: '300.00', currency: 'EUR' },
          checkInDate: '2026-03-15',
          checkOutDate: '2026-03-18',
          room: { description: { text: 'Quarto duplo' } },
          boardType: 'ROOM_ONLY',
        },
        { price: { total: '250.00', currency: 'EUR' } },
      ],
    },
    {
      hotel: { name: 'Hotel A', hotelId: 'HA' },
      offers: [{ price: { total: '120.00', currency: 'EUR' } }],
    },
    { hotel: { name: 'Sem ofertas', hotelId: 'HS' }, offers: [] },
  ];
  const result = amadeusService.mapHotelOffers(data);
  assert.equal(result.length, 2);
  assert.equal(result[0].name, 'Hotel A'); // ordenado por preço real
  assert.equal(result[1].price.total, '250.00'); // oferta mais barata do hotel
  assert.equal(result[1].price.currency, 'EUR');
  assert.equal('rating' in result[0], false);
  assert.equal('pros' in result[0], false);
});

test('mapFlightOffers expõe preço, duração e segmentos reais', () => {
  const data = [
    {
      price: { total: '89.99', currency: 'EUR' },
      itineraries: [
        {
          duration: 'PT1H5M',
          segments: [
            {
              departure: { iataCode: 'LIS', at: '2026-03-15T08:00:00' },
              arrival: { iataCode: 'OPO', at: '2026-03-15T09:05:00' },
              carrierCode: 'TP',
              number: '1924',
            },
          ],
        },
      ],
    },
  ];
  const [flight] = amadeusService.mapFlightOffers(data);
  assert.equal(flight.price.total, '89.99');
  assert.equal(flight.duration, '1h 5m');
  assert.equal(flight.stops, 0);
  assert.equal(flight.segments[0].from, 'LIS');
  assert.equal(flight.segments[0].carrier, 'TP');
});

test('formatDuration converte durações ISO 8601 da Amadeus', () => {
  assert.equal(amadeusService.formatDuration('PT2H50M'), '2h 50m');
  assert.equal(amadeusService.formatDuration('PT45M'), '45m');
  assert.equal(amadeusService.formatDuration('PT1H'), '1h');
});
