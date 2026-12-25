'use strict';

const { ApiError } = require('./ApiError');

/** Validate request data with a Zod schema and return the parsed value. */
function parse(schema, data) {
  const result = schema.safeParse(data);
  if (result.success) return result.data;

  const details = result.error.issues.map((issue) => ({
    field: issue.path.join('.') || 'body',
    message: issue.message,
  }));
  const first = details[0];
  const message = first ? first.message : 'Please check the information you entered.';
  throw new ApiError(422, message, 'VALIDATION_ERROR', details);
}

const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;

function isObjectId(value) {
  return typeof value === 'string' && OBJECT_ID_PATTERN.test(value);
}

module.exports = { parse, isObjectId };
