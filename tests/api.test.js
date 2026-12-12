'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

// Sem chaves: o servidor tem de arrancar na mesma e o endpoint de plano
// tem de responder com erro claro (503), nunca com dados fictícios.
for (const name of [
  'GROQ_API_KEY',
  'OPENAI_API_KEY',
  'TRAVELPAYOUTS_TOKEN',
  'TRAVELPAYOUTS_MARKER',
]) {
  delete process.env[name];
}

const app = require('../index');

let server;
let baseUrl;

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

test('GET /api/health responde 200 sem chaves configuradas', async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.status, 'ok');
});

test('POST /api/travel/plan sem campos obrigatórios responde 400', async () => {
  const response = await fetch(`${baseUrl}/api/travel/plan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ origin: 'Lisboa' }),
  });
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.equal(body.code, 'VALIDATION_ERROR');
});

test('POST /api/travel/plan sem chave de IA responde 503 claro, sem dados fictícios', async () => {
  const response = await fetch(`${baseUrl}/api/travel/plan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      origin: 'Lisboa',
      destination: 'Porto',
      startDate: '2026-03-15',
      endDate: '2026-03-18',
      people: 2,
    }),
  });
  assert.equal(response.status, 503);
  const body = await response.json();
  assert.equal(body.code, 'MISSING_AI_KEY');
  assert.match(body.error, /GROQ_API_KEY/);
  assert.equal('itinerary' in body, false);
  assert.equal('accommodations' in body, false);
});

test('rota desconhecida responde 404 em JSON', async () => {
  const response = await fetch(`${baseUrl}/api/nao-existe`);
  assert.equal(response.status, 404);
});
