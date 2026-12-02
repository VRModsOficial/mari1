// /api/slots
//   GET     público: horários livres (futuros). Admin com ?all=1 vê também os passados.
//   POST    admin:   { date: "2026-12-05", times: ["09:00","11:00"] }  cria vários de uma vez
//   DELETE  admin:   ?id=2026-12-05T09:00   remove um horário livre
//                    ?past=1                remove todos os horários livres que já passaram
import { db, createOnce, availableSlotIds, migrateLegacy, nowBRT, SLOT_ID_RE } from '../lib/store.mjs';
import { isAuthenticated, requireAuth } from '../lib/auth.mjs';
import { json, error, readJson, safe, methodNotAllowed } from '../lib/http.mjs';

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

const toSlot = (id, now) => ({ id, date: id.slice(0, 10), time: id.slice(11), past: id < now });

export default safe(async (req) => {
  const store = db();
  await migrateLegacy(store);
  const url = new URL(req.url);
  const now = nowBRT();

  if (req.method === 'GET') {
    const wantAll = url.searchParams.get('all') === '1' && isAuthenticated(req);
    let ids = await availableSlotIds(store);
    if (!wantAll) ids = ids.filter((id) => id >= now);
    return json(ids.map((id) => toSlot(id, now)));
  }

  if (req.method === 'POST') {
    requireAuth(req);
    const body = await readJson(req, 50_000);
    const date = String(body.date || '');
    const d = new Date(date + 'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(d) || d.toISOString().slice(0, 10) !== date) {
      return error('Data inválida.');
    }
    const times = [...new Set([].concat(body.times ?? body.time ?? []).map(String))];
    if (!times.length) return error('Escolha pelo menos um horário.');
    if (times.length > 48) return error('Muitos horários de uma vez (máximo 48).');
    if (times.some((t) => !TIME_RE.test(t))) return error('Horário inválido.');

    const claimed = new Set((await store.list({ prefix: 'claim/' })).blobs.map((b) => b.key.slice(6)));
    const result = { created: 0, existing: 0, booked: 0, past: 0 };
    for (const t of times.sort()) {
      const id = `${date}T${t}`;
      if (id < now) { result.past += 1; continue; }
      if (claimed.has(id)) { result.booked += 1; continue; }
      const ok = await createOnce(store, `slot/${id}`, { date, time: t });
      result[ok ? 'created' : 'existing'] += 1;
    }
    return json(result, 201);
  }

  if (req.method === 'DELETE') {
    requireAuth(req);
    if (url.searchParams.get('past') === '1') {
      const ids = (await availableSlotIds(store)).filter((id) => id < now);
      await Promise.all(ids.map((id) => store.delete(`slot/${id}`)));
      return json({ removed: ids.length });
    }
    const id = url.searchParams.get('id') || '';
    if (!SLOT_ID_RE.test(id)) return error('Horário inválido.');
    await store.delete(`slot/${id}`);
    return json({ ok: true });
  }

  return methodNotAllowed();
});

export const config = { path: '/api/slots' };
