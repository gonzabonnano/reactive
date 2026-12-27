import {
  ClientPlanRow,
  ClientRow,
  Env,
  PagesFunction,
  PaymentRow,
  RoutineRow,
  WeightLogRow,
  cleanDni,
  ensureSchema,
  jsonResponse,
  mapClientPlanRow,
  mapClientRow,
  mapPaymentRow,
  mapRoutineRow,
  mapWeightLogRow,
} from '../../utils/cf';

const VALID_STATUSES = new Set(['al_dia', 'por_vencer', 'vencido', 'pendiente']);

export const onRequestGet: PagesFunction<Env, 'dni'> = async ({ params, env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);
  const dni = cleanDni(decodeURIComponent(String(params.dni || '')));
  if (dni.length < 6) {
    return jsonResponse({ error: 'DNI inválido.' }, 400);
  }

  try {
    await ensureSchema(env.DB);
    const clientRow = await env.DB.prepare('SELECT * FROM clients WHERE dni = ?')
      .bind(dni)
      .first<ClientRow>();

    if (!clientRow) {
      return jsonResponse({ error: 'Alumno no encontrado.' }, 404);
    }

    const [paymentsRes, routinesRes, logsRes, plansRes] = await Promise.all([
      env.DB.prepare('SELECT * FROM payments WHERE dni = ? ORDER BY due_date DESC LIMIT 40')
        .bind(dni)
        .all<PaymentRow>(),
      env.DB.prepare('SELECT * FROM routines WHERE dni = ? ORDER BY sort_order ASC LIMIT 14')
        .bind(dni)
        .all<RoutineRow>(),
      env.DB.prepare('SELECT * FROM weight_logs WHERE dni = ? LIMIT 250')
        .bind(dni)
        .all<WeightLogRow>(),
      env.DB.prepare(
        `SELECT * FROM client_plans
         WHERE dni = ?
         ORDER BY CASE WHEN status = 'en_progreso' THEN 0 ELSE 1 END ASC, assigned_date DESC, updated_at DESC
         LIMIT 60`,
      )
        .bind(dni)
        .all<ClientPlanRow>(),
    ]);

    const plans = plansRes.results.map(mapClientPlanRow);
    const activePlan = plans.find((p) => p.status === 'en_progreso') || plans[0];
    const routines =
      routinesRes.results.length > 0
        ? routinesRes.results.map(mapRoutineRow)
        : Array.isArray(activePlan?.days)
        ? activePlan.days
        : [];

    return jsonResponse({
      client: mapClientRow(clientRow),
      payments: paymentsRes.results.map(mapPaymentRow),
      routines,
      weightLogs: logsRes.results.map(mapWeightLogRow),
      plans,
      cover: activePlan?.cover || null,
    });
  } catch (err) {
    console.error('Get client bundle failed:', err);
    return jsonResponse({ error: 'Error al consultar alumno en D1.' }, 500);
  }
};

export const onRequestPut: PagesFunction<Env, 'dni'> = async ({ request, params, env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);
  const dni = cleanDni(decodeURIComponent(String(params.dni || '')));
  if (dni.length < 6) {
    return jsonResponse({ error: 'DNI inválido.' }, 400);
  }

  try {
    await ensureSchema(env.DB);
    const body = (await request.json()) as {
      client?: Record<string, unknown>;
      contact?: Record<string, unknown>;
    } & Record<string, unknown>;

    const clientData = (body.client ?? body) as Record<string, unknown>;
    const fullName = String(clientData.fullName || '').trim().slice(0, 120);
    if (!fullName) {
      return jsonResponse({ error: 'El nombre del alumno es obligatorio.' }, 400);
    }

    const now = new Date().toISOString();
    const paymentStatus = VALID_STATUSES.has(String(clientData.paymentStatus))
      ? String(clientData.paymentStatus)
      : 'al_dia';

    await env.DB.prepare(
      `INSERT INTO clients (
        dni, full_name, plan_name, plan_number, cycle_label, objective, coach_name,
        active, monthly_fee, currency, due_day, next_due_date, payment_status, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(dni) DO UPDATE SET
        full_name = excluded.full_name,
        plan_name = excluded.plan_name,
        plan_number = excluded.plan_number,
        cycle_label = excluded.cycle_label,
        objective = excluded.objective,
        coach_name = excluded.coach_name,
        active = excluded.active,
        monthly_fee = excluded.monthly_fee,
        currency = excluded.currency,
        due_day = excluded.due_day,
        next_due_date = excluded.next_due_date,
        payment_status = excluded.payment_status,
        updated_at = excluded.updated_at`,
    )
      .bind(
        dni,
        fullName,
        String(clientData.planName || 'Planificación 1 · Fuerza Base').trim().slice(0, 80),
        Number.isFinite(Number(clientData.planNumber)) ? Number(clientData.planNumber) : 1,
        String(clientData.cycleLabel || '').trim().slice(0, 60),
        String(clientData.objective || '').trim().slice(0, 200),
        String(clientData.coachName || 'Gonza Bonnano').trim().slice(0, 80),
        clientData.active === false ? 0 : 1,
        Math.max(0, Number(clientData.monthlyFee) || 0),
        clientData.currency === 'USD' ? 'USD' : 'ARS',
        Math.min(31, Math.max(1, Math.round(Number(clientData.dueDay) || 10))),
        String(clientData.nextDueDate || '2026-12-10').slice(0, 20),
        paymentStatus,
        now,
      )
      .run();

    if (body.contact && typeof body.contact === 'object') {
      const c = body.contact;
      await env.DB.prepare(
        `INSERT INTO client_contacts (dni, email, phone, emergency_contact, notes, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(dni) DO UPDATE SET
           email = excluded.email,
           phone = excluded.phone,
           emergency_contact = excluded.emergency_contact,
           notes = excluded.notes,
           updated_at = excluded.updated_at`,
      )
        .bind(
          dni,
          String(c.email || '').trim().slice(0, 160),
          String(c.phone || '').trim().slice(0, 40),
          String(c.emergencyContact || '').trim().slice(0, 120),
          String(c.notes || '').trim().slice(0, 500),
          now,
        )
        .run();
    }

    const updated = await env.DB.prepare('SELECT * FROM clients WHERE dni = ?')
      .bind(dni)
      .first<ClientRow>();

    return jsonResponse({ ok: true, client: updated ? mapClientRow(updated) : null });
  } catch (err) {
    console.error('Upsert client failed:', err);
    return jsonResponse({ error: 'Error al actualizar alumno en D1.' }, 500);
  }
};

export const onRequestDelete: PagesFunction<Env, 'dni'> = async ({ params, env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);
  const dni = cleanDni(decodeURIComponent(String(params.dni || '')));
  if (dni.length < 6) {
    return jsonResponse({ error: 'DNI inválido.' }, 400);
  }

  try {
    await ensureSchema(env.DB);
    await env.DB.prepare('DELETE FROM clients WHERE dni = ?').bind(dni).run();
    return jsonResponse({ ok: true, dni });
  } catch (err) {
    console.error('Delete client failed:', err);
    return jsonResponse({ error: 'Error al eliminar alumno en D1.' }, 500);
  }
};
