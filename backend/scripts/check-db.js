'use strict';

const appConfig = require('../src/config');
const { createDbPool } = require('../src/db');

async function main() {
  const pool = createDbPool(appConfig.databaseUrl);

  try {
    const result = await pool.query('SELECT NOW() AS now, current_database() AS db');
    const row = result.rows[0];
    console.log(`PostgreSQL conectado: db=${row.db} now=${row.now.toISOString()}`);
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error('No se pudo conectar a PostgreSQL:', error.message);
  process.exitCode = 1;
});
