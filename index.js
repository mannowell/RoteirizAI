'use strict';

require('dotenv').config();
const express = require('express');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 5000;

// CORS restrito às origens configuradas (frontend local por omissão).
const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // Pedidos sem Origin (curl, health checks) são permitidos.
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origem não permitida por CORS: ${origin}`));
    },
    methods: ['GET', 'POST'],
  })
);
app.use(express.json({ limit: '100kb' }));

const travelRoutes = require('./routes/travelRoutes');
app.use('/api/travel', travelRoutes);

app.get('/', (req, res) => {
  res.send('RoteirizAI API - Active');
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use((req, res) => {
  res.status(404).json({ error: 'Rota não encontrada.', code: 'NOT_FOUND' });
});

// eslint-disable-next-line no-unused-vars
app.use((error, req, res, next) => {
  console.error('Unhandled error:', error.message);
  res.status(500).json({ error: 'Erro interno do servidor.', code: 'INTERNAL_ERROR' });
});

// Arranca mesmo sem chaves de API: os endpoints respondem com erro claro
// a dizer o que falta configurar. Sem base de dados: nada a ligar no arranque.
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

module.exports = app;
