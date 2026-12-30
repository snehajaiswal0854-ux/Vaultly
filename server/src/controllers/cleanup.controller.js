'use strict';

const config = require('../config/env');
const { asyncHandler } = require('../utils/ApiError');
const { purgeExpiredTrash, purgeAbandonedUploads, cleanupSafety } = require('../services/cleanup.service');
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

  const safety = cleanupSafety();
  const abandoned = await purgeAbandonedUploads();
  if (!safety.ok) {
    res.json({
      ok: true,
      dryRun: true,
      removed: 0,
      abandonedRemoved: 0,
      abandoned,
      skipped: true,
      reasons: safety.reasons,
    });
    return;
  }

  const removed = await purgeExpiredTrash();
  res.json({ ok: true, removed, abandonedRemoved: abandoned.removed, abandoned });
});

const runReconciliation = asyncHandler(async (req, res) => {
  if (!authorized(req)) {
    res.status(401).json({ message: 'Unauthorized.', code: 'UNAUTHORIZED' });
    return;
  }

  const safety = cleanupSafety();
  if (!safety.ok) {
    res.json({ ok: true, reconciled: 0, skipped: true, reasons: safety.reasons });
    return;
  }

  const reconciled = await reconcileAllStorage();
  res.json({ ok: true, reconciled });
});

module.exports = { runCleanup, runReconciliation };
