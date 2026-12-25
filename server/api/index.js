'use strict';

const app = require('../src/app');
const { connectDb } = require('../src/config/db');
const config = require('../src/config/env');

let dbReady = false;
let dbPromise = null;

async function ensureDb() {
  if (dbReady) return;
  if (!dbPromise) {
    dbPromise = connectDb()
      .then((result) => {
        app.locals.dbLabel = result.label;
        dbReady = true;
        return result;
      })
      .catch((error) => {
        dbPromise = null;
        throw error;
      });
  }
  await dbPromise;
}

module.exports = async (req, res) => {
  try {
    await ensureDb();
  } catch (error) {
    console.error('[Vaultly] Database connection failed:', error.message);
    if (!res.headersSent) {
      res.status(503).json({ status: 'error', message: 'Database is unavailable. Please try again.' });
    }
    return;
  }
  return app(req, res);
};