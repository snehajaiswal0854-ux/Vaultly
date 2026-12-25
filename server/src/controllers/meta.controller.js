'use strict';

const config = require('../config/env');
const { ALLOWED_EXTENSIONS } = require('../config/fileTypes');

function getMeta(_req, res) {
  res.json({
    maxFileSizeBytes: config.maxFileSize,
    maxFileSizeMb: Math.round((config.maxFileSize / (1024 * 1024)) * 10) / 10,
    defaultStorageLimitBytes: config.defaultStorageLimit,
    trashRetentionDays: config.trashRetentionDays,
    allowedExtensions: ALLOWED_EXTENSIONS,
    emailConfigured: config.emailConfigured,
    storageProvider: config.storageProvider,
  });
}

module.exports = { getMeta };
