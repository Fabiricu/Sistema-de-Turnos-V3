'use strict';

const { Pool } = require('pg');

function createDbPool(connectionString) {
  return new Pool({
    connectionString,
    ssl: process.env.PGSSLMODE === 'require' ? { rejectUnauthorized: false } : false,
  });
}

module.exports = { createDbPool };
