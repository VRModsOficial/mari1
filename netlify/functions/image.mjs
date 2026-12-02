// /api/image
//   POST (admin)  { dataUrl: "data:image/jpeg;base64,..." }  -> { url }
//   GET  ?id=...  devolve a foto salva (cache longo: cada upload tem um id novo)
import { db, randomHex } from '../lib/store.mjs';
import { requireAuth } from '../lib/auth.mjs';
import { json, error, readJson, safe, methodNotAllowed } from '../lib/http.mjs';

const MAX_BYTES = 1_800_000;
const ID_RE = /^[a-f0-9]{24}$/;

// Confere o tipo real do arquivo pelos primeiros bytes (não confia no que o navegador diz).
function sniff(buf) {
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.slice(0, 8).toString('hex') === '89504e470d0a1a0a') return 'image/png';
  if (buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') return 'image/webp';
  return null;
}

export default safe(async (req) => {
  const store = db();

  if (req.method === 'GET') {
    const id = new URL(req.url).searchParams.get('id') || '';
    if (!ID_RE.test(id)) return error('Foto não encontrada.', 404);
    const entry = await store.getWithMetadata(`img/${id}`, { type: 'arrayBuffer' });
    if (!entry) return error('Foto não encontrada.', 404);
    const type = ['image/jpeg', 'image/png', 'image/webp'].includes(entry.metadata?.contentType)
      ? entry.metadata.contentType
      : 'image/jpeg';
    return new Response(entry.data, {
      headers: {
        'content-type': type,
        'cache-control': 'public, max-age=31536000, immutable',
        'x-content-type-options': 'nosniff',
      },
    });
  }

  if (req.method === 'POST') {
    requireAuth(req);
    const body = await readJson(req, 3_000_000);
    const m = /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(body.dataUrl || ''));
    if (!m) return error('Envie uma imagem JPG, PNG ou WEBP.');
    const buf = Buffer.from(m[1], 'base64');
    if (buf.length > MAX_BYTES) return error('Foto grande demais (máximo ~1,8 MB).', 413);
    const type = sniff(buf);
    if (!type) return error('Arquivo de imagem inválido.');

    const id = randomHex(12);
    await store.set(`img/${id}`, buf, { metadata: { contentType: type } });
    return json({ url: `/api/image?id=${id}` }, 201);
  }

  return methodNotAllowed();
});

export const config = { path: '/api/image' };
