import {
  Env,
  PagesFunction,
  PaymentRow,
  cleanDni,
  ensureClientExists,
  ensureSchema,
  jsonResponse,
  mapPaymentRow,
  sanitizeId,
} from '../../utils/cf';

interface MonthlyLedgerRow {
  month_key: string;
  month_label: string;
  entries_json: string;
  expenses_json: string;
  excluded_dnis_json?: string;
  updated_at: string;
}

const VALID_PAYMENT_STATUSES = new Set([
  'pagado',
  'pendiente',
  'vencido',
  'al_dia',
  'por_vencer',
]);
const VALID_CLIENT_STATUSES = new Set(['al_dia', 'por_vencer', 'vencido']);

function parseLedgerRow(row: MonthlyLedgerRow) {
  let entries: Record<string, unknown> = {};
  let expenses: Array<Record<string, unknown>> = [];
  let excludedDnis: string[] = [];
  try {
    const parsed = JSON.parse(row.entries_json);
    if (parsed && typeof parsed === 'object') entries = parsed as Record<string, unknown>;
  } catch {
    entries = {};
  }
  try {
    const parsed = JSON.parse(row.expenses_json);
    if (Array.isArray(parsed)) expenses = parsed as Array<Record<string, unknown>>;
  } catch {
    expenses = [];
  }
  try {
    const parsed = JSON.parse(row.excluded_dnis_json || '[]');
    if (Array.isArray(parsed)) {
      excludedDnis = parsed.map((x) => String(x || '')).filter(Boolean);
    }
  } catch {
    excludedDnis = [];
  }
  return {
    monthKey: row.month_key,
    monthLabel: row.month_label,
    entries,
    expenses,
    excludedDnis,
    updatedAt: row.updated_at,
  };
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);

  try {
    await ensureSchema(env.DB);
    const url = new URL(request.url);
    const monthKeyParam = url.searchParams.get('monthKey');
    const dniParam = url.searchParams.get('dni');

    if (monthKeyParam) {
      const monthKey = sanitizeId(monthKeyParam);
      if (!monthKey) return jsonResponse({ error: 'Mes inválido.' }, 400);
      const row = await env.DB.prepare('SELECT * FROM monthly_ledgers WHERE month_key = ?')
        .bind(monthKey)
        .first<MonthlyLedgerRow>();
      return jsonResponse({
        ledger: row ? parseLedgerRow(row) : null,
      });
    }

    if (dniParam) {
      const dni = cleanDni(dniParam);
      if (dni.length < 6) return jsonResponse({ error: 'DNI inválido.' }, 400);
      const { results } = await env.DB.prepare(
        'SELECT * FROM payments WHERE dni = ? ORDER BY due_date DESC LIMIT 100',
      )
        .bind(dni)
        .all<PaymentRow>();
      return jsonResponse({ pagos: results.map(mapPaymentRow), payments: results.map(mapPaymentRow) });
    }

    const { results } = await env.DB.prepare(
      'SELECT * FROM payments ORDER BY due_date DESC LIMIT 500',
    ).all<PaymentRow>();
    const pagos = results.map(mapPaymentRow);
    return jsonResponse({ pagos, payments: pagos });
  } catch (err) {
    console.error('GET /api/pagos failed:', err);
    return jsonResponse({ error: 'Error al consultar pagos en Cloudflare D1.' }, 500);
  }
};

async function handleUpsertPagos(request: Request, env: Env, isCreate: boolean): Promise<Response> {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);

  await ensureSchema(env.DB);
  const body = (await request.json()) as Record<string, unknown>;
  const now = new Date().toISOString();

  // Case 1: Monthly cashflow ledger save (monthKey + entries/expenses)
  if (typeof body.monthKey === 'string' && body.monthKey.trim()) {
    const monthKey = sanitizeId(body.monthKey);
    if (!monthKey) return jsonResponse({ error: 'monthKey inválido.' }, 400);
    const monthLabel = String(body.monthLabel || monthKey).trim().slice(0, 40);
    const entries = body.entries && typeof body.entries === 'object' ? body.entries : {};
    const expenses = Array.isArray(body.expenses) ? body.expenses : [];
    const excludedDnis = Array.isArray(body.excludedDnis)
      ? body.excludedDnis.map((x) => String(x || '')).filter(Boolean)
      : [];

    await env.DB.prepare(
      `INSERT INTO monthly_ledgers (month_key, month_label, entries_json, expenses_json, excluded_dnis_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(month_key) DO UPDATE SET
         month_label = excluded.month_label,
         entries_json = excluded.entries_json,
         expenses_json = excluded.expenses_json,
         excluded_dnis_json = excluded.excluded_dnis_json,
         updated_at = excluded.updated_at`,
    )
      .bind(
        monthKey,
        monthLabel,
        JSON.stringify(entries),
        JSON.stringify(expenses),
        JSON.stringify(excludedDnis),
        now,
      )
      .run();

    return jsonResponse({ ok: true, monthKey, updatedAt: now }, isCreate ? 201 : 200);
  }

  // Case 2: Individual payment record (+ optional client.payment_status sync)
  const dni = cleanDni(String(body.dni || ''));
  if (dni.length < 6) return jsonResponse({ error: 'DNI inválido.' }, 400);

  await ensureClientExists(env.DB, dni);

  const id = sanitizeId(String(body.id || `pay_${dni}_${Date.now()}`));
  const status = VALID_PAYMENT_STATUSES.has(String(body.status))
    ? String(body.status)
    : 'pendiente';

  const statements = [
    env.DB.prepare(
      `INSERT INTO payments (
        id, dni, period, amount, currency, due_date, paid_date, status, method, receipt_note, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        period = excluded.period,
        amount = excluded.amount,
        currency = excluded.currency,
        due_date = excluded.due_date,
        paid_date = excluded.paid_date,
        status = excluded.status,
        method = excluded.method,
        receipt_note = excluded.receipt_note,
        updated_at = excluded.updated_at`,
    ).bind(
      id,
      dni,
      String(body.period || '').trim().slice(0, 40),
      Math.max(0, Number(body.amount) || 0),
      body.currency === 'USD' ? 'USD' : 'ARS',
      String(body.dueDate || '').slice(0, 20),
      String(body.paidDate || '').slice(0, 20),
      status,
      String(body.method || '').slice(0, 40),
      String(body.receiptNote || '').slice(0, 200),
      now,
    ),
  ];

  const clientPaymentStatus = String(body.clientPaymentStatus || '');
  const hasActiveFlag = typeof body.clientActive === 'boolean';
  if (VALID_CLIENT_STATUSES.has(clientPaymentStatus) && hasActiveFlag) {
    statements.push(
      env.DB.prepare(
        'UPDATE clients SET payment_status = ?, active = ?, updated_at = ? WHERE dni = ?',
      ).bind(clientPaymentStatus, body.clientActive ? 1 : 0, now, dni),
    );
  } else if (VALID_CLIENT_STATUSES.has(clientPaymentStatus)) {
    statements.push(
      env.DB.prepare('UPDATE clients SET payment_status = ?, updated_at = ? WHERE dni = ?').bind(
        clientPaymentStatus,
        now,
        dni,
      ),
    );
  } else if (hasActiveFlag) {
    statements.push(
      env.DB.prepare('UPDATE clients SET active = ?, updated_at = ? WHERE dni = ?').bind(
        body.clientActive ? 1 : 0,
        now,
        dni,
      ),
    );
  }

  await env.DB.batch(statements);

  const saved = await env.DB.prepare('SELECT * FROM payments WHERE id = ?')
    .bind(id)
    .first<PaymentRow>();

  return jsonResponse(
    { ok: true, id, dni, pago: saved ? mapPaymentRow(saved) : null },
    isCreate ? 201 : 200,
  );
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  try {
    return await handleUpsertPagos(request, env, true);
  } catch (err) {
    console.error('POST /api/pagos failed:', err);
    return jsonResponse({ error: 'Error al registrar pago en Cloudflare D1.' }, 500);
  }
};

export const onRequestPut: PagesFunction<Env> = async ({ request, env }) => {
  try {
    return await handleUpsertPagos(request, env, false);
  } catch (err) {
    console.error('PUT /api/pagos failed:', err);
    return jsonResponse({ error: 'Error al actualizar pago en Cloudflare D1.' }, 500);
  }
};

export const onRequestDelete: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);

  try {
    await ensureSchema(env.DB);
    const url = new URL(request.url);
    const monthKeyParam = url.searchParams.get('monthKey');
    const expenseIdParam = url.searchParams.get('expenseId');

    if (monthKeyParam && expenseIdParam) {
      const monthKey = sanitizeId(monthKeyParam);
      const row = await env.DB.prepare('SELECT * FROM monthly_ledgers WHERE month_key = ?')
        .bind(monthKey)
        .first<MonthlyLedgerRow>();
      if (!row) {
        return jsonResponse({ ok: true, monthKey, ledger: null });
      }
      const parsed = parseLedgerRow(row);
      const nextExpenses = parsed.expenses.filter((x) => String(x.id) !== expenseIdParam);
      const now = new Date().toISOString();
      await env.DB.prepare(
        'UPDATE monthly_ledgers SET expenses_json = ?, updated_at = ? WHERE month_key = ?',
      )
        .bind(JSON.stringify(nextExpenses), now, monthKey)
        .run();
      return jsonResponse({
        ok: true,
        monthKey,
        ledger: { ...parsed, expenses: nextExpenses, updatedAt: now },
      });
    }

    const paymentId = sanitizeId(url.searchParams.get('id') || '');
    const dniParam = url.searchParams.get('dni');
    if (!paymentId) {
      return jsonResponse({ error: 'ID de pago requerido para eliminar.' }, 400);
    }

    if (dniParam) {
      const dni = cleanDni(dniParam);
      await env.DB.prepare('DELETE FROM payments WHERE id = ? AND dni = ?')
        .bind(paymentId, dni)
        .run();
    } else {
      await env.DB.prepare('DELETE FROM payments WHERE id = ?').bind(paymentId).run();
    }

    return jsonResponse({ ok: true, id: paymentId });
  } catch (err) {
    console.error('DELETE /api/pagos failed:', err);
    return jsonResponse({ error: 'Error al eliminar pago en Cloudflare D1.' }, 500);
  }
};
