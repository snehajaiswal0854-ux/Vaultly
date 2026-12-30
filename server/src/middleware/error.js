'use strict';

const multer = require('multer');
const config = require('../config/env');
const { ApiError } = require('../utils/ApiError');

function apiNotFound(req, _res, next) {
  next(new ApiError(404, 'The requested endpoint does not exist.', 'NOT_FOUND'));
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  let status = Number(err.status || err.statusCode) || 500;
  let code = err.code || 'REQUEST_FAILED';
  let message = err.message || 'Something went wrong. Please try again.';
  let details = err.details;

  if (err instanceof multer.MulterError) {
    status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 422;
    code = err.code;
    if (err.code === 'LIMIT_FILE_SIZE') {
      const limitMb = Math.round(config.maxFileSize / (1024 * 1024));
      message = `This file is larger than the ${limitMb} MB upload limit.`;
    } else if (err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_FILE_COUNT') {
      message = 'Upload one file at a time using the "file" field.';
    } else {
      message = 'The upload could not be processed.';
    }
  } else if (err.type === 'entity.too.large') {
    status = 413;
    code = 'BODY_TOO_LARGE';
    message = 'The request is too large.';
  } else if (err.name === 'ValidationError' && err.errors) {
    status = 422;
    code = 'VALIDATION_ERROR';
    details = Object.values(err.errors).map((item) => ({ field: item.path, message: item.message }));
    message = details[0]?.message || 'Please check the information you entered.';
  } else if (err.name === 'CastError') {
    status = 404;
    code = 'NOT_FOUND';
    message = 'The requested item was not found.';
  } else if (err.code === 11000) {
    status = 409;
    code = 'DUPLICATE';
    message = 'That item already exists.';
  }

  if (status >= 500) {
    console.error(`[error] ${req.method} ${req.originalUrl}:`, err);
  }

  // ApiError messages are written for users, so keep them even in production. Unexpected 5xx errors stay masked.
  const safeMessage =
    status >= 500 && config.isProduction && !(err instanceof ApiError)
      ? 'Something went wrong on our side. Please try again.'
      : message;
  const payload = { message: safeMessage, code };
  if (details) payload.details = details;

  res.status(status).json(payload);
}

module.exports = { apiNotFound, errorHandler };
