import {
  Env,
  PagesFunction,
  cleanDni,
  ensureClientExists,
  ensureSchema,
  jsonResponse,
  makeScopedRoutineId,
  replaceClientRoutines,
} from '../../../utils/cf';

export const onRequestPut: PagesFunction<Env, 'dni'> = async ({ request, params, env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);
  const dni = cleanDni(decodeURIComponent(String(params.dni || '')));
  if (dni.length < 6) return jsonResponse({ error: 'DNI inválido.' }, 400);

  try {
    await ensureSchema(env.DB);
    const body = (await request.json()) as {
      days?: Array<Record<string, unknown>>;
      resetWeights?: boolean;
      client?: Record<string, unknown>;
    } & Record<string, unknown>;

    await ensureClientExists(env.DB, dni, body.client);

    if (Array.isArray(body.days)) {
      const ids = await replaceClientRoutines(env.DB, dni, body.days);
      if (body.resetWeights) {
        await env.DB.prepare('DELETE FROM weight_logs WHERE dni = ?').bind(dni).run();
      }
      return jsonResponse({ ok: true, ids, dni });
    }

    const dayCode = String(body.dayCode || 'A').slice(0, 10);
    const id = makeScopedRoutineId(dni, dayCode, 0);
    const now = new Date().toISOString();
    const blocks = Array.isArray(body.blocks) ? body.blocks.slice(0, 12) : [];

    await env.DB.prepare(
      `INSERT INTO routines (
        id, dni, day_code, title, focus, sort_order, plan_label, blocks_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        dni = excluded.dni,
        day_code = excluded.day_code,
        title = excluded.title,
        focus = excluded.focus,
        sort_order = excluded.sort_order,
        plan_label = excluded.plan_label,
        blocks_json = excluded.blocks_json,
        updated_at = excluded.updated_at`,
    )
      .bind(
        id,
        dni,
        dayCode,
        String(body.title || `DÍA "${dayCode}"`).slice(0, 80),
        String(body.focus || '').slice(0, 120),
        Number(body.order) || 1,
        String(body.planLabel || '').slice(0, 80),
        JSON.stringify(blocks),
        now,
      )
      .run();

    return jsonResponse({ ok: true, id, dni });
  } catch (err) {
    console.error('Upsert routine failed:', err);
    return jsonResponse({ error: 'Error al guardar rutina en D1.' }, 500);
  }
};

export const onRequestPost: PagesFunction<Env, 'dni'> = onRequestPut;
