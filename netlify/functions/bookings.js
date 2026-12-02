// Lista os agendamentos recebidos. Só o admin logado pode ver (dados das clientes).

const { getStore } = require('@netlify/blobs');
const { isAuthenticated } = require('./utils/auth');

const STORE_NAME = 'lash-studio';
const BOOKINGS_KEY = 'bookings';

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  if (!isAuthenticated(event)) {
    return { statusCode: 401, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ error: 'Não autorizado.' }) };
  }

  const store = getStore(STORE_NAME);
  const bookings = (await store.get(BOOKINGS_KEY, { type: 'json' })) || [];
  bookings.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

  return {
    statusCode: 200,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(bookings),
  };
};
