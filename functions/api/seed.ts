import {
  D1PreparedStatement,
  Env,
  PagesFunction,
  cleanDni,
  ensureSchema,
  jsonResponse,
  sanitizeId,
} from '../utils/cf';

interface MonthlyLedgerSeed {
  monthKey?: string;
  monthLabel?: string;
  entries?: Record<string, unknown>;
  expenses?: Array<Record<string, unknown>>;
  excludedDnis?: string[];
}

interface SeedPayload {
  clients?: Array<Record<string, unknown>>;
  contacts?: Array<Record<string, unknown>>;
  payments?: Array<Record<string, unknown>>;
  routines?: Array<Record<string, unknown>>;
  weightLogs?: Array<Record<string, unknown>>;
  attendanceLogs?: Array<Record<string, unknown>>;
  monthlyLedgers?: MonthlyLedgerSeed[];
}

const BATCH_CHUNK_SIZE = 45;

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);

  try {
    await ensureSchema(env.DB);
    const body = (await request.json()) as SeedPayload;
    const now = new Date().toISOString();
    const statements: D1PreparedStatement[] = [];

    for (const c of body.clients || []) {
      const dni = cleanDni(String(c.dni || ''));
      if (dni.length < 6) continue;
      statements.push(
        env.DB.prepare(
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
        ).bind(
          dni,
          String(c.fullName || '').slice(0, 120),
          String(c.planName || '').slice(0, 80),
          Number(c.planNumber) || 1,
          String(c.cycleLabel || '').slice(0, 60),
          String(c.objective || '').slice(0, 200),
          String(c.coachName || 'Gonza Bonnano').slice(0, 80),
          c.active === false ? 0 : 1,
          Math.max(0, Number(c.monthlyFee) || 0),
          c.currency === 'USD' ? 'USD' : 'ARS',
          Math.min(31, Math.max(1, Number(c.dueDay) || 10)),
          String(c.nextDueDate || '2026-12-10').slice(0, 20),
          String(c.paymentStatus || 'al_dia'),
          now,
        ),
      );
    }

    for (const ct of body.contacts || []) {
      const dni = cleanDni(String(ct.dni || ''));
      if (dni.length < 6) continue;
      statements.push(
        env.DB.prepare(
          `INSERT INTO client_contacts (dni, email, phone, emergency_contact, notes, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(dni) DO UPDATE SET
             email = CASE WHEN excluded.email != '' THEN excluded.email WHEN client_contacts.email LIKE '%@ejemplo.com' THEN '' ELSE client_contacts.email END,
             phone = CASE WHEN excluded.phone != '' THEN excluded.phone WHEN client_contacts.phone LIKE '+54 9 11 5555-%' THEN '' ELSE client_contacts.phone END,
             emergency_contact = CASE WHEN excluded.emergency_contact != '' THEN excluded.emergency_contact ELSE client_contacts.emergency_contact END,
             notes = CASE WHEN excluded.notes != '' THEN excluded.notes ELSE client_contacts.notes END,
             updated_at = excluded.updated_at`,
        ).bind(
          dni,
          String(ct.email || '').slice(0, 160),
          String(ct.phone || '').slice(0, 40),
          String(ct.emergencyContact || '').slice(0, 120),
          String(ct.notes || '').slice(0, 500),
          now,
        ),
      );
    }

    for (const p of body.payments || []) {
      const dni = cleanDni(String(p.dni || ''));
      const id = sanitizeId(String(p.id || ''));
      if (dni.length < 6 || !id) continue;
      statements.push(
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
          String(p.period || '').slice(0, 40),
          Math.max(0, Number(p.amount) || 0),
          p.currency === 'USD' ? 'USD' : 'ARS',
          String(p.dueDate || '').slice(0, 20),
          String(p.paidDate || '').slice(0, 20),
          String(p.status || 'pendiente'),
          String(p.method || '').slice(0, 40),
          String(p.receiptNote || '').slice(0, 200),
          now,
        ),
      );
    }

    for (const r of body.routines || []) {
      const dni = cleanDni(String(r.dni || ''));
      const dayCode = String(r.dayCode || 'A').slice(0, 10);
      if (dni.length < 6) continue;
      const id = `day_${dni}_${sanitizeId(dayCode || 'A')}`;
      statements.push(
        env.DB.prepare(
          `INSERT INTO routines (
            id, dni, day_code, title, focus, sort_order, plan_label, blocks_json, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            dni = excluded.dni,
            day_code = excluded.day_code,
            title = excluded.title,
            focus = excluded.focus,
            sort_order = excluded.sort_order,
            plan_label = excluded.plan_label,
            blocks_json = excluded.blocks_json,
            updated_at = excluded.updated_at`,
        ).bind(
          id,
          dni,
          dayCode,
          String(r.title || 'Día A').slice(0, 80),
          String(r.focus || '').slice(0, 120),
          Number(r.order) || 1,
          String(r.planLabel || '').slice(0, 80),
          JSON.stringify(Array.isArray(r.blocks) ? r.blocks : []),
          now,
        ),
      );
    }

    for (const w of body.weightLogs || []) {
      const dni = cleanDni(String(w.dni || ''));
      const id = sanitizeId(String(w.id || ''));
      if (dni.length < 6 || !id) continue;
      statements.push(
        env.DB.prepare(
          `INSERT INTO weight_logs (
            id, dni, exercise_key, exercise_name, day_code, week_label,
            kg1, kg2, kg3, kg4, completed, rpe, notes, recorded_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            kg1 = excluded.kg1,
            kg2 = excluded.kg2,
            kg3 = excluded.kg3,
            kg4 = excluded.kg4,
            completed = excluded.completed,
            rpe = excluded.rpe,
            notes = excluded.notes,
            recorded_at = excluded.recorded_at,
            updated_at = excluded.updated_at`,
        ).bind(
          id,
          dni,
          String(w.exerciseKey || '').slice(0, 80),
          String(w.exerciseName || '').slice(0, 160),
          String(w.dayCode || '').slice(0, 10),
          String(w.weekLabel || '').slice(0, 30),
          String(w.kg1 || '').slice(0, 12),
          String(w.kg2 || '').slice(0, 12),
          String(w.kg3 || '').slice(0, 12),
          String(w.kg4 || '').slice(0, 12),
          w.completed ? 1 : 0,
          String(w.rpe || '').slice(0, 8),
          String(w.notes || '').slice(0, 240),
          String(w.recordedAt || now.split('T')[0]).slice(0, 30),
          now,
        ),
      );
    }

    for (const a of body.attendanceLogs || []) {
      const dni = cleanDni(String(a.dni || ''));
      const date = String(a.date || '').slice(0, 10);
      if (dni.length < 6 || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      const id = sanitizeId(String(a.id || `${dni}_${date}`)).slice(0, 128);
      statements.push(
        env.DB.prepare(
          `INSERT INTO attendance_logs (
            id, dni, trained_date, day_code, day_title, note, source, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(dni, trained_date) DO UPDATE SET
            day_code = excluded.day_code,
            day_title = excluded.day_title,
            updated_at = excluded.updated_at`,
        ).bind(
          id,
          dni,
          date,
          String(a.dayCode || '').slice(0, 12),
          String(a.dayTitle || '').slice(0, 60),
          String(a.note || '').slice(0, 200),
          a.source === 'routine' ? 'routine' : 'manual',
          String(a.createdAt || now),
          now,
        ),
      );
      statements.push(
        env.DB.prepare('UPDATE clients SET attendance_seeded = 1 WHERE dni = ?').bind(dni),
      );
    }

    for (const ml of body.monthlyLedgers || []) {
      const monthKey = sanitizeId(String(ml.monthKey || ''));
      if (!monthKey) continue;
      const monthLabel = String(ml.monthLabel || monthKey).trim().slice(0, 40);
      const entries = ml.entries && typeof ml.entries === 'object' ? ml.entries : {};
      const expenses = Array.isArray(ml.expenses) ? ml.expenses : [];
      const excludedDnis = Array.isArray(ml.excludedDnis)
        ? ml.excludedDnis.map((x: unknown) => String(x || '')).filter(Boolean)
        : [];
      statements.push(
        env.DB.prepare(
          `INSERT INTO monthly_ledgers (month_key, month_label, entries_json, expenses_json, excluded_dnis_json, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(month_key) DO UPDATE SET
             month_label = excluded.month_label,
             entries_json = excluded.entries_json,
             expenses_json = excluded.expenses_json,
             excluded_dnis_json = excluded.excluded_dnis_json,
             updated_at = excluded.updated_at`,
        ).bind(
          monthKey,
          monthLabel,
          JSON.stringify(entries),
          JSON.stringify(expenses),
          JSON.stringify(excludedDnis),
          now,
        ),
      );
    }

    for (let i = 0; i < statements.length; i += BATCH_CHUNK_SIZE) {
      const chunk = statements.slice(i, i + BATCH_CHUNK_SIZE);
      if (chunk.length > 0) {
        await env.DB.batch(chunk);
      }
    }

    return jsonResponse({ ok: true, count: statements.length });
  } catch (err) {
    console.error('Seed D1 failed:', err);
    return jsonResponse({ error: 'Error al cargar datos en D1.' }, 500);
  }
};
