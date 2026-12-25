'use strict';

const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const config = require('../config/env');

/** 256 bits of randomness, URL safe. Used for share links. */
function generateShareToken() {
  return crypto.randomBytes(32).toString('base64url');
}

/** 256 bits of randomness, hex. Used for password reset links. */
function generateResetToken() {
  return crypto.randomBytes(32).toString('hex');
}

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function signAuthToken(user) {
  return jwt.sign({ userId: String(user._id), tv: user.tokenVersion || 0, scope: 'auth' }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: config.jwtExpiresIn,
    issuer: 'vaultly',
  });
}

function verifyAuthToken(token) {
  // Pin the algorithm so a token can never pick a weaker one or "none".
  return jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'], issuer: 'vaultly' });
}

function signShareGrant(share) {
  return jwt.sign(
    { sid: String(share._id), fid: String(share.file), av: share.accessVersion || 0, scope: 'share_grant' },
    config.shareGrantSecret,
    {
      algorithm: 'HS256',
      expiresIn: config.shareGrantTtlSeconds,
      issuer: 'vaultly',
      audience: 'vaultly-share',
    }
  );
}

function verifyShareGrant(grant) {
  return jwt.verify(grant, config.shareGrantSecret, { algorithms: ['HS256'], issuer: 'vaultly', audience: 'vaultly-share' });
}

module.exports = {
  generateShareToken,
  generateResetToken,
  hashToken,
  sha256,
  signAuthToken,
  verifyAuthToken,
  signShareGrant,
  verifyShareGrant,
};
