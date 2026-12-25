'use strict';

const multer = require('multer');
const config = require('../config/env');

// Files stay in memory only long enough to be validated and sent to private storage.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: config.maxFileSize,
    files: 1,
    fields: 10,
    parts: 12,
  },
});

module.exports = { uploadSingleFile: upload.single('file') };
