import {
  Env,
  PagesFunction,
  cleanDni,
  ensureSchema,
  jsonResponse,
  sanitizeId,
} from '../../../utils/cf';

async function upsertRoutineDay(env: Env, dni: string, body: Record<string, unknown>) {
  const id = sanitizeId(String(body.id || `day_${dni}_${body.dayCode || 'A'}`));
  if (!id) return null;
  const now = new Date().toISOString();
  const blocks = Array.isArray(body.blocks) ? body.blocks.slice(0, 10) : [];

  await env.DB.prepare(
    `INSERT INTO routines (
      id, dni, day_code, title, focus, sort_order, plan_label, blocks_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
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
      String(body.dayCode || 'A').slice(0, 10),
      String(body.title || 'Día A').slice(0, 80),
      String(body.focus || '').slice(0, 120),
      Number(body.order) || 1,
      String(body.planLabel || '').slice(0, 80),
      JSON.stringify(blocks),
      now,
    )
    .run();

  return id;
}

export const onRequestPut: PagesFunction<Env, 'dni'> = async ({ request, params, env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);
  const dni = cleanDni(decodeURIComponent(String(params.dni || '')));
  if (dni.length < 6) return jsonResponse({ error: 'DNI inválido.' }, 400);

  try {
    await ensureSchema(env.DB);
    const body = (await request.json()) as Record<string, unknown>;
    const id = await upsertRoutineDay(env, dni, body);
    if (!id) return jsonResponse({ error: 'Rutina inválida.' }, 400);
    return jsonResponse({ ok: true, id, dni });
  } catch (err) {
    console.error('Upsert routine failed:', err);
    return jsonResponse({ error: 'Error al guardar rutina en D1.' }, 500);
  }
};

export const onRequestPost: PagesFunction<Env, 'dni'> = onRequestPut;
