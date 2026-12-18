'use strict';

const { AppError } = require('./errors');

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function sendNoContent(res) {
  res.writeHead(204);
  res.end();
}

async function readJsonBody(req) {
  const chunks = [];

  for await (const chunk of req) {
    chunks.push(chunk);
  }

  if (chunks.length === 0) {
    return {};
  }

  const raw = Buffer.concat(chunks).toString('utf8');

  try {
    return JSON.parse(raw);
  } catch (error) {
    throw new AppError(400, 'El cuerpo de la solicitud no es JSON valido.');
  }
}

function parseId(value, label = 'id') {
  const numeric = Number(value);
  if (!Number.isInteger(numeric) || numeric <= 0) {
    throw new AppError(400, `El parametro ${label} debe ser un entero positivo.`);
  }
  return numeric;
}

module.exports = {
  sendJson,
  sendNoContent,
  readJsonBody,
  parseId,
};
