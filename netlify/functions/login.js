const crypto = require('crypto');
const { createSessionCookie } = require('./utils/auth');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch (e) {
    return { statusCode: 400, body: JSON.stringify({ error: 'JSON inválido.' }) };
  }

  const { username, password } = body;

  // Credenciais vêm das variáveis de ambiente do Netlify (ADMIN_USER / ADMIN_PASSWORD).
  // Se não configuradas, usa os valores padrão pedidos (configure no Netlify para produção!).
  const expectedUser = process.env.ADMIN_USER || 'LashDesigner';
  const expectedPass = process.env.ADMIN_PASSWORD || 'Maria1234@';

  const safeCompare = (a, b) => {
    if (typeof a !== 'string' || typeof b !== 'string') return false;
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
  };

  const userOk = safeCompare(username, expectedUser);
  const passOk = safeCompare(password, expectedPass);

  if (!userOk || !passOk) {
    return {
      statusCode: 401,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: 'Usuário ou senha incorretos.' }),
    };
  }

  return {
    statusCode: 200,
    headers: {
      'Set-Cookie': createSessionCookie(),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ok: true }),
  };
};
