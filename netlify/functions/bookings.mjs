// /api/bookings  (somente admin)
//   GET                       lista os agendamentos
//   DELETE ?id=...&reopen=1   cancela; com reopen=1 o horário volta a ficar disponível
import { db, migrateLegacy, SLOT_ID_RE } from '../lib/store.mjs';
import { requireAuth } from '../lib/auth.mjs';
import { json, error, safe, methodNotAllowed } from '../lib/http.mjs';

export default safe(async (req) => {
  requireAuth(req);
  const store = db();
  await migrateLegacy(store);

  if (req.method === 'GET') {
    const { blobs } = await store.list({ prefix: 'booking/' });
    const rows = await Promise.all(blobs.map((b) => store.get(b.key, { type: 'json' })));
    const bookings = rows.filter(Boolean).sort((a, b) => a.id.localeCompare(b.id));
    return json(bookings);
  }

  if (req.method === 'DELETE') {
    const url = new URL(req.url);
    const id = url.searchParams.get('id') || '';
    if (!SLOT_ID_RE.test(id)) return error('Agendamento inválido.');
    const booking = await store.get(`booking/${id}`, { type: 'json' });
    if (!booking) return error('Agendamento não encontrado.', 404);

    await store.delete(`booking/${id}`);
    await store.delete(`claim/${id}`);
    if (url.searchParams.get('reopen') === '1') {
      await store.setJSON(`slot/${id}`, { date: booking.date, time: booking.time });
    }
    return json({ ok: true });
  }

  return methodNotAllowed();
});

export const config = { path: '/api/bookings' };
