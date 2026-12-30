'use strict';

const express = require('express');
const { shareEmailLimiter } = require('../middleware/rateLimiters');
const controller = require('../controllers/shares.controller');

const router = express.Router();

router.get('/', controller.listShares);
router.post('/', shareEmailLimiter, controller.createShare);
router.patch('/:id', controller.updateShare);
router.post('/:id/revoke', controller.revokeShare);
router.delete('/:id', controller.deleteShare);
router.post('/:id/send', shareEmailLimiter, controller.sendShare);

module.exports = router;
