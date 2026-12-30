'use strict';

const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '..', '..', '.env'), quiet: true });

function int(value, fallback, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(Math.max(parsed, min), max);
}

function bool(value, fallback = false) {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

function trustProxyHops(value) {
  if (value === undefined || value === '') return false;
  const lower = String(value).trim().toLowerCase();
  if (['false', '0', 'no', 'off'].includes(lower)) return false;
  if (['true', 'yes', 'on'].includes(lower)) return 1;
  const hops = Number.parseInt(value, 10);
  return Number.isFinite(hops) && hops >= 1 ? hops : false;
}

function cspOriginList(value) {
  return String(value || '')
    .split(/[\s,]+/)
    .map((item) => item.trim())
    .filter((item) => item === "'self'" || /^https?:\/\/[^\s;'"]+$/.test(item));
}

const isProduction = process.env.NODE_ENV === 'production';
const jwtSecret = process.env.JWT_SECRET || 'vaultly-development-secret-change-before-production';

if (isProduction && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)) {
  throw new Error('JWT_SECRET must be set to at least 32 characters in production.');
}

const cloudinary = {
  cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
  apiKey: process.env.CLOUDINARY_API_KEY || '',
  apiSecret: process.env.CLOUDINARY_API_SECRET || '',
  folder: process.env.CLOUDINARY_FOLDER || 'vaultly',
};
const cloudinaryConfigured = Boolean(cloudinary.cloudName && cloudinary.apiKey && cloudinary.apiSecret);

if (isProduction && !cloudinaryConfigured) {
  throw new Error(
    'Cloudinary is required in production. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET.'
  );
}

const smtp = {
  host: process.env.SMTP_HOST || '',
  port: int(process.env.SMTP_PORT, 587, { min: 1, max: 65535 }),
  secure: bool(process.env.SMTP_SECURE, false),
  user: process.env.SMTP_USER || '',
  pass: process.env.SMTP_PASS || '',
  from: process.env.SMTP_FROM || process.env.EMAIL_FROM || 'Vaultly <no-reply@vaultly.local>',
};
const emailConfigured = Boolean(smtp.host && smtp.from);

const clientUrl = (process.env.CLIENT_URL || 'http://127.0.0.1:5173').replace(/\/+$/, '');
const requestedPort = Number.parseInt(process.env.PORT, 10);
const port = Number.isFinite(requestedPort) && requestedPort > 0 && requestedPort <= 65535 ? requestedPort : 5050;

module.exports = {
  isProduction,
  port,
  host: process.env.HOST || '127.0.0.1',
  clientUrl,
  mongoUri: process.env.MONGODB_URI || '',
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  shareGrantSecret: process.env.SHARE_GRANT_SECRET || `${jwtSecret}:share-grant`,
  shareGrantTtlSeconds: int(process.env.SHARE_GRANT_TTL_SECONDS, 3600, { min: 60, max: 86400 }),
  defaultStorageLimit: int(process.env.DEFAULT_STORAGE_LIMIT_BYTES, 5 * 1024 * 1024 * 1024, { min: 1024 }),
  maxFileSize: int(process.env.MAX_FILE_SIZE_BYTES, 50 * 1024 * 1024, { min: 1024 }),
  trashRetentionDays: int(process.env.TRASH_RETENTION_DAYS, 30, { min: 1, max: 3650 }),
  // Cleanup is fail-closed. Destructive maintenance needs explicit production opt-in and a DB/folder identity check.
  cleanupAllowWrites: bool(process.env.CLEANUP_ALLOW_WRITES, false),
  cleanupAbandonedDryRun: bool(process.env.CLEANUP_ABANDONED_DRY_RUN, true),
  cleanupExpectedDbName: String(process.env.CLEANUP_EXPECTED_DB_NAME || '').trim(),
  cleanupExpectedFolder: String(process.env.CLEANUP_EXPECTED_FOLDER || '').trim(),
  passwordResetTtlMinutes: 30,
  bcryptRounds: 12,
  storageDir: path.resolve(__dirname, '..', '..', 'storage'),
  cloudinary,
  cloudinaryConfigured,
  storageProvider: cloudinaryConfigured ? 'cloudinary' : 'local',
  smtp,
  emailConfigured,
  // Number of trusted reverse-proxy hops. Keep it off unless a proxy sits in front of the API,
  // otherwise a client can spoof X-Forwarded-For and get around IP rate limits.
  trustProxy:
    process.env.TRUST_PROXY === undefined || process.env.TRUST_PROXY === ''
      ? isProduction
        ? 1
        : false
      : trustProxyHops(process.env.TRUST_PROXY),
  // CSP is enforced in production. In development it runs in report-only mode unless CSP_REPORT_ONLY=false.
  cspReportOnly: bool(process.env.CSP_REPORT_ONLY, !isProduction),
  // Extra origins for connect-src (for example a separate API origin or a Cloudinary upload endpoint).
  cspConnectSrc: Array.from(new Set(cspOriginList(process.env.CSP_CONNECT_SRC))),
  // In production only the public client URL may call the API from a browser.
  allowedOrigins: Array.from(
    new Set([
      clientUrl,
      ...(isProduction
        ? []
        : ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:5050', 'http://127.0.0.1:5050']),
    ])
  ),
};
