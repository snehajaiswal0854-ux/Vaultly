'use strict';

const express = require('express');
const { uploadSingleFile } = require('../middleware/upload');
const controller = require('../controllers/files.controller');

const router = express.Router();

router.get('/', controller.listFiles);
router.post('/', uploadSingleFile, controller.uploadFile);
router.post('/upload-signature', controller.uploadSignature);
router.post('/upload-finalize', controller.uploadFinalize);
router.get('/:id', controller.getFile);
router.get('/:id/download', controller.downloadFile);
router.get('/:id/preview', controller.previewFile);
router.patch('/:id', controller.renameFile);
router.delete('/:id', controller.deleteFile);

module.exports = router;
