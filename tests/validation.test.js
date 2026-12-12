'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateItinerary } = require('../services/openaiService');
const { validatePlanRequest } = require('../controllers/travelController');

test('validateItinerary aceita e normaliza uma resposta bem formada', () => {
  const result = validateItinerary({
    practicalInfo: { weather: ' 20°C ', currency: 'Euro', tips: 'Leve casaco' },
    itinerary: [
      { day: 1, activity: 'Chegada' },
      { day: '2', activity: 'Passeio' },
    ],
    recommendations: { restaurants: ['A', ''], attractions: ['B'] },
  });
  assert.equal(result.practicalInfo.weather, '20°C');
  assert.deepEqual(result.itinerary, [
    { day: 1, activity: 'Chegada' },
    { day: 2, activity: 'Passeio' },
  ]);
  assert.deepEqual(result.recommendations.restaurants, ['A']);
});

test('validateItinerary rejeita respostas sem roteiro válido', () => {
  for (const bad of [null, 'texto', [], {}, { itinerary: [] }, { itinerary: [{ day: 1 }] }]) {
    assert.throws(
      () => validateItinerary(bad),
      (error) => error.code === 'AI_INVALID_RESPONSE'
    );
  }
});

test('validateItinerary tolera secções em falta sem rebentar', () => {
  const result = validateItinerary({ itinerary: [{ activity: 'Só isto' }] });
  assert.equal(result.itinerary[0].day, 1);
  assert.deepEqual(result.recommendations, { restaurants: [], attractions: [] });
  assert.equal(result.practicalInfo.weather, '');
});

test('validatePlanRequest aceita pedido válido e aplica defaults', () => {
  const result = validatePlanRequest({
    origin: ' Lisboa ',
    destination: 'Porto',
    startDate: '2026-03-15',
  });
  assert.equal(result.origin, 'Lisboa');
  assert.equal(result.endDate, '2026-03-18'); // +3 dias por omissão
  assert.equal(result.people, 1);
});

test('validatePlanRequest rejeita pedidos inválidos com VALIDATION_ERROR', () => {
  const base = { origin: 'Lisboa', destination: 'Porto', startDate: '2026-03-15' };
  const invalid = [
    {},
    { ...base, origin: '  ' },
    { ...base, destination: '' },
    { ...base, startDate: '15/03/2026' },
    { ...base, startDate: '2026-02-30' },
    { ...base, endDate: '2026-03-10' },
    { ...base, endDate: '2026-06-01' },
    { ...base, people: 0 },
    { ...base, people: 21 },
    { ...base, people: 1.5 },
  ];
  for (const body of invalid) {
    assert.throws(
      () => validatePlanRequest(body),
      (error) => error.code === 'VALIDATION_ERROR' && error.status === 400
    );
  }
});
