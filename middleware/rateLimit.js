'use strict';

// Rate-limit simples em memória (janela fixa por IP) para proteger as
// quotas pagas das APIs externas. Configurável por variáveis de ambiente.
const createRateLimit = ({
  windowMs = Number(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max = Number(process.env.RATE_LIMIT_MAX) || 30,
} = {}) => {
  const hits = new Map(); // ip -> { count, resetAt }

  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    let entry = hits.get(key);

    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;

    // Limpeza ocasional para a Map não crescer sem limite.
    if (hits.size > 10000) {
      for (const [ip, value] of hits) {
        if (now >= value.resetAt) hits.delete(ip);
      }
    }

    if (entry.count > max) {
      const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.set('Retry-After', String(retryAfter));
      return res.status(429).json({
        error: 'Demasiados pedidos. Aguarde um pouco e tente novamente.',
        code: 'RATE_LIMITED',
      });
    }
    return next();
  };
};

module.exports = { createRateLimit };
