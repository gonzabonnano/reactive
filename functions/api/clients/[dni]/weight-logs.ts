import {
  Env,
  PagesFunction,
  cleanDni,
  ensureSchema,
  jsonResponse,
  sanitizeId,
} from '../../../utils/cf';

export const onRequestPut: PagesFunction<Env, 'dni'> = async ({ request, params, env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);
  const dni = cleanDni(decodeURIComponent(String(params.dni || '')));
  if (dni.length < 6) return jsonResponse({ error: 'DNI inválido.' }, 400);

  try {
    await ensureSchema(env.DB);
    const body = (await request.json()) as Record<string, unknown>;
    const id = sanitizeId(String(body.id || ''));
    if (!id) return jsonResponse({ error: 'ID de registro inválido.' }, 400);

    const now = new Date().toISOString();
    const scopedId = id.startsWith(`${dni}_`) ? id : `${dni}_${id}`.slice(0, 128);
    await env.DB.prepare(
      `INSERT INTO weight_logs (
        id, dni, exercise_key, exercise_name, day_code, week_label,
        kg1, kg2, kg3, kg4, completed, rpe, notes, recorded_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        dni = excluded.dni,
        exercise_key = excluded.exercise_key,
        exercise_name = excluded.exercise_name,
        day_code = excluded.day_code,
        week_label = excluded.week_label,
        kg1 = excluded.kg1,
        kg2 = excluded.kg2,
        kg3 = excluded.kg3,
        kg4 = excluded.kg4,
        completed = excluded.completed,
        rpe = excluded.rpe,
        notes = excluded.notes,
        recorded_at = excluded.recorded_at,
        updated_at = excluded.updated_at`,
    )
      .bind(
        scopedId,
        dni,
        String(body.exerciseKey || '').slice(0, 80),
        String(body.exerciseName || '').slice(0, 160),
        String(body.dayCode || '').slice(0, 10),
        String(body.weekLabel || '').slice(0, 30),
        String(body.kg1 || '').slice(0, 12),
        String(body.kg2 || '').slice(0, 12),
        String(body.kg3 || '').slice(0, 12),
        String(body.kg4 || '').slice(0, 12),
        body.completed ? 1 : 0,
        String(body.rpe || '').slice(0, 8),
        String(body.notes || '').slice(0, 240),
        String(body.recordedAt || now.split('T')[0]).slice(0, 30),
        now,
      )
      .run();

    return jsonResponse({ ok: true, id: scopedId, dni });
  } catch (err) {
    console.error('Upsert weight log failed:', err);
    return jsonResponse({ error: 'Error al guardar registro de kilos en D1.' }, 500);
  }
};

export const onRequestPost: PagesFunction<Env, 'dni'> = onRequestPut;

export const onRequestDelete: PagesFunction<Env, 'dni'> = async ({ params, env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);
  const dni = cleanDni(decodeURIComponent(String(params.dni || '')));
  if (dni.length < 6) return jsonResponse({ error: 'DNI inválido.' }, 400);

  try {
    await ensureSchema(env.DB);
    await env.DB.prepare('DELETE FROM weight_logs WHERE dni = ?').bind(dni).run();
    return jsonResponse({ ok: true, dni });
  } catch (err) {
    console.error('Clear weight logs failed:', err);
    return jsonResponse({ error: 'Error al limpiar registros de pesos en D1.' }, 500);
  }
};
