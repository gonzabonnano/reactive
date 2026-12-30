import {
  AttendanceRow,
  Env,
  PagesFunction,
  cleanDni,
  ensureClientExists,
  ensureSchema,
  jsonResponse,
  mapAttendanceRow,
  normalizeAttendanceSource,
  sanitizeId,
} from '../../../utils/cf';

function normalizeIsoDate(raw: unknown): string | null {
  const s = String(raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return null;
}

async function fetchClientAttendance(db: Env['DB'], dni: string) {
  const res = await db
    .prepare('SELECT * FROM attendance_logs WHERE dni = ? ORDER BY trained_date DESC LIMIT 500')
    .bind(dni)
    .all<AttendanceRow>();
  return res.results.map(mapAttendanceRow);
}

export const onRequestGet: PagesFunction<Env, 'dni'> = async ({ params, env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);
  const dni = cleanDni(decodeURIComponent(String(params.dni || '')));
  if (dni.length < 6) return jsonResponse({ error: 'DNI inválido.' }, 400);

  try {
    await ensureSchema(env.DB);
    const attendanceLogs = await fetchClientAttendance(env.DB, dni);
    return jsonResponse({ ok: true, attendanceLogs });
  } catch (err) {
    console.error('Get attendance logs failed:', err);
    return jsonResponse({ error: 'Error al consultar asistencias en D1.' }, 500);
  }
};

export const onRequestPut: PagesFunction<Env, 'dni'> = async ({ request, params, env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);
  const dni = cleanDni(decodeURIComponent(String(params.dni || '')));
  if (dni.length < 6) return jsonResponse({ error: 'DNI inválido.' }, 400);

  try {
    await ensureSchema(env.DB);
    const body = (await request.json()) as Record<string, unknown>;
    const trainedDate = normalizeIsoDate(body.date);
    if (!trainedDate) {
      return jsonResponse({ error: 'Fecha inválida (se espera YYYY-MM-DD).' }, 400);
    }

    await ensureClientExists(env.DB, dni);
    const now = new Date().toISOString();
    const recordId = sanitizeId(`${dni}_${trainedDate}`).slice(0, 128);
    const dayCode = String(body.dayCode || '').trim().slice(0, 12);
    const dayTitle = String(body.dayTitle || '').trim().slice(0, 60);
    const note = String(body.note || '').trim().slice(0, 200);
    const source = normalizeAttendanceSource(body.source);

    await env.DB.prepare(
      `INSERT INTO attendance_logs (
        id, dni, trained_date, day_code, day_title, note, source, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(dni, trained_date) DO UPDATE SET
        day_code = excluded.day_code,
        day_title = excluded.day_title,
        note = excluded.note,
        source = excluded.source,
        updated_at = excluded.updated_at`,
    )
      .bind(recordId, dni, trainedDate, dayCode, dayTitle, note, source, now, now)
      .run();

    const attendanceLogs = await fetchClientAttendance(env.DB, dni);
    return jsonResponse({ ok: true, id: recordId, date: trainedDate, attendanceLogs });
  } catch (err) {
    console.error('Upsert attendance failed:', err);
    return jsonResponse({ error: 'Error al registrar asistencia en D1.' }, 500);
  }
};

export const onRequestPost: PagesFunction<Env, 'dni'> = onRequestPut;

export const onRequestDelete: PagesFunction<Env, 'dni'> = async ({ request, params, env }) => {
  if (!env.DB) return jsonResponse({ error: 'Binding DB no configurado.' }, 500);
  const dni = cleanDni(decodeURIComponent(String(params.dni || '')));
  if (dni.length < 6) return jsonResponse({ error: 'DNI inválido.' }, 400);

  try {
    await ensureSchema(env.DB);
    const url = new URL(request.url);
    const dateParam = normalizeIsoDate(url.searchParams.get('date'));
    const idParam = sanitizeId(url.searchParams.get('id') || '');

    if (dateParam) {
      await env.DB.prepare('DELETE FROM attendance_logs WHERE dni = ? AND trained_date = ?')
        .bind(dni, dateParam)
        .run();
    } else if (idParam) {
      await env.DB.prepare('DELETE FROM attendance_logs WHERE dni = ? AND id = ?')
        .bind(dni, idParam)
        .run();
    } else {
      return jsonResponse({ error: 'Falta parámetro date o id para eliminar.' }, 400);
    }

    const attendanceLogs = await fetchClientAttendance(env.DB, dni);
    return jsonResponse({ ok: true, attendanceLogs });
  } catch (err) {
    console.error('Delete attendance failed:', err);
    return jsonResponse({ error: 'Error al eliminar asistencia en D1.' }, 500);
  }
};
