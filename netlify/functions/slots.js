// Lista/gerencia os horários DISPONÍVEIS.
// GET  -> qualquer pessoa pode ver os horários disponíveis (página de agendamento)
// POST -> só o admin logado pode adicionar um novo horário
// DELETE -> só o admin logado pode remover um horário da lista
//
// Os dados ficam salvos no Netlify Blobs (banco de dados chave-valor do Netlify),
// então persistem entre deploys e reinícios das funções.

const { getStore } = require('@netlify/blobs');
const { isAuthenticated } = require('./utils/auth');

const STORE_NAME = 'lash-studio';
const SLOTS_KEY = 'slots';

async function readSlots(store) {
  const data = await store.get(SLOTS_KEY, { type: 'json' });
  return Array.isArray(data) ? data : [];
}

function isValidDate(str) {
  return /^\d{4}-\d{2}-\d{2}$/.test(str);
}
function isValidTime(str) {
  return /^\d{2}:\d{2}$/.test(str);
}

exports.handler = async (event) => {
  const store = getStore(STORE_NAME);

  if (event.httpMethod === 'GET') {
    const slots = await readSlots(store);
    slots.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(slots),
    };
  }

  if (event.httpMethod === 'POST') {
    if (!isAuthenticated(event)) {
      return { statusCode: 401, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ error: 'Não autorizado.' }) };
    }

    let body;
    try {
      body = JSON.parse(event.body || '{}');
    } catch (e) {
      return { statusCode: 400, body: JSON.stringify({ error: 'JSON inválido.' }) };
    }

    const { date, time } = body;
    if (!isValidDate(date) || !isValidTime(time)) {
      return { statusCode: 400, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ error: 'Data e horário obrigatórios/válidos.' }) };
    }

    const slots = await readSlots(store);
    const exists = slots.some((s) => s.date === date && s.time === time);
    if (exists) {
      return { statusCode: 409, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ error: 'Esse horário já está cadastrado.' }) };
    }

    const newSlot = {
      id: `${date}T${time}-${crypto_randomId()}`,
      date,
      time,
    };
    slots.push(newSlot);
    await store.setJSON(SLOTS_KEY, slots);

    return { statusCode: 201, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(newSlot) };
  }

  if (event.httpMethod === 'DELETE') {
    if (!isAuthenticated(event)) {
      return { statusCode: 401, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ error: 'Não autorizado.' }) };
    }
    const id = event.queryStringParameters && event.queryStringParameters.id;
    if (!id) {
      return { statusCode: 400, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ error: 'id é obrigatório.' }) };
    }
    let slots = await readSlots(store);
    slots = slots.filter((s) => s.id !== id);
    await store.setJSON(SLOTS_KEY, slots);
    return { statusCode: 200, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ok: true }) };
  }

  return { statusCode: 405, body: 'Method Not Allowed' };
};

function crypto_randomId() {
  return Math.random().toString(36).slice(2, 8) + Math.random().toString(36).slice(2, 8);
}
