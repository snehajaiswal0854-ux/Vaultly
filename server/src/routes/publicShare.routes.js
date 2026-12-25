'use strict';

const express = require('express');
const { shareVerifyLimiter } = require('../middleware/rateLimiters');
const controller = require('../controllers/publicShare.controller');

const router = express.Router();

router.get('/:token', controller.getShareMeta);
router.post('/:token/verify', shareVerifyLimiter, controller.verifyShare);
router.get('/:token/download', controller.downloadSharedFile);
router.get('/:token/preview', controller.previewSharedFile);

module.exports = router;
