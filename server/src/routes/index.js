'use strict';

const express = require('express');
const { requireAuth } = require('../middleware/auth');
const { getMeta } = require('../controllers/meta.controller');

const router = express.Router();

router.get('/meta', getMeta);
router.use('/auth', require('./auth.routes'));
router.use('/share', require('./publicShare.routes'));

// Everything below this line needs a valid signed-in session.
router.use('/files', requireAuth, require('./files.routes'));
router.use('/trash', requireAuth, require('./trash.routes'));
router.use('/shares', requireAuth, require('./shares.routes'));
router.use('/dashboard', requireAuth, require('./dashboard.routes'));
router.use('/activity', requireAuth, require('./activity.routes'));

module.exports = router;
