'use strict';

const app = require('./app');
const config = require('./config/env');
const { connectDb, disconnectDb } = require('./config/db');
const { purgeExpiredTrash } = require('./services/cleanup.service');

const SIX_HOURS = 6 * 60 * 60 * 1000;
let cleanupTimer = null;
let shuttingDown = false;

async function start() {
  try {
    const db = await connectDb();
    app.locals.dbLabel = db.label;

    const server = app.listen(config.port, config.host, () => {
      console.log('');
      console.log('  Vaultly API is ready');
      console.log(`  API:      http://${config.host}:${config.port}/api`);
      console.log(`  Client:   ${config.clientUrl}`);
      console.log(`  Database: ${db.label}`);
      console.log(`  Storage:  ${config.storageProvider === 'cloudinary' ? 'Cloudinary (authenticated, private)' : 'local private folder (server/storage)'}`);
      console.log(`  Email:    ${config.emailConfigured ? 'SMTP configured' : 'not configured — emails are printed here'}`);
      if (db.kind === 'memory') {
        console.log('  Note:     data is temporary in development. Set MONGODB_URI to keep it between restarts.');
      }
      console.log('');
    });

    server.on('error', (error) => {
      console.error('[Vaultly] Server error:', error.message);
      process.exit(1);
    });

    // Clean up trash that passed the retention window at startup.
    purgeExpiredTrash().catch((error) => console.error('[cleanup] Startup purge failed:', error.message));

    // The recurring timer only makes sense for a long-running process. Serverless deployments
    // use the /api/internal/cleanup endpoint with Vercel Cron instead.
    if (require.main === module) {
      cleanupTimer = setInterval(() => {
        purgeExpiredTrash().catch((error) => console.error('[cleanup] Scheduled purge failed:', error.message));
      }, SIX_HOURS);
      cleanupTimer.unref();
    }

    const shutdown = async (signal) => {
      if (shuttingDown) return;
      shuttingDown = true;
      console.log(`\n[Vaultly] ${signal} received. Closing server...`);
      if (cleanupTimer) clearInterval(cleanupTimer);
      server.close(async () => {
        await disconnectDb();
        process.exit(0);
      });
      setTimeout(() => process.exit(1), 8000).unref();
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (error) {
    console.error('[Vaultly] Failed to start:', error.message);
    if (error.stack && !config.isProduction) console.error(error.stack);
    process.exit(1);
  }
}

if (require.main === module) {
  start();
}

module.exports = app;
