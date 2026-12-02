// /api/settings
//   GET   público: { whatsapp, instagram, banner }
//   PUT   admin:   salva os mesmos campos
import { db } from '../lib/store.mjs';
import { DEFAULT_SETTINGS } from '../lib/defaults.mjs';
import { requireAuth } from '../lib/auth.mjs';
import { json, error, readJson, safe, methodNotAllowed } from '../lib/http.mjs';

export default safe(async (req) => {
  const store = db();

  if (req.method === 'GET') {
    const saved = (await store.get('settings', { type: 'json' })) || {};
    return json({ ...DEFAULT_SETTINGS, ...saved }, 200, { 'cache-control': 'no-cache' });
  }

  if (req.method === 'PUT') {
    requireAuth(req);
    const b = await readJson(req, 20_000);

    let whatsapp = String(b.whatsapp || '').replace(/\D/g, '');
    if (whatsapp && !whatsapp.startsWith('55')) whatsapp = '55' + whatsapp;
    if (whatsapp && (whatsapp.length < 12 || whatsapp.length > 13)) {
      return error('WhatsApp inválido. Use DDD + número, ex.: (11) 91234-5678.');
    }

    let instagram = String(b.instagram || '').trim()
      .replace(/^https?:\/\/(www\.)?instagram\.com\//i, '')
      .replace(/^@/, '')
      .replace(/[/?#].*$/, '');
    if (instagram && !/^[A-Za-z0-9._]{1,30}$/.test(instagram)) {
      return error('Instagram inválido. Use só o @usuario.');
    }

    const banner = String(b.banner || '').replace(/\s+/g, ' ').trim().slice(0, 140);

    const settings = { whatsapp, instagram, banner };
    await store.setJSON('settings', settings);
    return json(settings);
  }

  return methodNotAllowed();
});

export const config = { path: '/api/settings' };
