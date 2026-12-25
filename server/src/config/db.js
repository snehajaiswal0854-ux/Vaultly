'use strict';

const mongoose = require('mongoose');
const config = require('./env');

let memoryServer = null;

async function connectDb() {
  mongoose.set('strictQuery', true);

  if (config.mongoUri) {
    await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 15000 });
    return { kind: 'mongodb', label: 'MongoDB' };
  }

  if (config.isProduction) {
    throw new Error('MONGODB_URI is required in production. Add a MongoDB connection string to the environment.');
  }

  // Development fallback: a real MongoDB server that lives in memory for this process.
  const { MongoMemoryServer } = require('mongodb-memory-server');
  memoryServer = await MongoMemoryServer.create({
    binary: process.env.MONGOMS_VERSION ? { version: process.env.MONGOMS_VERSION } : undefined,
  });
  await mongoose.connect(memoryServer.getUri('vaultly'));
  return { kind: 'memory', label: 'in-memory MongoDB (development only)' };
}

async function disconnectDb() {
  await mongoose.disconnect().catch(() => {});
  if (memoryServer) {
    await memoryServer.stop().catch(() => {});
    memoryServer = null;
  }
}

module.exports = { connectDb, disconnectDb };
