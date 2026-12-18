'use strict';

const path = require('node:path');

const ROOT_DIR = path.resolve(__dirname, '..');
const APP_DIR = path.resolve(ROOT_DIR, '..');

module.exports = {
  port: process.env.PORT ? Number(process.env.PORT) : 3000,
  staticDir: APP_DIR,
  authSecret: process.env.AUTH_SECRET || 'serenova-dev-secret',
  databaseUrl: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/serenova',
};
