'use strict';

const User = require('../models/User');
const { ApiError } = require('../utils/ApiError');
const { verifyAuthToken } = require('../utils/tokens');

async function requireAuth(req, _res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
    if (!token) {
      throw new ApiError(401, 'Please sign in to continue.', 'AUTH_REQUIRED');
    }

    let payload;
    try {
      payload = verifyAuthToken(token);
    } catch (error) {
      const message = error.name === 'TokenExpiredError' ? 'Your session has expired. Please sign in again.' : 'Your session is not valid. Please sign in again.';
      throw new ApiError(401, message, 'AUTH_INVALID');
    }

    if (!payload.userId || payload.scope !== 'auth') {
      throw new ApiError(401, 'Your session is not valid. Please sign in again.', 'AUTH_INVALID');
    }

    const user = await User.findById(payload.userId);
    if (!user || (payload.tv || 0) !== (user.tokenVersion || 0)) {
      throw new ApiError(401, 'Your session has ended. Please sign in again.', 'SESSION_ENDED');
    }

    req.user = user;
    req.auth = payload;
    next();
  } catch (error) {
    next(error);
  }
}

module.exports = { requireAuth };
