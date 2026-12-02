import { clearedCookie } from '../lib/auth.mjs';
import { json } from '../lib/http.mjs';

export default async () => json({ ok: true }, 200, { 'set-cookie': clearedCookie() });

export const config = { path: '/api/logout' };
