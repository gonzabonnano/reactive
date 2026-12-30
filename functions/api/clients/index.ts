import {
  ClientRow,
  Env,
  PagesFunction,
  PaymentRow,
  applyServerBillingRules,
  cleanDni,
  ensureSchema,
  jsonResponse,
  mapClientRow,
  mapPaymentRow,
} from '../../utils/cf';

const VALID_STATUSES = new Set(['al_dia', 'por_vencer', 'vencido', 'pendiente']);

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);
  try {
    await ensureSchema(env.DB);
    const nowRef = new Date();
    const currentMonthKey = `${nowRef.getFullYear()}-${String(nowRef.getMonth() + 1).padStart(2, '0')}`;

    const [clientsRes, ledgerRow, paymentsRes] = await Promise.all([
      env.DB.prepare('SELECT * FROM clients ORDER BY full_name ASC LIMIT 500').all<ClientRow>(),
      env.DB.prepare('SELECT entries_json FROM monthly_ledgers WHERE month_key = ?')
        .bind(currentMonthKey)
        .first<{ entries_json: string }>(),
      env.DB.prepare('SELECT * FROM payments WHERE period = ? OR due_date LIKE ?')
        .bind(currentMonthKey, `${currentMonthKey}-%`)
        .all<PaymentRow>(),
    ]);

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

    const paymentsByDni = new Map<string, ReturnType<typeof mapPaymentRow>[]>();
    for (const row of paymentsRes.results) {
      const mapped = mapPaymentRow(row);
      const list = paymentsByDni.get(mapped.dni) || [];
      list.push(mapped);
      paymentsByDni.set(mapped.dni, list);
    }

    const resolvedClients = clientsRes.results.map((row) => {
      const mapped = mapClientRow(row);
      return applyServerBillingRules(
        mapped,
        ledgerEntries,
        paymentsByDni.get(mapped.dni) || [],
        nowRef,
      );
    });

    return jsonResponse({ clients: resolvedClients });
  } catch (err) {
    console.error('List clients failed:', err);
    return jsonResponse({ error: 'Error al listar alumnos en D1.' }, 500);
  }
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);
  try {
    await ensureSchema(env.DB);
    const body = (await request.json()) as Record<string, unknown>;
    const dni = cleanDni(String(body.dni || ''));
    const fullName = String(body.fullName || '').trim().slice(0, 120);
    if (dni.length < 6 || !fullName) {
      return jsonResponse({ error: 'DNI o nombre inválido.' }, 400);
    }

    const now = new Date().toISOString();
    const paymentStatus = VALID_STATUSES.has(String(body.paymentStatus))
      ? String(body.paymentStatus)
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
        String(body.planName || 'Planificación 1 · Fuerza Base').trim().slice(0, 80),
        Number.isFinite(Number(body.planNumber)) ? Number(body.planNumber) : 1,
        String(body.cycleLabel || '').trim().slice(0, 60),
        String(body.objective || '').trim().slice(0, 200),
        String(body.coachName || 'Gonza Bonnano').trim().slice(0, 80),
        body.active === false ? 0 : 1,
        Math.max(0, Number(body.monthlyFee) || 0),
        body.currency === 'USD' ? 'USD' : 'ARS',
        Math.min(31, Math.max(1, Math.round(Number(body.dueDay) || 10))),
        String(body.nextDueDate || '2026-12-10').slice(0, 20),
        paymentStatus,
        now,
      )
      .run();

    const saved = await env.DB.prepare('SELECT * FROM clients WHERE dni = ?')
      .bind(dni)
      .first<ClientRow>();

    return jsonResponse({ ok: true, client: saved ? mapClientRow(saved) : null }, 201);
  } catch (err) {
    console.error('Create client failed:', err);
    return jsonResponse({ error: 'Error al guardar alumno en D1.' }, 500);
  }
};
