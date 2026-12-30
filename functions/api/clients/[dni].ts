import {
  AttendanceRow,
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
  mapAttendanceRow,
  mapClientPlanRow,
  mapClientRow,
  mapPaymentRow,
  mapRoutineRow,
  mapWeightLogRow,
  applyServerBillingRules,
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

    const nowRef = new Date();
    const currentMonthKey = `${nowRef.getFullYear()}-${String(nowRef.getMonth() + 1).padStart(2, '0')}`;

    const [paymentsRes, routinesRes, logsRes, plansRes, attendanceRes, ledgerRow] = await Promise.all([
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
      env.DB.prepare(
        'SELECT * FROM attendance_logs WHERE dni = ? ORDER BY trained_date DESC LIMIT 500',
      )
        .bind(dni)
        .all<AttendanceRow>(),
      env.DB.prepare('SELECT entries_json FROM monthly_ledgers WHERE month_key = ?')
        .bind(currentMonthKey)
        .first<{ entries_json: string }>(),
    ]);

    let attendanceRows = attendanceRes.results;

    if (!clientRow.attendance_seeded && attendanceRows.length === 0) {
      const now = new Date().toISOString();
      const backfillEntries: Array<{
        date: string;
        dayCode: string;
        dayTitle: string;
      }> = [];

      if (dni === '40123456') {
        backfillEntries.push(
          { date: '2026-12-25', dayCode: 'C', dayTitle: 'DÍA "C"' },
          { date: '2026-12-23', dayCode: 'B', dayTitle: 'DÍA "B"' },
          { date: '2026-12-21', dayCode: 'A', dayTitle: 'DÍA "A"' },
          { date: '2026-12-18', dayCode: 'C', dayTitle: 'DÍA "C"' },
          { date: '2026-12-16', dayCode: 'B', dayTitle: 'DÍA "B"' },
          { date: '2026-12-14', dayCode: 'A', dayTitle: 'DÍA "A"' },
          { date: '2026-12-11', dayCode: 'C', dayTitle: 'DÍA "C"' },
          { date: '2026-12-09', dayCode: 'B', dayTitle: 'DÍA "B"' },
          { date: '2026-12-07', dayCode: 'A', dayTitle: 'DÍA "A"' },
          { date: '2026-12-04', dayCode: 'C', dayTitle: 'DÍA "C"' },
          { date: '2026-12-02', dayCode: 'B', dayTitle: 'DÍA "B"' },
          { date: '2026-11-30', dayCode: 'A', dayTitle: 'DÍA "A"' },
        );
      } else {
        const seenDates = new Set<string>();
        for (const w of logsRes.results) {
          const isDone = Boolean(w.completed) || Boolean(w.kg1 || w.kg2 || w.kg3 || w.kg4);
          const d = String(w.recorded_at || '').slice(0, 10);
          if (isDone && /^\d{4}-\d{2}-\d{2}$/.test(d) && !seenDates.has(d)) {
            seenDates.add(d);
            backfillEntries.push({
              date: d,
              dayCode: w.day_code || '',
              dayTitle: w.day_code ? `DÍA "${w.day_code}"` : '',
            });
          }
        }
      }

      if (backfillEntries.length > 0) {
        const stmts = backfillEntries.map((item) =>
          env.DB.prepare(
            `INSERT OR IGNORE INTO attendance_logs (
              id, dni, trained_date, day_code, day_title, note, source, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, '', 'routine', ?, ?)`,
          ).bind(
            `${dni}_${item.date}`,
            dni,
            item.date,
            item.dayCode,
            item.dayTitle,
            `${item.date}T19:00:00.000Z`,
            now,
          ),
        );
        stmts.push(
          env.DB.prepare('UPDATE clients SET attendance_seeded = 1 WHERE dni = ?').bind(dni),
        );
        await env.DB.batch(stmts);
        const refreshed = await env.DB.prepare(
          'SELECT * FROM attendance_logs WHERE dni = ? ORDER BY trained_date DESC LIMIT 500',
        )
          .bind(dni)
          .all<AttendanceRow>();
        attendanceRows = refreshed.results;
      } else {
        await env.DB.prepare('UPDATE clients SET attendance_seeded = 1 WHERE dni = ?')
          .bind(dni)
          .run();
      }
    }

    const plans = plansRes.results.map(mapClientPlanRow);
    const activePlan = plans.find((p) => p.status === 'en_progreso') || plans[0];
    const routines =
      routinesRes.results.length > 0
        ? routinesRes.results.map(mapRoutineRow)
        : Array.isArray(activePlan?.days)
        ? activePlan.days
        : [];

    let ledgerEntries: Record<string, Record<string, unknown>> = {};
    if (ledgerRow?.entries_json) {
      try {
        const parsed = JSON.parse(ledgerRow.entries_json);
        if (parsed && typeof parsed === 'object') {
          ledgerEntries = parsed as Record<string, Record<string, unknown>>;
        }
      } catch {
        ledgerEntries = {};
      }
    }
    const mappedPayments = paymentsRes.results.map(mapPaymentRow);
    const effectiveClient = applyServerBillingRules(
      mapClientRow(clientRow),
      ledgerEntries,
      mappedPayments,
      nowRef,
    );

    return jsonResponse({
      client: effectiveClient,
      payments: mappedPayments,
      routines,
      weightLogs: logsRes.results.map(mapWeightLogRow),
      attendanceLogs: attendanceRows.map(mapAttendanceRow),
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
