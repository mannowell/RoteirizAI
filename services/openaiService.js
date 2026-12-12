'use strict';

const { OpenAI } = require('openai');
const { AppError, hasRealValue } = require('./errors');

// Motor de IA: Groq (preferido) ou OpenAI, conforme a chave presente.
// Sem chave não há modo demo nem dados fictícios: o pedido falha com um
// erro claro a dizer o que falta configurar.
const getAiConfig = () => {
  if (hasRealValue(process.env.GROQ_API_KEY)) {
    return {
      provider: 'Groq',
      apiKey: process.env.GROQ_API_KEY,
      baseURL: 'https://api.groq.com/openai/v1',
      model: process.env.AI_MODEL || 'llama-3.3-70b-versatile',
    };
  }
  if (hasRealValue(process.env.OPENAI_API_KEY)) {
    return {
      provider: 'OpenAI',
      apiKey: process.env.OPENAI_API_KEY,
      baseURL: undefined, // endpoint oficial da OpenAI
      model: process.env.AI_MODEL || 'gpt-4o-mini',
    };
  }
  return null;
};

const isConfigured = () => getAiConfig() !== null;

const asString = (value) => (typeof value === 'string' ? value.trim() : '');
const asStringArray = (value) =>
  Array.isArray(value) ? value.map(asString).filter(Boolean) : [];

// Valida e normaliza o JSON devolvido pelo modelo. Se a forma for
// fundamentalmente inválida, lança erro em vez de deixar o frontend rebentar.
const validateItinerary = (data) => {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new AppError(
      'AI_INVALID_RESPONSE',
      'A IA devolveu uma resposta em formato inesperado. Tente novamente.',
      502
    );
  }

  const practical = data.practicalInfo && typeof data.practicalInfo === 'object'
    ? data.practicalInfo
    : {};
  const practicalInfo = {
    weather: asString(practical.weather),
    currency: asString(practical.currency),
    tips: asString(practical.tips),
  };

  const itinerary = (Array.isArray(data.itinerary) ? data.itinerary : [])
    .map((item, index) => {
      if (!item || typeof item !== 'object') return null;
      const activity = asString(item.activity);
      if (!activity) return null;
      const day = Number.isFinite(Number(item.day)) ? Number(item.day) : index + 1;
      return { day, activity };
    })
    .filter(Boolean);

  if (itinerary.length === 0) {
    throw new AppError(
      'AI_INVALID_RESPONSE',
      'A IA não devolveu um roteiro válido. Tente novamente.',
      502
    );
  }

  const recs = data.recommendations && typeof data.recommendations === 'object'
    ? data.recommendations
    : {};
  const recommendations = {
    restaurants: asStringArray(recs.restaurants),
    attractions: asStringArray(recs.attractions),
  };

  return { practicalInfo, itinerary, recommendations };
};

const generateItinerary = async (tripDetails) => {
  const config = getAiConfig();
  if (!config) {
    throw new AppError(
      'MISSING_AI_KEY',
      'Chave de IA em falta: defina GROQ_API_KEY (ou OPENAI_API_KEY) no ficheiro .env do backend. Sem chave não é gerado nenhum roteiro.',
      503
    );
  }

  const { origin, destination, startDate, endDate, people } = tripDetails;
  const prompt = `Crie um roteiro de viagem detalhado de ${origin} para ${destination} do dia ${startDate} até ${endDate} para ${people} pessoas.
  Inclua:
  1. Dicas práticas (clima, moeda, documentos, dicas de bagagem).
  2. Sugestões de gastronomia (restaurantes locais bem avaliados).
  3. Atrações turísticas imperdíveis.
  4. Um roteiro dia a dia.

  Responda APENAS em formato JSON com a seguinte estrutura:
  {
    "practicalInfo": { "weather": "string", "currency": "string", "tips": "string" },
    "itinerary": [ { "day": number, "activity": "string" } ],
    "recommendations": { "restaurants": ["string"], "attractions": ["string"] }
  }`;

  // Cliente criado só aqui, já com chave confirmada: o servidor arranca
  // mesmo sem chaves e só este endpoint falha, com erro claro.
  const client = new OpenAI({ apiKey: config.apiKey, baseURL: config.baseURL });

  let content;
  try {
    const response = await client.chat.completions.create({
      model: config.model,
      messages: [
        { role: 'system', content: 'Você é um guia de viagens expert.' },
        { role: 'user', content: prompt },
      ],
      response_format: { type: 'json_object' },
    });
    content = response.choices?.[0]?.message?.content;
  } catch (error) {
    const detail = error.status ? ` (HTTP ${error.status})` : '';
    throw new AppError(
      'AI_UPSTREAM_ERROR',
      `Falha ao contactar o serviço de IA (${config.provider})${detail}. Verifique a chave e tente novamente.`,
      502
    );
  }

  let parsed;
  try {
    parsed = JSON.parse(String(content).replace(/^```(?:json)?\s*|\s*```$/g, ''));
  } catch {
    throw new AppError(
      'AI_INVALID_RESPONSE',
      'A IA devolveu uma resposta que não é JSON válido. Tente novamente.',
      502
    );
  }

  return validateItinerary(parsed);
};

module.exports = { generateItinerary, isConfigured, getAiConfig, validateItinerary };
