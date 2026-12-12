'use strict';

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const openaiService = require('../services/openaiService');
const travelpayoutsService = require('../services/travelpayoutsService');

const KEY_VARS = [
  'GROQ_API_KEY',
  'OPENAI_API_KEY',
  'TRAVELPAYOUTS_TOKEN',
  'TRAVELPAYOUTS_MARKER',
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

test('placeholders do .env.example contam como chave/token em falta', () => {
  process.env.GROQ_API_KEY = 'gsk_' + 'X'.repeat(48);
  process.env.TRAVELPAYOUTS_TOKEN = 'SEU_TRAVELPAYOUTS_TOKEN_AQUI';
  assert.equal(openaiService.isConfigured(), false);
  assert.equal(travelpayoutsService.isConfigured(), false);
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

test('sem token Travelpayouts: getFlightOffers falha com MISSING_TRAVELPAYOUTS_TOKEN', async () => {
  assert.equal(travelpayoutsService.isConfigured(), false);
  await assert.rejects(
    () =>
      travelpayoutsService.getFlightOffers('LIS', 'OPO', {
        departureDate: '2026-03-15',
        returnDate: '2026-03-18',
        people: 2,
      }),
    (error) => error.code === 'MISSING_TRAVELPAYOUTS_TOKEN' && error.status === 503
  );
});

test('getCityCode aceita código IATA direto, sem rede', async () => {
  assert.equal(await travelpayoutsService.getCityCode('opo'), 'OPO');
  assert.equal(await travelpayoutsService.getCityCode(' LIS '), 'LIS');
});

test('mapFlightOffers expõe só dados reais da cache, com frescura e link de reserva', () => {
  const data = [
    {
      origin: 'LIS',
      destination: 'OPO',
      origin_airport: 'LIS',
      destination_airport: 'OPO',
      price: 42,
      airline: 'TP',
      flight_number: '1924',
      departure_at: '2026-03-15T08:00:00+00:00',
      return_at: '2026-03-18T19:30:00+00:00',
      transfers: 0,
      return_transfers: 1,
      duration: 130,
      duration_to: 65,
      duration_back: 65,
      link: '/search/LIS1503OPO18031?t=abc',
      currency: 'eur',
      found_at: '2026-03-10T12:00:00+00:00',
      expires_at: '2026-03-12T12:00:00+00:00',
    },
    {
      origin: 'LIS',
      destination: 'OPO',
      price: 35,
      airline: 'FR',
      flight_number: '2086',
      departure_at: '2026-03-15T21:40:00+00:00',
      transfers: 0,
      duration_to: 70,
      link: '/search/LIS1503OPO1',
    },
    { origin: 'LIS', destination: 'OPO', price: 'sem-preço' },
  ];
  const flights = travelpayoutsService.mapFlightOffers(data, { people: 2 });
  assert.equal(flights.length, 2); // registo sem preço válido é descartado
  assert.equal(flights[0].price.total, 35); // ordenado por preço real
  assert.equal(flights[0].price.currency, 'EUR');
  assert.equal(flights[0].price.perAdult, true);
  assert.equal(flights[0].price.cabin, 'economy');
  assert.equal(flights[0].foundAt, null); // API não forneceu: não inventado
  assert.equal(flights[0].expiresAt, null);
  assert.equal(flights[1].airline, 'TP');
  assert.equal(flights[1].flightNumber, '1924');
  assert.equal(flights[1].stops, 0);
  assert.equal(flights[1].returnStops, 1);
  assert.equal(flights[1].duration, '1h 5m');
  assert.equal(flights[1].foundAt, '2026-03-10T12:00:00+00:00');
  assert.equal(flights[1].expiresAt, '2026-03-12T12:00:00+00:00');
  assert.match(flights[1].priceNote, /cache/);
  assert.match(flights[1].priceNote, /por adulto/);
  assert.equal('rating' in flights[0], false);
  // Link de reserva absoluto, com adultos = pessoas pedidas (2).
  assert.match(flights[1].bookingLink, /^https:\/\/www\.aviasales\.com\/search\/LIS1503OPO18032\?/);
  assert.match(flights[0].bookingLink, /\/search\/LIS1503OPO2$/);
});

test('buildBookingLink junta marker de afiliado quando configurado', () => {
  process.env.TRAVELPAYOUTS_MARKER = '123456';
  const link = travelpayoutsService.buildBookingLink('/search/LIS1503OPO18031', 3);
  assert.match(link, /\/search\/LIS1503OPO18033\?marker=123456$/);
  assert.equal(travelpayoutsService.buildBookingLink(null, 2), null);
  assert.equal(travelpayoutsService.buildBookingLink('', 2), null);
});

test('formatDurationMinutes converte minutos da Travelpayouts', () => {
  assert.equal(travelpayoutsService.formatDurationMinutes(80), '1h 20m');
  assert.equal(travelpayoutsService.formatDurationMinutes(45), '45m');
  assert.equal(travelpayoutsService.formatDurationMinutes(60), '1h');
  assert.equal(travelpayoutsService.formatDurationMinutes(0), null);
  assert.equal(travelpayoutsService.formatDurationMinutes(undefined), null);
});

test('aviso de hotéis explica o encerramento da Hotellook, sem inventar fonte', () => {
  assert.match(travelpayoutsService.HOTELS_WARNING, /Hotellook/);
  assert.match(travelpayoutsService.HOTELS_WARNING, /20\/10\/2025/);
  assert.match(travelpayoutsService.PRICE_NOTE, /48h/);
});
