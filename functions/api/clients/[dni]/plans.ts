import {
  ClientPlanRow,
  Env,
  PagesFunction,
  cleanDni,
  ensureClientExists,
  ensureSchema,
  jsonResponse,
  mapClientPlanRow,
  replaceClientRoutines,
  sanitizeId,
} from '../../../utils/cf';

async function loadPlans(env: Env, dni: string) {
  const { results } = await env.DB.prepare(
    `SELECT * FROM client_plans
     WHERE dni = ?
     ORDER BY CASE WHEN status = 'en_progreso' THEN 0 ELSE 1 END ASC, assigned_date DESC, updated_at DESC
     LIMIT 60`,
  )
    .bind(dni)
    .all<ClientPlanRow>();
  return results.map(mapClientPlanRow);
}

export const onRequestGet: PagesFunction<Env, 'dni'> = async ({ params, env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);
  const dni = cleanDni(decodeURIComponent(String(params.dni || '')));
  if (dni.length < 6) return jsonResponse({ error: 'DNI inválido.' }, 400);

  try {
    await ensureSchema(env.DB);
    const plans = await loadPlans(env, dni);
    return jsonResponse({ plans });
  } catch (err) {
    console.error('Get client plans failed:', err);
    return jsonResponse({ error: 'Error al consultar planificaciones en D1.' }, 500);
  }
};

export const onRequestPut: PagesFunction<Env, 'dni'> = async ({ request, params, env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);
  const dni = cleanDni(decodeURIComponent(String(params.dni || '')));
  if (dni.length < 6) return jsonResponse({ error: 'DNI inválido.' }, 400);

  try {
    await ensureSchema(env.DB);
    const body = (await request.json()) as {
      plan?: Record<string, unknown>;
      makeActive?: boolean;
      activatePlanId?: string;
      resetWeights?: boolean;
      client?: Record<string, unknown>;
    };

    await ensureClientExists(env.DB, dni, body.client);
    const now = new Date().toISOString();

    if (body.activatePlanId) {
      const targetId = sanitizeId(body.activatePlanId);
      const targetRow = await env.DB.prepare('SELECT * FROM client_plans WHERE dni = ? AND id = ?')
        .bind(dni, targetId)
        .first<ClientPlanRow>();
      if (!targetRow) {
        return jsonResponse({ error: 'Planificación no encontrada.' }, 404);
      }

      await env.DB.batch([
        env.DB.prepare("UPDATE client_plans SET status = 'archivada', updated_at = ? WHERE dni = ?").bind(
          now,
          dni,
        ),
        env.DB.prepare("UPDATE client_plans SET status = 'en_progreso', updated_at = ? WHERE dni = ? AND id = ?").bind(
          now,
          dni,
          targetId,
        ),
        env.DB.prepare('UPDATE clients SET plan_name = ?, updated_at = ? WHERE dni = ?').bind(
          targetRow.name.slice(0, 80),
          now,
          dni,
        ),
      ]);

      const mapped = mapClientPlanRow(targetRow);
      await replaceClientRoutines(
        env.DB,
        dni,
        Array.isArray(mapped.days) ? (mapped.days as Array<Record<string, unknown>>) : [],
      );
      if (body.resetWeights) {
        await env.DB.prepare('DELETE FROM weight_logs WHERE dni = ?').bind(dni).run();
      }
      const plans = await loadPlans(env, dni);
      return jsonResponse({ ok: true, plans });
    }

    const plan = body.plan;
    if (!plan || typeof plan !== 'object') {
      return jsonResponse({ error: 'Datos de planificación faltantes.' }, 400);
    }

    const id = sanitizeId(String(plan.id || `plan_${dni}_${Date.now()}`));
    const makeActive = Boolean(body.makeActive ?? plan.status === 'en_progreso');
    const name = String(plan.name || `Planificación ${dni}`).trim().slice(0, 120);
    const assignedDate = String(plan.assignedDate || now.split('T')[0]).slice(0, 20);
    const isCopy = plan.isCopy || /\(Copia(?:\s+\d+)?\)/i.test(name) ? 1 : 0;
    const days = Array.isArray(plan.days) ? (plan.days as Array<Record<string, unknown>>) : [];
    const cover = plan.cover && typeof plan.cover === 'object' ? plan.cover : { dni };

    const statements = [];
    if (makeActive) {
      statements.push(
        env.DB.prepare("UPDATE client_plans SET status = 'archivada', updated_at = ? WHERE dni = ?").bind(
          now,
          dni,
        ),
      );
    }

    statements.push(
      env.DB.prepare(
        `INSERT INTO client_plans (
          id, dni, name, assigned_date, status, is_copy, days_json, cover_json, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          dni = excluded.dni,
          name = excluded.name,
          assigned_date = excluded.assigned_date,
          status = excluded.status,
          is_copy = excluded.is_copy,
          days_json = excluded.days_json,
          cover_json = excluded.cover_json,
          updated_at = excluded.updated_at`,
      ).bind(
        id,
        dni,
        name,
        assignedDate,
        makeActive ? 'en_progreso' : 'archivada',
        isCopy,
        JSON.stringify(days),
        JSON.stringify(cover),
        now,
      ),
    );

    if (makeActive) {
      statements.push(
        env.DB.prepare('UPDATE clients SET plan_name = ?, updated_at = ? WHERE dni = ?').bind(
          name.slice(0, 80),
          now,
          dni,
        ),
      );
    }

    await env.DB.batch(statements);

    if (makeActive) {
      await replaceClientRoutines(env.DB, dni, days);
      if (body.resetWeights) {
        await env.DB.prepare('DELETE FROM weight_logs WHERE dni = ?').bind(dni).run();
      }
    }

    const plans = await loadPlans(env, dni);
    return jsonResponse({ ok: true, id, plans });
  } catch (err) {
    console.error('Save client plan failed:', err);
    return jsonResponse({ error: 'Error al guardar planificación en D1.' }, 500);
  }
};

export const onRequestPost: PagesFunction<Env, 'dni'> = onRequestPut;

export const onRequestDelete: PagesFunction<Env, 'dni'> = async ({ request, params, env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);
  const dni = cleanDni(decodeURIComponent(String(params.dni || '')));
  const url = new URL(request.url);
  const planId = sanitizeId(url.searchParams.get('id') || '');
  if (dni.length < 6 || !planId) {
    return jsonResponse({ error: 'DNI o ID de planificación inválido.' }, 400);
  }

  try {
    await ensureSchema(env.DB);
    await env.DB.prepare("DELETE FROM client_plans WHERE dni = ? AND id = ? AND status != 'en_progreso'")
      .bind(dni, planId)
      .run();
    const plans = await loadPlans(env, dni);
    return jsonResponse({ ok: true, plans });
  } catch (err) {
    console.error('Delete client plan failed:', err);
    return jsonResponse({ error: 'Error al eliminar planificación en D1.' }, 500);
  }
};
