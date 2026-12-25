'use strict';

const express = require('express');
const controller = require('../controllers/trash.controller');

const router = express.Router();

router.get('/', controller.listTrash);
router.delete('/', controller.emptyTrash);
router.post('/:id/restore', controller.restoreFile);
router.delete('/:id', controller.deleteForever);

module.exports = router;
