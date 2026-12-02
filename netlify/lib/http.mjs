// Helpers de resposta/requisição HTTP usados por todas as functions.

export function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...extraHeaders,
    },
  });
}

export const error = (message, status = 400) => json({ error: message }, status);

// Lê o corpo JSON. Exige Content-Type: application/json (isso, junto com o cookie
// SameSite=Strict, impede que outro site dispare ações no painel em nome da Maria).
export async function readJson(req, maxBytes = 3_000_000) {
  const type = req.headers.get('content-type') || '';
  if (!type.toLowerCase().includes('application/json')) {
    throw Object.assign(new Error('Content-Type inválido.'), { status: 415 });
  }
  const text = await req.text();
  if (text.length > maxBytes) {
    throw Object.assign(new Error('Conteúdo grande demais.'), { status: 413 });
  }
  try {
    return JSON.parse(text || '{}');
  } catch {
    throw Object.assign(new Error('JSON inválido.'), { status: 400 });
  }
}

// Envolve um handler para transformar erros esperados em respostas limpas.
export function safe(handler) {
  return async (req, context) => {
    try {
      return await handler(req, context);
    } catch (err) {
      if (err && err.status) return error(err.message, err.status);
      console.error(err);
      return error('Erro interno. Tente novamente em instantes.', 500);
    }
  };
}

export const methodNotAllowed = () => error('Método não permitido.', 405);
