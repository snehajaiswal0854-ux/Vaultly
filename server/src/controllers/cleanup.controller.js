'use strict';

const config = require('../config/env');
const { asyncHandler } = require('../utils/ApiError');
const { purgeExpiredTrash, purgeAbandonedUploads } = require('../services/cleanup.service');
const { reconcileAllStorage } = require('../services/file.service');

function authorized(req) {
  const secret = process.env.CRON_SECRET || '';
  const headerSecret = req.headers['x-cron-secret'];
  const bearer = (req.headers.authorization || '').startsWith('Bearer ')
    ? req.headers.authorization.slice(7).trim()
    : '';
  const provided = String(headerSecret || bearer || '').trim();
  return (secret && provided === secret) || (!config.isProduction && !secret);
}

const runCleanup = asyncHandler(async (req, res) => {
  if (!authorized(req)) {
    res.status(401).json({ message: 'Unauthorized.', code: 'UNAUTHORIZED' });
    return;
  }

  const removed = await purgeExpiredTrash();
  const abandonedRemoved = await purgeAbandonedUploads();
  res.json({ ok: true, removed, abandonedRemoved });
});

const runReconciliation = asyncHandler(async (req, res) => {
  if (!authorized(req)) {
    res.status(401).json({ message: 'Unauthorized.', code: 'UNAUTHORIZED' });
    return;
  }

  const reconciled = await reconcileAllStorage();
  res.json({ ok: true, reconciled });
});

module.exports = { runCleanup, runReconciliation };
