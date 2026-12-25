'use strict';

const fs = require('fs');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const config = require('./config/env');
const routes = require('./routes');
const { apiLimiter } = require('./middleware/rateLimiters');
const { apiNotFound, errorHandler } = require('./middleware/error');
const { ApiError } = require('./utils/ApiError');

const app = express();

app.disable('x-powered-by');
if (config.trustProxy) app.set('trust proxy', config.trustProxy);

// Production Content Security Policy. The React app is bundled (no inline scripts), so scripts
// stay at 'self' with no unsafe-inline and no unsafe-eval. Styles need 'unsafe-inline': inline
// style attributes are used by React/Framer Motion/Recharts, and react-hot-toast injects a
// runtime <style> element for its keyframes. Google Fonts CSS and files, Cloudinary assets,
// blob: previews and same-origin downloads are allowed explicitly.
const cspDirectives = {
  defaultSrc: ["'self'"],
  baseUri: ["'self'"],
  scriptSrc: ["'self'"],
  scriptSrcAttr: ["'none'"],
  styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
  imgSrc: ["'self'", 'data:', 'blob:', 'https://res.cloudinary.com'],
  mediaSrc: ["'self'", 'blob:', 'https://res.cloudinary.com'],
  fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
  connectSrc: Array.from(new Set(["'self'", 'https://res.cloudinary.com', ...config.cspConnectSrc])),
  frameSrc: ["'self'", 'blob:'],
  objectSrc: ["'none'"],
  frameAncestors: ["'none'"],
  formAction: ["'self'"],
  // Only upgrade requests when the public app URL is HTTPS, so local production builds keep working.
  upgradeInsecureRequests: config.clientUrl.startsWith('https://') ? [] : null,
};

app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: cspDirectives,
      reportOnly: config.cspReportOnly,
    },
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    // Match frame-ancestors 'none' so older browsers also refuse framing.
    xFrameOptions: { action: 'deny' },
  })
);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      if (config.allowedOrigins.includes(origin)) return callback(null, true);
      if (!config.isProduction && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) {
        return callback(null, true);
      }
      return callback(new ApiError(403, 'This origin is not allowed to use the API.', 'ORIGIN_NOT_ALLOWED'));
    },
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Range'],
    exposedHeaders: ['Content-Disposition', 'Content-Range', 'Content-Length', 'Accept-Ranges'],
  })
);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'vaultly-api',
    database: app.locals.dbLabel || 'connecting',
    storage: config.storageProvider,
    email: config.emailConfigured ? 'smtp' : 'console',
    time: new Date().toISOString(),
  });
});

app.use('/api', apiLimiter, routes);
app.use('/api', apiNotFound);

// In production the API can serve the built React app from the same origin.
const clientDist = path.resolve(__dirname, '..', '..', 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist, { index: false, maxAge: '1h' }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path === '/health') return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.use((req, res, next) => {
  if (req.path.startsWith('/api')) return next(new ApiError(404, 'The requested endpoint does not exist.', 'NOT_FOUND'));
  return res.status(404).json({ message: 'Page not found.', code: 'NOT_FOUND' });
});

app.use(errorHandler);

module.exports = app;
