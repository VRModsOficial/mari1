// POST /api/book  { slotId, name, phone, serviceId? }
//
// Garantia de "um horário, uma cliente": a reserva usa uma escrita condicional ATÔMICA
// (claim/<horário> só pode ser criado uma vez). Se duas pessoas clicarem juntas,
// só uma "ganha"; a outra recebe a mensagem para escolher outro horário.
import { db, createOnce, SLOT_ID_RE, nowBRT } from '../lib/store.mjs';
import { loadServices } from '../lib/defaults.mjs';
import { json, error, readJson, safe, methodNotAllowed } from '../lib/http.mjs';

const GONE = 'Esse horário acabou de ser reservado por outra pessoa. Escolha outro, por favor.';

export default safe(async (req) => {
  if (req.method !== 'POST') return methodNotAllowed();
  const body = await readJson(req, 20_000);

  // Campo-armadilha para robôs (invisível no site): se vier preenchido, finge sucesso.
  if (body.website) return json({ ok: true });

  const slotId = String(body.slotId || '');
  const name = String(body.name || '').replace(/\s+/g, ' ').trim();
  const phone = String(body.phone || '').trim();
  const digits = phone.replace(/\D/g, '');

  if (!SLOT_ID_RE.test(slotId)) return error('Horário inválido.');
  if (name.length < 2 || name.length > 80 || /[<>]/.test(name)) return error('Informe seu nome.');
  if (digits.length < 10 || digits.length > 13 || phone.length > 30) {
    return error('Informe um telefone válido com DDD.');
  }

  const store = db();
  if (slotId < nowBRT()) return error(GONE, 409);

  const slot = await store.get(`slot/${slotId}`, { type: 'json' });
  if (!slot) return error(GONE, 409);

  let service = null;
  if (body.serviceId) {
    const all = await loadServices(store);
    service = all.find((s) => s.id === String(body.serviceId)) || null;
  }

  // O momento decisivo: só UMA chamada consegue criar este carimbo.
  const won = await createOnce(store, `claim/${slotId}`, { at: new Date().toISOString() });
  if (!won) return error(GONE, 409);

  const booking = {
    id: slotId,
    date: slotId.slice(0, 10),
    time: slotId.slice(11),
    name,
    phone,
    serviceId: service ? service.id : null,
    serviceName: service ? service.name : null,
    price: service ? service.finalPrice : null,
    createdAt: new Date().toISOString(),
  };
  await store.setJSON(`booking/${slotId}`, booking);
  await store.delete(`slot/${slotId}`); // some da lista pública

  return json({ ok: true, booking: { date: booking.date, time: booking.time, serviceName: booking.serviceName } }, 201);
});

export const config = { path: '/api/book' };
