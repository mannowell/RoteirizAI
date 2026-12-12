'use strict';

const express = require('express');
const travelController = require('../controllers/travelController');
const { createRateLimit } = require('../middleware/rateLimit');

const router = express.Router();

// O endpoint consome quotas de APIs externas: limitar pedidos por IP.
router.post('/plan', createRateLimit(), travelController.planTrip);

module.exports = router;
