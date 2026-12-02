// Banco de dados: Netlify Blobs.
//
// Chaves usadas:
//   slot/<AAAA-MM-DDTHH:MM>   horário disponível (o id já é a data+hora, então não duplica)
//   claim/<id>                "carimbo" de reserva de um horário (criado de forma atômica)
//   booking/<id>              agendamento confirmado (nome, telefone, estilo...)
//   services                  lista de estilos/preços
//   settings                  WhatsApp, Instagram, aviso
//   img/<id>                  fotos enviadas pelo painel
//   rl/<hash>                 controle de tentativas de login
import { getStore } from '@netlify/blobs';
import crypto from 'node:crypto';

export function db() {
  return getStore({ name: 'lash-studio', consistency: 'strong' });
}

// Cria a chave SOMENTE se ela ainda não existir. Retorna true se foi ESTA chamada
// que criou (ou seja: "ganhei"), false se outra pessoa chegou antes.
// Usa a escrita condicional do Netlify Blobs (onlyIfNew), que é atômica.
export async function createOnce(store, key, value) {
  const token = crypto.randomUUID();
  const res = await store.setJSON(key, { ...value, _t: token }, { onlyIfNew: true });
  if (res && typeof res.modified === 'boolean') return res.modified;

  // Reserva de segurança para versões antigas da biblioteca que ignoram onlyIfNew.
  const existing = await store.get(key, { type: 'json' });
  if (existing && existing._t !== token) return false;
  await store.setJSON(key, { ...value, _t: token });
  const check = await store.get(key, { type: 'json' });
  return !!check && check._t === token;
}

export const randomHex = (bytes = 12) => crypto.randomBytes(bytes).toString('hex');

// ---------- horários ----------
export const SLOT_ID_RE = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/;

// "Agora" no fuso de Brasília (UTC-3, sem horário de verão), no formato dos ids.
export function nowBRT() {
  return new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 16);
}

export async function listIds(store, prefix) {
  const { blobs } = await store.list({ prefix });
  return blobs.map((b) => b.key.slice(prefix.length));
}

// Horários livres = slots que ainda não têm "claim".
export async function availableSlotIds(store) {
  const [slots, claims] = await Promise.all([listIds(store, 'slot/'), listIds(store, 'claim/')]);
  const taken = new Set(claims);
  return slots.filter((id) => SLOT_ID_RE.test(id) && !taken.has(id)).sort();
}

// Se existirem dados da versão anterior do site (listas "slots" e "bookings"),
// converte uma única vez para o formato novo.
export async function migrateLegacy(store) {
  const done = await store.get('migrated-v2');
  if (done) return;
  const oldSlots = (await store.get('slots', { type: 'json' })) || [];
  const oldBookings = (await store.get('bookings', { type: 'json' })) || [];
  for (const s of oldSlots) {
    if (!s || !s.date || !s.time) continue;
    await store.setJSON(`slot/${s.date}T${s.time}`, { date: s.date, time: s.time }, { onlyIfNew: true });
  }
  for (const b of oldBookings) {
    if (!b || !b.date || !b.time) continue;
    const id = `${b.date}T${b.time}`;
    await store.setJSON(`claim/${id}`, { migrated: true });
    await store.setJSON(`booking/${id}`, {
      id, date: b.date, time: b.time, name: b.name, phone: b.phone,
      serviceId: null, serviceName: null, price: null, createdAt: b.createdAt,
    });
  }
  await store.set('migrated-v2', new Date().toISOString());
}
