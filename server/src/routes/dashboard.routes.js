'use strict';

const express = require('express');
const controller = require('../controllers/dashboard.controller');

const router = express.Router();

router.get('/', controller.getDashboard);

module.exports = router;
