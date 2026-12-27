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
} from '../../../utils/cf';

const VALID_STATUSES = new Set(['pagado', 'pendiente', 'vencido', 'al_dia', 'por_vencer']);

export const onRequestGet: PagesFunction<Env, 'dni'> = async ({ params, env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);
  const dni = cleanDni(decodeURIComponent(String(params.dni || '')));
  if (dni.length < 6) return jsonResponse({ error: 'DNI inválido.' }, 400);

  try {
    await ensureSchema(env.DB);
    const { results } = await env.DB.prepare(
      'SELECT * FROM payments WHERE dni = ? ORDER BY due_date DESC LIMIT 50',
    )
      .bind(dni)
      .all<PaymentRow>();
    return jsonResponse({ payments: results.map(mapPaymentRow) });
  } catch (err) {
    console.error('Get client payments failed:', err);
    return jsonResponse({ error: 'Error al consultar pagos en D1.' }, 500);
  }
};

async function handleUpsertPayment(request: Request, env: Env, dni: string): Promise<Response> {
  await ensureSchema(env.DB);
  const body = (await request.json()) as Record<string, unknown>;
  await ensureClientExists(env.DB, dni);
  const id = sanitizeId(String(body.id || `pay_${dni}_${Date.now()}`));
  if (!id) return jsonResponse({ error: 'ID de pago inválido.' }, 400);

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

  return jsonResponse({ ok: true, id, dni });
}

export const onRequestPut: PagesFunction<Env, 'dni'> = async ({ request, params, env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);
  const dni = cleanDni(decodeURIComponent(String(params.dni || '')));
  if (dni.length < 6) return jsonResponse({ error: 'DNI inválido.' }, 400);
  try {
    return await handleUpsertPayment(request, env, dni);
  } catch (err) {
    console.error('Upsert payment failed:', err);
    return jsonResponse({ error: 'Error al guardar pago en D1.' }, 500);
  }
};

export const onRequestPost: PagesFunction<Env, 'dni'> = async ({ request, params, env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);
  const dni = cleanDni(decodeURIComponent(String(params.dni || '')));
  if (dni.length < 6) return jsonResponse({ error: 'DNI inválido.' }, 400);
  try {
    return await handleUpsertPayment(request, env, dni);
  } catch (err) {
    console.error('Create payment failed:', err);
    return jsonResponse({ error: 'Error al registrar pago en D1.' }, 500);
  }
};

export const onRequestDelete: PagesFunction<Env, 'dni'> = async ({ request, params, env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);
  const dni = cleanDni(decodeURIComponent(String(params.dni || '')));
  const url = new URL(request.url);
  const paymentId = sanitizeId(url.searchParams.get('id') || '');
  if (dni.length < 6 || !paymentId) {
    return jsonResponse({ error: 'DNI o ID de pago inválido.' }, 400);
  }

  try {
    await ensureSchema(env.DB);
    await env.DB.prepare('DELETE FROM payments WHERE dni = ? AND id = ?')
      .bind(dni, paymentId)
      .run();
    return jsonResponse({ ok: true, id: paymentId });
  } catch (err) {
    console.error('Delete payment failed:', err);
    return jsonResponse({ error: 'Error al eliminar pago en D1.' }, 500);
  }
};
