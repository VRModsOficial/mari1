// Recebe o agendamento de uma cliente: nome, telefone e o horário escolhido.
// Ao confirmar, o horário é REMOVIDO da lista de disponíveis (para ninguém
// mais poder marcar o mesmo horário) e a reserva é salva na lista de
// agendamentos, que aparece no painel admin.

const { getStore } = require('@netlify/blobs');

const STORE_NAME = 'lash-studio';
const SLOTS_KEY = 'slots';
const BOOKINGS_KEY = 'bookings';

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch (e) {
    return { statusCode: 400, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ error: 'JSON inválido.' }) };
  }

  const { slotId, name, phone } = body;
  if (!slotId || !name || !phone) {
    return { statusCode: 400, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ error: 'Nome, telefone e horário são obrigatórios.' }) };
  }

  const cleanName = String(name).trim().slice(0, 100);
  const cleanPhone = String(phone).trim().slice(0, 30);
  if (!cleanName || !cleanPhone) {
    return { statusCode: 400, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ error: 'Nome e telefone inválidos.' }) };
  }

  const store = getStore(STORE_NAME);
  const slots = (await store.get(SLOTS_KEY, { type: 'json' })) || [];
  const slotIndex = slots.findIndex((s) => s.id === slotId);

  if (slotIndex === -1) {
    return {
      statusCode: 409,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: 'Esse horário não está mais disponível. Por favor escolha outro.' }),
    };
  }

  const slot = slots[slotIndex];
  slots.splice(slotIndex, 1);

  const bookings = (await store.get(BOOKINGS_KEY, { type: 'json' })) || [];
  const booking = {
    id: `${slot.id}-${Date.now()}`,
    slotId: slot.id,
    date: slot.date,
    time: slot.time,
    name: cleanName,
    phone: cleanPhone,
    createdAt: new Date().toISOString(),
  };
  bookings.push(booking);

  // Salva as duas listas atualizadas no banco de dados (Netlify Blobs)
  await store.setJSON(SLOTS_KEY, slots);
  await store.setJSON(BOOKINGS_KEY, bookings);

  return {
    statusCode: 201,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ok: true, booking }),
  };
};
