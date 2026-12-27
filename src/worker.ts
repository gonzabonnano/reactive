// Cloudflare Worker entrypoint: handles /api/* with D1 (DB) and serves static SPA assets (ASSETS).

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  run<T = Record<string, unknown>>(): Promise<{ success: boolean; results?: T[] }>;
  all<T = Record<string, unknown>>(): Promise<{ success: boolean; results: T[] }>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

export interface Fetcher {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

export interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
}

const MAX_AVATAR_BASE64_CHARS = 250_000;
const VALID_AVATAR_DATA_URL_RE = /^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function normalizeDni(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 12);
}

async function ensureAvatarTable(db: D1Database): Promise<void> {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS client_avatars (
        dni TEXT PRIMARY KEY,
        avatar_base64 TEXT,
        updated_at TEXT NOT NULL
      )`,
    )
    .run();
}

async function handleApiRequest(request: Request, env: Env, url: URL): Promise<Response> {
  if (!env.DB) {
    return jsonResponse({ error: 'Binding DB (D1) no configurado.' }, 500);
  }

  const pathname = url.pathname;

  // Health check endpoint
  if (pathname === '/api/health' && request.method === 'GET') {
    await env.DB.prepare('SELECT 1 AS ok').first();
    return jsonResponse({ ok: true, database: 'D1' });
  }

  // Profile avatar endpoints: /api/avatars/:dni
  const avatarMatch = pathname.match(/^\/api\/avatars\/([^/]+)$/);
  if (avatarMatch) {
    const dni = normalizeDni(decodeURIComponent(avatarMatch[1]));
    if (dni.length < 6) {
      return jsonResponse({ error: 'DNI inválido.' }, 400);
    }

    await ensureAvatarTable(env.DB);

    if (request.method === 'GET') {
      const row = await env.DB.prepare(
        'SELECT dni, avatar_base64, updated_at FROM client_avatars WHERE dni = ?',
      )
        .bind(dni)
        .first<{ dni: string; avatar_base64: string | null; updated_at: string }>();

      return jsonResponse({
        dni,
        avatarBase64: row?.avatar_base64 ?? null,
        updatedAt: row?.updated_at ?? null,
      });
    }

    if (request.method === 'PUT' || request.method === 'POST') {
      let body: { avatarBase64?: unknown };
      try {
        body = (await request.json()) as { avatarBase64?: unknown };
      } catch {
        return jsonResponse({ error: 'Cuerpo JSON inválido.' }, 400);
      }

      const rawAvatar = body?.avatarBase64;
      if (rawAvatar === null || rawAvatar === '') {
        await env.DB.prepare('DELETE FROM client_avatars WHERE dni = ?').bind(dni).run();
        return jsonResponse({ ok: true, dni, avatarBase64: null });
      }

      if (typeof rawAvatar !== 'string' || rawAvatar.length > MAX_AVATAR_BASE64_CHARS) {
        return jsonResponse(
          { error: 'La imagen supera el tamaño permitido para almacenar en D1.' },
          400,
        );
      }

      if (!VALID_AVATAR_DATA_URL_RE.test(rawAvatar)) {
        return jsonResponse(
          { error: 'Formato inválido: solo se acepta Base64 JPEG o WebP.' },
          400,
        );
      }

      const now = new Date().toISOString();
      await env.DB.prepare(
        `INSERT INTO client_avatars (dni, avatar_base64, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(dni) DO UPDATE SET
           avatar_base64 = excluded.avatar_base64,
           updated_at = excluded.updated_at`,
      )
        .bind(dni, rawAvatar, now)
        .run();

      return jsonResponse({ ok: true, dni, avatarBase64: rawAvatar, updatedAt: now });
    }

    if (request.method === 'DELETE') {
      await env.DB.prepare('DELETE FROM client_avatars WHERE dni = ?').bind(dni).run();
      return jsonResponse({ ok: true, dni, avatarBase64: null });
    }

    return jsonResponse({ error: 'Método no permitido.' }, 405);
  }

  return jsonResponse({ error: 'Ruta API no encontrada.' }, 404);
}

export default {
  async fetch(request: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApiRequest(request, env, url);
      } catch (err) {
        console.error('Worker API error:', err);
        return jsonResponse({ error: 'Error interno al consultar la base de datos D1.' }, 500);
      }
    }

    return env.ASSETS.fetch(request);
  },
};
