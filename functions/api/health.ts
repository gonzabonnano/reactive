import { Env, PagesFunction, ensureSchema, jsonResponse } from '../utils/cf';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  if (!env.DB) {
    return jsonResponse({ ok: false, error: 'Binding DB no configurado.' }, 500);
  }
  try {
    await ensureSchema(env.DB);
    await env.DB.prepare('SELECT 1 AS ok').first();
    return jsonResponse({
      ok: true,
      database: 'D1',
      r2: Boolean(env.BUCKET),
    });
  } catch (err) {
    console.error('Health check failed:', err);
    return jsonResponse({ ok: false, error: 'Error al conectar con D1.' }, 500);
  }
};
