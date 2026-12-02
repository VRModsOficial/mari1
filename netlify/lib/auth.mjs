// Autenticação do painel: sessão assinada (HMAC-SHA256) em cookie HttpOnly.
import crypto from 'node:crypto';

const COOKIE = 'lash_admin_session';
const TTL_MS = 8 * 60 * 60 * 1000; // 8 horas

export function credentials() {
  return {
    user: process.env.ADMIN_USER || 'LashDesigner',
    pass: process.env.ADMIN_PASSWORD || 'Maria1234@',
  };
}

function secret() {
  if (process.env.ADMIN_SESSION_SECRET) return process.env.ADMIN_SESSION_SECRET;
  // Sem ADMIN_SESSION_SECRET configurado, deriva a chave da própria senha
  // (quem não sabe a senha não consegue forjar uma sessão).
  const { user, pass } = credentials();
  return crypto.createHash('sha256').update(`maria-lash|${user}|${pass}`).digest('hex');
}

const digest = (s) => crypto.createHash('sha256').update(String(s)).digest();

// Comparação em tempo constante (não vaza tamanho nem conteúdo).
export function safeEqual(a, b) {
  return crypto.timingSafeEqual(digest(a), digest(b));
}

function sign(payload) {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const mac = crypto.createHmac('sha256', secret()).update(data).digest('base64url');
  return `${data}.${mac}`;
}

function verify(token) {
  try {
    const [data, mac] = String(token).split('.');
    if (!data || !mac) return null;
    const expected = crypto.createHmac('sha256', secret()).update(data).digest('base64url');
    if (!safeEqual(mac, expected)) return null;
    const payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export function sessionCookie() {
  const token = sign({ role: 'admin', exp: Date.now() + TTL_MS });
  return `${COOKIE}=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${Math.floor(TTL_MS / 1000)}`;
}

export function clearedCookie() {
  return `${COOKIE}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`;
}

export function isAuthenticated(req) {
  const header = req.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i === -1) continue;
    if (part.slice(0, i).trim() === COOKIE) {
      return !!verify(part.slice(i + 1).trim());
    }
  }
  return false;
}

export function requireAuth(req) {
  if (!isAuthenticated(req)) {
    throw Object.assign(new Error('Não autorizado. Faça login novamente.'), { status: 401 });
  }
}
