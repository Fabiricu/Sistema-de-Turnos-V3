'use strict';

const crypto = require('node:crypto');
const { AppError } = require('./errors');

class TokenAuth {
  constructor(secret) {
    this.secret = secret;
  }

  sign(payload) {
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const signature = this.hmac(body);
    return `${body}.${signature}`;
  }

  verify(token) {
    if (!token || !token.includes('.')) {
      throw new AppError(401, 'Token invalido.');
    }

    const [body, signature] = token.split('.');
    if (this.hmac(body) !== signature) {
      throw new AppError(401, 'Firma de token invalida.');
    }

    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (payload.exp && Date.now() > payload.exp) {
      throw new AppError(401, 'La sesion expiro.');
    }

    return payload;
  }

  getBearerToken(req) {
    const header = req.headers.authorization || '';
    const match = header.match(/^Bearer\s+(.+)$/i);
    return match ? match[1] : null;
  }

  hmac(value) {
    return crypto.createHmac('sha256', this.secret).update(value).digest('base64url');
  }
}

module.exports = { TokenAuth };
