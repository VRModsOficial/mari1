// POST /api/login  { username, password }
// Protegido contra tentativa em massa: 5 erros seguidos bloqueiam o IP por 15 minutos.
import crypto from 'node:crypto';
import { db } from '../lib/store.mjs';
import { credentials, safeEqual, sessionCookie } from '../lib/auth.mjs';
import { json, error, readJson, safe, methodNotAllowed } from '../lib/http.mjs';

const MAX_FAILS = 5;
const WINDOW_MS = 15 * 60 * 1000;

export default safe(async (req, context) => {
  if (req.method !== 'POST') return methodNotAllowed();

  const { username, password } = await readJson(req, 10_000);

  const store = db();
  const ip =
    (context && context.ip) ||
    req.headers.get('x-nf-client-connection-ip') ||
    (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
    'desconhecido';
  const key = 'rl/' + crypto.createHash('sha256').update(ip).digest('hex').slice(0, 32);
  const now = Date.now();
  let rec = (await store.get(key, { type: 'json' })) || { count: 0, first: now, until: 0 };

  if (rec.until > now) {
    const min = Math.ceil((rec.until - now) / 60000);
    return error(`Muitas tentativas. Tente novamente em ${min} minuto(s).`, 429);
  }
  if (now - rec.first > WINDOW_MS) rec = { count: 0, first: now, until: 0 };

  const { user, pass } = credentials();
  // Sempre compara os dois campos (sem "curto-circuito") para não vazar qual deles errou.
  const okUser = safeEqual(username ?? '', user);
  const okPass = safeEqual(password ?? '', pass);

  if (!(okUser && okPass)) {
    rec.count += 1;
    if (rec.count >= MAX_FAILS) rec.until = now + WINDOW_MS;
    await store.setJSON(key, rec);
    return error('Usuário ou senha incorretos.', 401);
  }

  if (rec.count) await store.delete(key);
  return json({ ok: true }, 200, { 'set-cookie': sessionCookie() });
});

export const config = { path: '/api/login' };
