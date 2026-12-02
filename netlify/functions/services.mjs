// /api/services
//   GET          público: estilos ativos (com preço final já calculado)
//   GET ?all=1   admin: todos, inclusive os ocultos
//   PUT          admin: { services: [...] } salva a lista inteira (a ordem do array é a ordem do site)
import { db, randomHex } from '../lib/store.mjs';
import { loadServices, finalPrice } from '../lib/defaults.mjs';
import { isAuthenticated, requireAuth } from '../lib/auth.mjs';
import { json, error, readJson, safe, methodNotAllowed } from '../lib/http.mjs';

const IMAGE_OK = /^(images\/[a-z0-9._-]{1,80}|\/api\/image\?id=[a-f0-9]{24})$/i;
const UPLOADED = /^\/api\/image\?id=([a-f0-9]{24})$/i;

function clean(raw, index) {
  const name = String(raw.name || '').replace(/\s+/g, ' ').trim();
  if (!name || name.length > 60) {
    throw Object.assign(new Error(`O estilo nº ${index + 1} precisa de um nome (até 60 letras).`), { status: 400 });
  }
  let price = null;
  if (raw.price !== null && raw.price !== undefined && raw.price !== '') {
    price = Number(raw.price);
    if (!Number.isFinite(price) || price < 0 || price > 99999) {
      throw Object.assign(new Error(`Preço inválido em "${name}".`), { status: 400 });
    }
    price = Math.round(price * 100) / 100;
  }
  const discountPercent = Math.round(Number(raw.discountPercent) || 0);
  if (discountPercent < 0 || discountPercent > 90) {
    throw Object.assign(new Error(`O desconto de "${name}" deve ficar entre 0% e 90%.`), { status: 400 });
  }
  const image = String(raw.image || '');
  if (!IMAGE_OK.test(image)) {
    throw Object.assign(new Error(`Foto inválida em "${name}".`), { status: 400 });
  }
  const id = /^[a-z0-9-]{1,40}$/.test(String(raw.id || '')) ? raw.id : `estilo-${randomHex(4)}`;
  return {
    id,
    name,
    description: String(raw.description || '').trim().slice(0, 220),
    price,
    discountPercent,
    image,
    active: raw.active !== false,
  };
}

export default safe(async (req) => {
  const store = db();

  if (req.method === 'GET') {
    const url = new URL(req.url);
    let list = await loadServices(store);
    const admin = isAuthenticated(req);
    if (!(admin && url.searchParams.get('all') === '1')) list = list.filter((s) => s.active);
    return json(list);
  }

  if (req.method === 'PUT') {
    requireAuth(req);
    const body = await readJson(req, 200_000);
    if (!Array.isArray(body.services) || body.services.length === 0) {
      return error('Mantenha pelo menos um estilo.');
    }
    if (body.services.length > 24) return error('No máximo 24 estilos.');

    const seen = new Set();
    const next = body.services.map((s, i) => {
      const c = clean(s, i);
      while (seen.has(c.id)) c.id = `estilo-${randomHex(4)}`;
      seen.add(c.id);
      return c;
    });

    const previous = await loadServices(store);
    await store.setJSON('services', next);

    // Apaga do banco as fotos enviadas que não são mais usadas.
    const stillUsed = new Set(next.map((s) => (UPLOADED.exec(s.image) || [])[1]).filter(Boolean));
    for (const s of previous) {
      const m = UPLOADED.exec(s.image || '');
      if (m && !stillUsed.has(m[1])) await store.delete(`img/${m[1]}`);
    }
    return json(next.map((s) => ({ ...s, finalPrice: finalPrice(s) })));
  }

  return methodNotAllowed();
});

export const config = { path: '/api/services' };
