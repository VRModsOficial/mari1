// Autenticação do painel admin: sessão assinada (HMAC) guardada em cookie HttpOnly.
// Não usa nenhuma biblioteca externa, só o módulo nativo "crypto" do Node.

const crypto = require('crypto');

const SESSION_COOKIE = 'lash_admin_session';
const SESSION_DURATION_MS = 8 * 60 * 60 * 1000; // 8 horas

function getSecret() {
  const secret = process.env.ADMIN_SESSION_SECRET;
  if (!secret) {
    // Se a variável de ambiente não foi configurada no Netlify, usamos um
    // valor de desenvolvimento. IMPORTANTE: configure ADMIN_SESSION_SECRET
    // nas variáveis de ambiente do Netlify em produção (veja o README).
    return 'dev-only-fallback-secret-troque-isso-no-netlify';
  }
  return secret;
}

function base64url(input) {
  return Buffer.from(input).toString('base64url');
}

function sign(payload) {
  const secret = getSecret();
  const data = base64url(JSON.stringify(payload));
  const hmac = crypto.createHmac('sha256', secret).update(data).digest('base64url');
  return `${data}.${hmac}`;
}

function verify(token) {
  try {
    const secret = getSecret();
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [data, hmac] = parts;
    const expected = crypto.createHmac('sha256', secret).update(data).digest('base64url');

    const a = Buffer.from(hmac);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    const payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch (e) {
    return null;
  }
}

function createSessionCookie() {
  const token = sign({ role: 'admin', exp: Date.now() + SESSION_DURATION_MS });
  const maxAge = Math.floor(SESSION_DURATION_MS / 1000);
  return `${SESSION_COOKIE}=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${maxAge}`;
}

function clearSessionCookie() {
  return `${SESSION_COOKIE}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`;
}

function parseCookies(header) {
  const cookies = {};
  if (!header) return cookies;
  header.split(';').forEach((pair) => {
    const idx = pair.indexOf('=');
    if (idx === -1) return;
    const key = pair.slice(0, idx).trim();
    const value = pair.slice(idx + 1).trim();
    cookies[key] = value;
  });
  return cookies;
}

function isAuthenticated(event) {
  const header = (event.headers && (event.headers.cookie || event.headers.Cookie)) || '';
  const cookies = parseCookies(header);
  const token = cookies[SESSION_COOKIE];
  if (!token) return false;
  return !!verify(token);
}

module.exports = {
  createSessionCookie,
  clearSessionCookie,
  isAuthenticated,
  SESSION_COOKIE,
};
