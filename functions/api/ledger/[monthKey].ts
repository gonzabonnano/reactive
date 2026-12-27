import { Env, PagesFunction, ensureSchema, jsonResponse, sanitizeId } from '../../utils/cf';

interface MonthlyLedgerRow {
  month_key: string;
  month_label: string;
  entries_json: string;
  expenses_json: string;
  updated_at: string;
}

export const onRequestGet: PagesFunction<Env, 'monthKey'> = async ({ params, env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);
  const monthKey = sanitizeId(decodeURIComponent(String(params.monthKey || '')));
  if (!monthKey) return jsonResponse({ error: 'Mes inválido.' }, 400);

  try {
    await ensureSchema(env.DB);
    const row = await env.DB.prepare('SELECT * FROM monthly_ledgers WHERE month_key = ?')
      .bind(monthKey)
      .first<MonthlyLedgerRow>();

    if (!row) {
      return jsonResponse({ ledger: null });
    }

    let entries: Record<string, unknown> = {};
    let expenses: unknown[] = [];
    try {
      const parsedEntries = JSON.parse(row.entries_json);
      if (parsedEntries && typeof parsedEntries === 'object') {
        entries = parsedEntries as Record<string, unknown>;
      }
    } catch {
      entries = {};
    }
    try {
      const parsedExpenses = JSON.parse(row.expenses_json);
      if (Array.isArray(parsedExpenses)) {
        expenses = parsedExpenses;
      }
    } catch {
      expenses = [];
    }

    return jsonResponse({
      ledger: {
        monthKey: row.month_key,
        monthLabel: row.month_label,
        entries,
        expenses,
        updatedAt: row.updated_at,
      },
    });
  } catch (err) {
    console.error('Get monthly ledger failed:', err);
    return jsonResponse({ error: 'Error al consultar caja mensual en D1.' }, 500);
  }
};

export const onRequestPut: PagesFunction<Env, 'monthKey'> = async ({ request, params, env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);
  const monthKey = sanitizeId(decodeURIComponent(String(params.monthKey || '')));
  if (!monthKey) return jsonResponse({ error: 'Mes inválido.' }, 400);

  try {
    await ensureSchema(env.DB);
    const body = (await request.json()) as {
      monthLabel?: string;
      entries?: Record<string, unknown>;
      expenses?: unknown[];
    };

    const now = new Date().toISOString();
    const monthLabel = String(body.monthLabel || monthKey).trim().slice(0, 40);
    const entries = body.entries && typeof body.entries === 'object' ? body.entries : {};
    const expenses = Array.isArray(body.expenses) ? body.expenses : [];

    await env.DB.prepare(
      `INSERT INTO monthly_ledgers (month_key, month_label, entries_json, expenses_json, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(month_key) DO UPDATE SET
         month_label = excluded.month_label,
         entries_json = excluded.entries_json,
         expenses_json = excluded.expenses_json,
         updated_at = excluded.updated_at`,
    )
      .bind(monthKey, monthLabel, JSON.stringify(entries), JSON.stringify(expenses), now)
      .run();

    return jsonResponse({ ok: true, monthKey, updatedAt: now });
  } catch (err) {
    console.error('Save monthly ledger failed:', err);
    return jsonResponse({ error: 'Error al guardar caja mensual en D1.' }, 500);
  }
};

export const onRequestPost: PagesFunction<Env, 'monthKey'> = onRequestPut;
