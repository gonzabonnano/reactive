import {
  Env,
  PagesFunction,
  PaymentRow,
  cleanDni,
  ensureSchema,
  jsonResponse,
  mapPaymentRow,
  sanitizeId,
} from '../../utils/cf';

const VALID_STATUSES = new Set(['pagado', 'pendiente', 'vencido', 'al_dia', 'por_vencer']);

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);
  try {
    await ensureSchema(env.DB);
    const url = new URL(request.url);
    const dniParam = url.searchParams.get('dni');
    if (dniParam) {
      const dni = cleanDni(dniParam);
      if (dni.length < 6) return jsonResponse({ error: 'DNI inválido.' }, 400);
      const { results } = await env.DB.prepare(
        'SELECT * FROM payments WHERE dni = ? ORDER BY due_date DESC LIMIT 100',
      )
        .bind(dni)
        .all<PaymentRow>();
      return jsonResponse({ payments: results.map(mapPaymentRow) });
    }

    const { results } = await env.DB.prepare(
      'SELECT * FROM payments ORDER BY due_date DESC LIMIT 200',
    ).all<PaymentRow>();
    return jsonResponse({ payments: results.map(mapPaymentRow) });
  } catch (err) {
    console.error('List payments failed:', err);
    return jsonResponse({ error: 'Error al listar pagos en D1.' }, 500);
  }
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);
  try {
    await ensureSchema(env.DB);
    const body = (await request.json()) as Record<string, unknown>;
    const dni = cleanDni(String(body.dni || ''));
    if (dni.length < 6) return jsonResponse({ error: 'DNI inválido.' }, 400);

    const id = sanitizeId(String(body.id || `pay_${dni}_${Date.now()}`));
    const now = new Date().toISOString();
    const status = VALID_STATUSES.has(String(body.status)) ? String(body.status) : 'pendiente';

    await env.DB.prepare(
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
    )
      .bind(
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
      )
      .run();

    return jsonResponse({ ok: true, id, dni }, 201);
  } catch (err) {
    console.error('Save payment failed:', err);
    return jsonResponse({ error: 'Error al guardar pago en D1.' }, 500);
  }
};
