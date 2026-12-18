'use strict';

const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { TokenAuth } = require('./auth');
const { createDbPool } = require('./db');
const { ClinicService } = require('./service');
const { createRouter } = require('./router');
const appConfig = require('./config');

const STATIC_CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

async function bootstrap() {
  const pool = createDbPool(appConfig.databaseUrl);
  await pool.query('SELECT 1');

  const service = new ClinicService(pool);
  const tokenAuth = new TokenAuth(appConfig.authSecret);
  const router = createRouter(service, tokenAuth);

  const server = http.createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (req.url.startsWith('/api/')) {
      await router(req, res);
      return;
    }

    await serveStatic(req, res);
  });

  server.listen(appConfig.port, () => {
    console.log(`SERENOVA API escuchando en http://localhost:${appConfig.port}`);
  });

  process.on('SIGINT', async () => {
    await pool.end();
    process.exit(0);
  });

  process.on('SIGTERM', async () => {
    await pool.end();
    process.exit(0);
  });
}

async function serveStatic(req, res) {
  const requestPath = new URL(req.url, 'http://localhost').pathname;
  const normalized = requestPath === '/' ? '/login.html' : requestPath;
  const resolvedPath = path.resolve(appConfig.staticDir, `.${normalized}`);

  if (!resolvedPath.startsWith(appConfig.staticDir)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  try {
    const content = await fs.readFile(resolvedPath);
    const ext = path.extname(resolvedPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': STATIC_CONTENT_TYPES[ext] || 'application/octet-stream',
    });
    res.end(content);
  } catch (error) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }
}

bootstrap().catch((error) => {
  console.error('No se pudo iniciar el backend:', error);
  process.exitCode = 1;
});
