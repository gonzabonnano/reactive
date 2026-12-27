import {
  Env,
  PagesFunction,
  cleanDni,
  ensureSchema,
  jsonResponse,
} from '../../utils/cf';

const MAX_AVATAR_BYTES = 512 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/webp', 'image/jpeg', 'image/png']);

function avatarObjectKey(dni: string): string {
  return `avatars/${dni}`;
}

function decodeBase64DataUrl(dataUrl: string): { bytes: Uint8Array; contentType: string } | null {
  const match = dataUrl.match(/^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const contentType = match[1];
  const base64 = match[2];
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { bytes, contentType };
}

export const onRequestGet: PagesFunction<Env, 'dni'> = async ({ params, env }) => {
  if (!env.BUCKET) return jsonResponse({ error: 'Binding BUCKET (R2) no configurado.' }, 500);
  const dni = cleanDni(decodeURIComponent(String(params.dni || '')));
  if (dni.length < 6) return jsonResponse({ error: 'DNI inválido.' }, 400);

  try {
    const object = await env.BUCKET.get(avatarObjectKey(dni));
    if (!object) {
      return jsonResponse({ error: 'Foto de perfil no encontrada.' }, 404);
    }

    const headers = new Headers();
    object.writeHttpMetadata?.(headers);
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', object.httpMetadata?.contentType || 'image/webp');
    }
    headers.set('Cache-Control', 'public, max-age=3600');
    if (object.httpEtag) {
      headers.set('ETag', object.httpEtag);
    }

    return new Response(object.body, { status: 200, headers });
  } catch (err) {
    console.error('Get R2 avatar failed:', err);
    return jsonResponse({ error: 'Error al leer foto desde R2.' }, 500);
  }
};

async function handleUploadAvatar(request: Request, env: Env, dni: string): Promise<Response> {
  if (!env.BUCKET) return jsonResponse({ error: 'Binding BUCKET (R2) no configurado.' }, 500);

  let bytes: Uint8Array | null = null;
  let contentType = 'image/webp';

  const reqContentType = request.headers.get('Content-Type') || '';

  if (reqContentType.includes('multipart/form-data')) {
    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return jsonResponse({ error: 'Archivo de imagen faltante.' }, 400);
    }
    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      return jsonResponse({ error: 'Formato inválido: solo WebP, JPEG o PNG.' }, 400);
    }
    if (file.size > MAX_AVATAR_BYTES) {
      return jsonResponse({ error: 'La imagen supera el límite de 512 KB.' }, 400);
    }
    contentType = file.type;
    bytes = new Uint8Array(await file.arrayBuffer());
  } else {
    const body = (await request.json()) as { dataUrl?: unknown; avatarBase64?: unknown };
    const raw = typeof body.dataUrl === 'string' ? body.dataUrl : body.avatarBase64;
    if (raw === null || raw === '') {
      await env.BUCKET.delete(avatarObjectKey(dni));
      if (env.DB) {
        await ensureSchema(env.DB);
        await env.DB.prepare('UPDATE clients SET avatar_key = NULL, updated_at = ? WHERE dni = ?')
          .bind(new Date().toISOString(), dni)
          .run();
      }
      return jsonResponse({ ok: true, dni, url: null });
    }
    if (typeof raw !== 'string') {
      return jsonResponse({ error: 'Imagen inválida.' }, 400);
    }
    const decoded = decodeBase64DataUrl(raw);
    if (!decoded) {
      return jsonResponse({ error: 'Formato inválido: solo WebP, JPEG o PNG.' }, 400);
    }
    if (decoded.bytes.byteLength > MAX_AVATAR_BYTES) {
      return jsonResponse({ error: 'La imagen supera el límite de 512 KB.' }, 400);
    }
    bytes = decoded.bytes;
    contentType = decoded.contentType;
  }

  const key = avatarObjectKey(dni);
  await env.BUCKET.put(key, bytes, {
    httpMetadata: {
      contentType,
      cacheControl: 'public, max-age=3600',
    },
  });

  if (env.DB) {
    await ensureSchema(env.DB);
    await env.DB.prepare('UPDATE clients SET avatar_key = ?, updated_at = ? WHERE dni = ?')
      .bind(key, new Date().toISOString(), dni)
      .run();
  }

  const url = `/api/avatars/${encodeURIComponent(dni)}?v=${Date.now()}`;
  return jsonResponse({ ok: true, dni, key, url });
}

export const onRequestPut: PagesFunction<Env, 'dni'> = async ({ request, params, env }) => {
  const dni = cleanDni(decodeURIComponent(String(params.dni || '')));
  if (dni.length < 6) return jsonResponse({ error: 'DNI inválido.' }, 400);
  try {
    return await handleUploadAvatar(request, env, dni);
  } catch (err) {
    console.error('Upload R2 avatar failed:', err);
    return jsonResponse({ error: 'Error al subir foto a R2.' }, 500);
  }
};

export const onRequestPost: PagesFunction<Env, 'dni'> = onRequestPut;

export const onRequestDelete: PagesFunction<Env, 'dni'> = async ({ params, env }) => {
  if (!env.BUCKET) return jsonResponse({ error: 'Binding BUCKET (R2) no configurado.' }, 500);
  const dni = cleanDni(decodeURIComponent(String(params.dni || '')));
  if (dni.length < 6) return jsonResponse({ error: 'DNI inválido.' }, 400);

  try {
    await env.BUCKET.delete(avatarObjectKey(dni));
    if (env.DB) {
      await ensureSchema(env.DB);
      await env.DB.prepare('UPDATE clients SET avatar_key = NULL, updated_at = ? WHERE dni = ?')
        .bind(new Date().toISOString(), dni)
        .run();
    }
    return jsonResponse({ ok: true, dni, url: null });
  } catch (err) {
    console.error('Delete R2 avatar failed:', err);
    return jsonResponse({ error: 'Error al eliminar foto en R2.' }, 500);
  }
};
