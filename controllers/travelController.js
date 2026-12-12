'use strict';

const itineraryService = require('../services/itineraryService');
const { AppError } = require('../services/errors');

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const parseDate = (value) => {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  // Rejeita datas impossíveis (ex.: 2026-02-30) que o Date normalizaria.
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    return null;
  }
  return date;
};

const validationError = (message) => new AppError('VALIDATION_ERROR', message, 400);

// Valida e normaliza o corpo do pedido. Exportado para testes.
const validatePlanRequest = (body) => {
  const { origin, destination, startDate } = body || {};
  let { endDate, people } = body || {};

  if (typeof origin !== 'string' || origin.trim() === '' || origin.trim().length > 120) {
    throw validationError('Origem obrigatória (texto até 120 caracteres).');
  }
  if (
    typeof destination !== 'string' ||
    destination.trim() === '' ||
    destination.trim().length > 120
  ) {
    throw validationError('Destino obrigatório (texto até 120 caracteres).');
  }

  const start = parseDate(startDate);
  if (!start) {
    throw validationError('Data de início obrigatória no formato AAAA-MM-DD.');
  }

  if (endDate === undefined || endDate === null || endDate === '') {
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 3);
    endDate = end.toISOString().slice(0, 10);
  } else {
    const end = parseDate(endDate);
    if (!end) {
      throw validationError('Data de fim inválida; use o formato AAAA-MM-DD.');
    }
    if (end < start) {
      throw validationError('A data de fim não pode ser anterior à data de início.');
    }
    const maxEnd = new Date(start);
    maxEnd.setUTCDate(maxEnd.getUTCDate() + 60);
    if (end > maxEnd) {
      throw validationError('A viagem não pode exceder 60 dias.');
    }
  }

  if (people === undefined || people === null || people === '') {
    people = 1;
  }
  people = Number(people);
  if (!Number.isInteger(people) || people < 1 || people > 20) {
    throw validationError('Número de pessoas deve ser um inteiro entre 1 e 20.');
  }

  return {
    origin: origin.trim(),
    destination: destination.trim(),
    startDate,
    endDate,
    people,
  };
};

const planTrip = async (req, res) => {
  try {
    const tripDetails = validatePlanRequest(req.body);
    const plan = await itineraryService.generateFullPlan(tripDetails);
    res.json(plan);
  } catch (error) {
    if (error instanceof AppError) {
      return res.status(error.status).json({ error: error.message, code: error.code });
    }
    console.error('Error planning trip:', error);
    return res
      .status(500)
      .json({ error: 'Erro ao processar o seu roteiro. Tente novamente mais tarde.', code: 'INTERNAL_ERROR' });
  }
};

module.exports = { planTrip, validatePlanRequest };
