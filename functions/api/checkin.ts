import {
  AttendanceRow,
  ClientRow,
  Env,
  PagesFunction,
  applyServerBillingRules,
  cleanDni,
  ensureSchema,
  jsonResponse,
  mapClientRow,
  sanitizeId,
} from '../utils/cf';

function parseQrOrDni(rawInput: unknown): { dni: string; detectedFromQr: boolean } | null {
  const raw = String(rawInput || '').trim();
  if (!raw || raw.length > 120) return null;

  const qrMatch = raw.match(/^REACTIVE:([0-9.\s-]+)$/i);
  if (qrMatch) {
    const dni = cleanDni(qrMatch[1]);
    return dni.length >= 6 ? { dni, detectedFromQr: true } : null;
  }

  // Accept plain numeric/formatted DNI strings only (reject arbitrary URLs or text)
  if (!/^[0-9.\s-]+$/.test(raw)) return null;
  const dni = cleanDni(raw);
  return dni.length >= 6 ? { dni, detectedFromQr: false } : null;
}

function normalizeIsoDate(raw: unknown): string {
  const s = String(raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`;
}

function formatCheckInTime(isoOrHhMm: string): string {
  if (/^\d{2}:\d{2}$/.test(isoOrHhMm)) return isoOrHhMm;
  const match = String(isoOrHhMm || '').match(/T(\d{2}:\d{2})/);
  if (match) return match[1];
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function getMondayKeyFromIso(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
  const day = dt.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + diff);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate(),
  ).padStart(2, '0')}`;
}

function addDaysToIso(isoDate: string, delta: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + delta, 12, 0, 0);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate(),
  ).padStart(2, '0')}`;
}

function computeStats(dates: string[], referenceDateIso: string) {
  const validDates = Array.from(
    new Set(dates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))),
  );
  const yearPrefix = `${referenceDateIso.slice(0, 4)}-`;
  const routinesThisYear = validDates.filter((d) => d.startsWith(yearPrefix)).length;

  const trainedWeeks = new Set<string>();
  for (const d of validDates) {
    if (d <= referenceDateIso) {
      trainedWeeks.add(getMondayKeyFromIso(d));
    }
  }

  let weeklyStreak = 0;
  const currWeek = getMondayKeyFromIso(referenceDateIso);
  const prevWeek = addDaysToIso(currWeek, -7);
  let cursor = trainedWeeks.has(currWeek)
    ? currWeek
    : trainedWeeks.has(prevWeek)
    ? prevWeek
    : null;

  while (cursor && trainedWeeks.has(cursor)) {
    weeklyStreak += 1;
    cursor = addDaysToIso(cursor, -7);
    if (weeklyStreak > 520) break;
  }

  return {
    weeklyStreak,
    routinesThisYear,
    totalRoutines: validDates.length,
  };
}

async function loadCurrentLedgerEntries(
  db: Env['DB'],
  monthKey: string,
): Promise<Record<string, Record<string, unknown>>> {
  try {
    const row = await db
      .prepare('SELECT entries_json FROM monthly_ledgers WHERE month_key = ?')
      .bind(monthKey)
      .first<{ entries_json: string }>();
    if (!row?.entries_json) return {};
    const parsed = JSON.parse(row.entries_json);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, Record<string, unknown>>) : {};
  } catch {
    return {};
  }
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);

  try {
    await ensureSchema(env.DB);
    const url = new URL(request.url);
    const date = normalizeIsoDate(url.searchParams.get('date'));
    const monthKey = date.slice(0, 7);

    const [rowsRes, ledgerEntries] = await Promise.all([
      env.DB.prepare(
        `SELECT a.id, a.dni, a.trained_date, a.source, a.note, a.created_at, a.updated_at,
                c.full_name, c.avatar_base64, c.active, c.due_day, c.next_due_date, c.payment_status
         FROM attendance_logs a
         INNER JOIN clients c ON c.dni = a.dni
         WHERE a.trained_date = ?
         ORDER BY a.updated_at DESC
         LIMIT 50`,
      )
        .bind(date)
        .all<{
          id: string;
          dni: string;
          trained_date: string;
          source: string;
          note: string;
          created_at: string;
          updated_at: string;
          full_name: string;
          avatar_base64?: string | null;
          active: number;
          due_day: number;
          next_due_date: string;
          payment_status: string;
        }>(),
      loadCurrentLedgerEntries(env.DB, monthKey),
    ]);

    const feed = rowsRes.results.map((r) => {
      const billed = applyServerBillingRules(
        {
          dni: r.dni,
          active: Boolean(r.active),
          dueDay: Number(r.due_day) || 10,
          nextDueDate: r.next_due_date,
          paymentStatus: r.payment_status || 'al_dia',
        },
        ledgerEntries,
        [],
      );
      const timeFromNote = /^\d{2}:\d{2}$/.test(String(r.note || '').trim())
        ? String(r.note).trim()
        : formatCheckInTime(r.created_at);

      return {
        id: r.id,
        fullName: r.full_name,
        avatarUrl: r.avatar_base64 || null,
        time: timeFromNote,
        source: r.source === 'dni' ? ('dni' as const) : ('qr' as const),
        paymentStatus: billed.paymentStatus,
      };
    });

    return jsonResponse({ ok: true, date, checkIns: feed, count: feed.length });
  } catch (err) {
    console.error('Get check-in feed failed:', err);
    return jsonResponse({ error: 'Error al consultar ingresos del día.' }, 500);
  }
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);

  try {
    await ensureSchema(env.DB);
    const body = (await request.json()) as Record<string, unknown>;
    const rawValue = body.qrCode ?? body.dni ?? '';
    const parsed = parseQrOrDni(rawValue);

    if (!parsed) {
      return jsonResponse(
        { error: 'Código QR o DNI inválido. Verificá los dígitos e intentá de nuevo.' },
        400,
      );
    }

    const clientRow = await env.DB.prepare('SELECT * FROM clients WHERE dni = ?')
      .bind(parsed.dni)
      .first<ClientRow>();

    if (!clientRow) {
      return jsonResponse(
        { error: 'No encontramos un socio activo con ese QR o DNI.' },
        404,
      );
    }

    const trainedDate = normalizeIsoDate(body.date);
    const checkInTime = formatCheckInTime(String(body.time || ''));
    const source: 'qr' | 'dni' =
      body.source === 'qr' || parsed.detectedFromQr ? 'qr' : 'dni';

    const existingToday = await env.DB.prepare(
      'SELECT * FROM attendance_logs WHERE dni = ? AND trained_date = ?',
    )
      .bind(parsed.dni, trainedDate)
      .first<AttendanceRow>();

    const alreadyCheckedIn = Boolean(existingToday);
    const nowIso = new Date().toISOString();
    const recordId = sanitizeId(`${parsed.dni}_${trainedDate}`).slice(0, 128);

    if (!existingToday) {
      await env.DB.prepare(
        `INSERT INTO attendance_logs (
          id, dni, trained_date, day_code, day_title, note, source, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(dni, trained_date) DO NOTHING`,
      )
        .bind(
          recordId,
          parsed.dni,
          trainedDate,
          '',
          source === 'qr' ? 'Check-in QR' : 'Check-in DNI',
          checkInTime,
          source,
          nowIso,
          nowIso,
        )
        .run();
    }

    const [allDatesRes, ledgerEntries] = await Promise.all([
      env.DB.prepare('SELECT trained_date FROM attendance_logs WHERE dni = ? LIMIT 1000')
        .bind(parsed.dni)
        .all<{ trained_date: string }>(),
      loadCurrentLedgerEntries(env.DB, trainedDate.slice(0, 7)),
    ]);

    const stats = computeStats(
      allDatesRes.results.map((r) => r.trained_date),
      trainedDate,
    );

    const mapped = mapClientRow(clientRow);
    const effective = applyServerBillingRules(mapped, ledgerEntries, []);

    const effectiveTime =
      existingToday && /^\d{2}:\d{2}$/.test(String(existingToday.note || '').trim())
        ? String(existingToday.note).trim()
        : existingToday
        ? formatCheckInTime(existingToday.created_at)
        : checkInTime;

    const effectiveSource: 'qr' | 'dni' = existingToday
      ? existingToday.source === 'dni'
        ? 'dni'
        : 'qr'
      : source;

    return jsonResponse({
      ok: true,
      alreadyCheckedIn,
      member: {
        fullName: effective.fullName,
        avatarUrl: effective.avatarUrl || null,
        paymentStatus: effective.paymentStatus,
        nextDueDate: effective.nextDueDate,
        active: effective.active,
      },
      checkIn: {
        date: trainedDate,
        time: effectiveTime,
        source: effectiveSource,
      },
      stats,
    });
  } catch (err) {
    console.error('POST check-in failed:', err);
    return jsonResponse({ error: 'No se pudo registrar el check-in en este momento.' }, 500);
  }
};
