import {
  Env,
  PagesFunction,
  cleanDni,
  ensureSchema,
  jsonResponse,
} from '../../utils/cf';

const MAX_DATA_URL_LENGTH = 250_000;
const BASE64_IMAGE_REGEX = /^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/;

function decodeBase64DataUrl(dataUrl: string): { bytes: Uint8Array; contentType: string } | null {
  const match = dataUrl.match(BASE64_IMAGE_REGEX);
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

function encodeBytesToDataUrl(bytes: Uint8Array, contentType: string): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `data:${contentType};base64,${btoa(binary)}`;
}

export const onRequestGet: PagesFunction<Env, 'dni'> = async ({ request, params, env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);
  const dni = cleanDni(decodeURIComponent(String(params.dni || '')));
  if (dni.length < 6) return jsonResponse({ error: 'DNI inválido.' }, 400);

  try {
    await ensureSchema(env.DB);
    const row = await env.DB.prepare('SELECT avatar_base64 FROM clients WHERE dni = ?')
      .bind(dni)
      .first<{ avatar_base64: string | null }>();

    const dataUrl = row?.avatar_base64 || null;
    const url = new URL(request.url);
    const accept = request.headers.get('Accept') || '';
    const wantsJson = url.searchParams.get('format') === 'json' || accept.includes('application/json');

    if (!dataUrl) {
      return jsonResponse({ error: 'Foto de perfil no encontrada.' }, 404);
    }

    if (wantsJson) {
      return jsonResponse({ ok: true, dni, dataUrl });
    }

    const decoded = decodeBase64DataUrl(dataUrl);
    if (!decoded) {
      return jsonResponse({ error: 'Formato de imagen almacenado inválido.' }, 500);
    }

    return new Response(decoded.bytes.slice().buffer, {
      status: 200,
      headers: {
        'Content-Type': decoded.contentType,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('Get D1 Base64 avatar failed:', err);
    return jsonResponse({ error: 'Error al leer foto desde D1.' }, 500);
  }
};

async function handleUploadAvatar(request: Request, env: Env, dni: string): Promise<Response> {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);
  await ensureSchema(env.DB);

  let dataUrl: string | null = null;
  const reqContentType = request.headers.get('Content-Type') || '';

  if (reqContentType.includes('multipart/form-data')) {
    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return jsonResponse({ error: 'Archivo de imagen faltante.' }, 400);
    }
    if (!['image/webp', 'image/jpeg', 'image/png'].includes(file.type)) {
      return jsonResponse({ error: 'Formato inválido: solo WebP, JPEG o PNG.' }, 400);
    }
    if (file.size > 180 * 1024) {
      return jsonResponse({ error: 'La imagen supera el límite comprimido permitido.' }, 400);
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    dataUrl = encodeBytesToDataUrl(bytes, file.type);
  } else {
    const body = (await request.json()) as { dataUrl?: unknown; avatarBase64?: unknown };
    const raw = body.dataUrl !== undefined ? body.dataUrl : body.avatarBase64;
    if (raw === null || raw === '') {
      await env.DB.prepare('UPDATE clients SET avatar_base64 = NULL, updated_at = ? WHERE dni = ?')
        .bind(new Date().toISOString(), dni)
        .run();
      return jsonResponse({ ok: true, dni, dataUrl: null });
    }
    if (typeof raw !== 'string') {
      return jsonResponse({ error: 'Imagen Base64 inválida.' }, 400);
    }
    if (raw.length > MAX_DATA_URL_LENGTH || !BASE64_IMAGE_REGEX.test(raw)) {
      return jsonResponse({ error: 'Formato inválido o imagen demasiado pesada.' }, 400);
    }
    dataUrl = raw;
  }

  await env.DB.prepare('UPDATE clients SET avatar_base64 = ?, updated_at = ? WHERE dni = ?')
    .bind(dataUrl, new Date().toISOString(), dni)
    .run();

  return jsonResponse({ ok: true, dni, dataUrl });
}

export const onRequestPut: PagesFunction<Env, 'dni'> = async ({ request, params, env }) => {
  const dni = cleanDni(decodeURIComponent(String(params.dni || '')));
  if (dni.length < 6) return jsonResponse({ error: 'DNI inválido.' }, 400);
  try {
    return await handleUploadAvatar(request, env, dni);
  } catch (err) {
    console.error('Save D1 Base64 avatar failed:', err);
    return jsonResponse({ error: 'Error al guardar foto en D1.' }, 500);
  }
};

export const onRequestPost: PagesFunction<Env, 'dni'> = onRequestPut;

export const onRequestDelete: PagesFunction<Env, 'dni'> = async ({ params, env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);
  const dni = cleanDni(decodeURIComponent(String(params.dni || '')));
  if (dni.length < 6) return jsonResponse({ error: 'DNI inválido.' }, 400);

  try {
    await ensureSchema(env.DB);
    await env.DB.prepare('UPDATE clients SET avatar_base64 = NULL, updated_at = ? WHERE dni = ?')
      .bind(new Date().toISOString(), dni)
      .run();
    return jsonResponse({ ok: true, dni, dataUrl: null });
  } catch (err) {
    console.error('Delete D1 avatar failed:', err);
    return jsonResponse({ error: 'Error al eliminar foto en D1.' }, 500);
  }
};
