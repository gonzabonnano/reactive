// Shared Cloudflare Worker / Pages Functions helpers and types for D1 (DB)

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  run<T = Record<string, unknown>>(): Promise<{ success: boolean; results?: T[] }>;
  all<T = Record<string, unknown>>(): Promise<{ success: boolean; results: T[] }>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch(statements: D1PreparedStatement[]): Promise<unknown[]>;
}

export interface Env {
  DB: D1Database;
}

export interface EventContext<
  TEnv = Env,
  TParams extends string = string,
  TData = Record<string, unknown>,
> {
  request: Request;
  env: TEnv;
  params: Record<TParams, string | string[]>;
  data: TData;
  next: (input?: Request | string, init?: RequestInit) => Promise<Response>;
  waitUntil: (promise: Promise<unknown>) => void;
}

export type PagesFunction<
  TEnv = Env,
  TParams extends string = string,
  TData = Record<string, unknown>,
> = (context: EventContext<TEnv, TParams, TData>) => Response | Promise<Response>;

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export function cleanDni(raw: string): string {
  return String(raw || '').replace(/\D/g, '').slice(0, 12);
}

export function sanitizeId(raw: string): string {
  return String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
}

export function makeScopedRoutineId(dni: string, dayCode: string, index = 0): string {
  const cleanCode = sanitizeId(dayCode || 'A') || 'A';
  return index > 0 ? `day_${dni}_${cleanCode}_${index}` : `day_${dni}_${cleanCode}`;
}

let schemaInitialized = false;

export async function ensureSchema(db: D1Database): Promise<void> {
  if (schemaInitialized) return;
  await db.batch([
    db.prepare(`
      CREATE TABLE IF NOT EXISTS clients (
        dni TEXT PRIMARY KEY,
        full_name TEXT NOT NULL,
        plan_name TEXT NOT NULL,
        plan_number INTEGER NOT NULL DEFAULT 1,
        cycle_label TEXT NOT NULL DEFAULT '',
        objective TEXT NOT NULL DEFAULT '',
        coach_name TEXT NOT NULL DEFAULT 'Gonza Bonnano',
        active INTEGER NOT NULL DEFAULT 1,
        monthly_fee REAL NOT NULL DEFAULT 0,
        currency TEXT NOT NULL DEFAULT 'ARS',
        due_day INTEGER NOT NULL DEFAULT 10,
        next_due_date TEXT NOT NULL,
        payment_status TEXT NOT NULL DEFAULT 'al_dia',
        avatar_base64 TEXT,
        attendance_seeded INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS client_contacts (
        dni TEXT PRIMARY KEY,
        email TEXT NOT NULL DEFAULT '',
        phone TEXT NOT NULL DEFAULT '',
        emergency_contact TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL,
        FOREIGN KEY (dni) REFERENCES clients(dni) ON DELETE CASCADE
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS payments (
        id TEXT PRIMARY KEY,
        dni TEXT NOT NULL,
        period TEXT NOT NULL,
        amount REAL NOT NULL DEFAULT 0,
        currency TEXT NOT NULL DEFAULT 'ARS',
        due_date TEXT NOT NULL,
        paid_date TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'pendiente',
        method TEXT NOT NULL DEFAULT '',
        receipt_note TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL,
        FOREIGN KEY (dni) REFERENCES clients(dni) ON DELETE CASCADE
      )
    `),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_payments_dni ON payments(dni)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_payments_due_date ON payments(due_date DESC)`),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS routines (
        id TEXT PRIMARY KEY,
        dni TEXT NOT NULL,
        day_code TEXT NOT NULL,
        title TEXT NOT NULL,
        focus TEXT NOT NULL DEFAULT '',
        sort_order INTEGER NOT NULL DEFAULT 1,
        plan_label TEXT NOT NULL DEFAULT '',
        blocks_json TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (dni) REFERENCES clients(dni) ON DELETE CASCADE
      )
    `),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_routines_dni ON routines(dni)`),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS client_plans (
        id TEXT PRIMARY KEY,
        dni TEXT NOT NULL,
        name TEXT NOT NULL,
        assigned_date TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'archivada',
        is_copy INTEGER NOT NULL DEFAULT 0,
        days_json TEXT NOT NULL,
        cover_json TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (dni) REFERENCES clients(dni) ON DELETE CASCADE
      )
    `),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_client_plans_dni ON client_plans(dni)`),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS monthly_ledgers (
        month_key TEXT PRIMARY KEY,
        month_label TEXT NOT NULL,
        entries_json TEXT NOT NULL,
        expenses_json TEXT NOT NULL,
        excluded_dnis_json TEXT NOT NULL DEFAULT '[]',
        updated_at TEXT NOT NULL
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS weight_logs (
        id TEXT PRIMARY KEY,
        dni TEXT NOT NULL,
        exercise_key TEXT NOT NULL,
        exercise_name TEXT NOT NULL,
        day_code TEXT NOT NULL,
        week_label TEXT NOT NULL,
        kg1 TEXT NOT NULL DEFAULT '',
        kg2 TEXT NOT NULL DEFAULT '',
        kg3 TEXT NOT NULL DEFAULT '',
        kg4 TEXT NOT NULL DEFAULT '',
        completed INTEGER NOT NULL DEFAULT 0,
        rpe TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        recorded_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (dni) REFERENCES clients(dni) ON DELETE CASCADE
      )
    `),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_weight_logs_dni ON weight_logs(dni)`),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS attendance_logs (
        id TEXT PRIMARY KEY,
        dni TEXT NOT NULL,
        trained_date TEXT NOT NULL,
        day_code TEXT NOT NULL DEFAULT '',
        day_title TEXT NOT NULL DEFAULT '',
        note TEXT NOT NULL DEFAULT '',
        source TEXT NOT NULL DEFAULT 'manual',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (dni) REFERENCES clients(dni) ON DELETE CASCADE
      )
    `),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_attendance_logs_dni ON attendance_logs(dni)`),
    db.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS idx_attendance_logs_dni_date ON attendance_logs(dni, trained_date)`),
  ]);

  try {
    const info = await db.prepare('PRAGMA table_info(clients)').all<{ name: string }>();
    const hasAvatarBase64 = info.results.some((col) => col.name === 'avatar_base64');
    if (!hasAvatarBase64) {
      await db.prepare('ALTER TABLE clients ADD COLUMN avatar_base64 TEXT').run();
    }
    const hasAttendanceSeeded = info.results.some((col) => col.name === 'attendance_seeded');
    if (!hasAttendanceSeeded) {
      await db.prepare('ALTER TABLE clients ADD COLUMN attendance_seeded INTEGER NOT NULL DEFAULT 0').run();
    }
    const ledgerInfo = await db.prepare('PRAGMA table_info(monthly_ledgers)').all<{ name: string }>();
    const hasExcludedDnis = ledgerInfo.results.some((col) => col.name === 'excluded_dnis_json');
    if (!hasExcludedDnis) {
      await db.prepare("ALTER TABLE monthly_ledgers ADD COLUMN excluded_dnis_json TEXT NOT NULL DEFAULT '[]'").run();
    }
  } catch {
    // Ignore if ALTER TABLE is not needed
  }

  schemaInitialized = true;
}

export async function ensureClientExists(
  db: D1Database,
  dni: string,
  clientHint?: Record<string, unknown>,
): Promise<void> {
  const existing = await db.prepare('SELECT dni FROM clients WHERE dni = ?')
    .bind(dni)
    .first<{ dni: string }>();
  if (existing) return;

  const now = new Date().toISOString();
  const fullName = String(clientHint?.fullName || `Alumno ${dni}`).trim().slice(0, 120);
  const planName = String(clientHint?.planName || 'Planificación 1 · Fuerza Base').trim().slice(0, 80);
  const planNumber = Number.isFinite(Number(clientHint?.planNumber)) ? Number(clientHint?.planNumber) : 1;
  const cycleLabel = String(clientHint?.cycleLabel || 'Diciembre 2026').trim().slice(0, 60);
  const objective = String(clientHint?.objective || 'Fuerza general y control motor').trim().slice(0, 200);
  const coachName = String(clientHint?.coachName || 'Gonza Bonnano').trim().slice(0, 80);
  const active = clientHint?.active === false ? 0 : 1;
  const monthlyFee = Math.max(0, Number(clientHint?.monthlyFee) || 0);
  const currency = clientHint?.currency === 'USD' ? 'USD' : 'ARS';
  const dueDay = Math.min(31, Math.max(1, Math.round(Number(clientHint?.dueDay) || 10)));
  const nextDueDate = String(clientHint?.nextDueDate || '2026-12-10').slice(0, 20);
  const paymentStatus = String(clientHint?.paymentStatus || 'al_dia');

  await db.prepare(
    `INSERT OR IGNORE INTO clients (
      dni, full_name, plan_name, plan_number, cycle_label, objective, coach_name,
      active, monthly_fee, currency, due_day, next_due_date, payment_status, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      dni,
      fullName,
      planName,
      planNumber,
      cycleLabel,
      objective,
      coachName,
      active,
      monthlyFee,
      currency,
      dueDay,
      nextDueDate,
      paymentStatus,
      now,
    )
    .run();
}

export async function replaceClientRoutines(
  db: D1Database,
  dni: string,
  days: Array<Record<string, unknown>>,
): Promise<string[]> {
  const now = new Date().toISOString();
  const seenCodes = new Map<string, number>();
  const statements: D1PreparedStatement[] = [
    db.prepare('DELETE FROM routines WHERE dni = ?').bind(dni),
  ];
  const savedIds: string[] = [];

  for (let i = 0; i < days.length; i += 1) {
    const day = days[i];
    const dayCode = String(day.dayCode || `D${i + 1}`).slice(0, 10);
    const prevCount = seenCodes.get(dayCode) || 0;
    seenCodes.set(dayCode, prevCount + 1);
    const id = makeScopedRoutineId(dni, dayCode, prevCount);
    const blocks = Array.isArray(day.blocks) ? day.blocks.slice(0, 12) : [];

    savedIds.push(id);
    statements.push(
      db.prepare(
        `INSERT INTO routines (
          id, dni, day_code, title, focus, sort_order, plan_label, blocks_json, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        id,
        dni,
        dayCode,
        String(day.title || `DÍA "${dayCode}"`).slice(0, 80),
        String(day.focus || '').slice(0, 120),
        Number(day.order) || i + 1,
        String(day.planLabel || '').slice(0, 80),
        JSON.stringify(blocks),
        now,
      ),
    );
  }

  await db.batch(statements);
  return savedIds;
}

export interface ClientRow {
  dni: string;
  full_name: string;
  plan_name: string;
  plan_number: number;
  cycle_label: string;
  objective: string;
  coach_name: string;
  active: number;
  monthly_fee: number;
  currency: string;
  due_day: number;
  next_due_date: string;
  payment_status: string;
  avatar_base64?: string | null;
  attendance_seeded?: number;
  updated_at: string;
}

export function mapClientRow(row: ClientRow) {
  return {
    dni: row.dni,
    fullName: row.full_name,
    planName: row.plan_name,
    planNumber: Number(row.plan_number) || 1,
    cycleLabel: row.cycle_label || '',
    objective: row.objective || '',
    coachName: row.coach_name || 'Gonza Bonnano',
    active: Boolean(row.active),
    monthlyFee: Number(row.monthly_fee) || 0,
    currency: row.currency === 'USD' ? 'USD' : 'ARS',
    dueDay: Number(row.due_day) || 10,
    nextDueDate: row.next_due_date,
    paymentStatus: row.payment_status || 'al_dia',
    avatarUrl: row.avatar_base64 || null,
    updatedAt: row.updated_at,
  };
}

function clampDay(year: number, month1To12: number, dueDay: number): number {
  const days = new Date(year, month1To12, 0).getDate();
  return Math.max(1, Math.min(days, Math.round(dueDay || 10)));
}

function makeDueIso(year: number, month1To12: number, dueDay: number): string {
  return `${year}-${String(month1To12).padStart(2, '0')}-${String(clampDay(year, month1To12, dueDay)).padStart(2, '0')}`;
}

function diffDays(targetIso: string, now: Date): number {
  const parts = String(targetIso || '').split('T')[0].split('-');
  if (parts.length !== 3) return 0;
  const target = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 12, 0, 0);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function applyServerBillingRules<T extends { dni: string; active: boolean; dueDay: number; nextDueDate: string; paymentStatus: string }>(
  client: T,
  currentLedgerEntries: Record<string, Record<string, unknown>>,
  payments: Array<{ dni?: string; period?: string; dueDate?: string; status?: string }>,
  now = new Date(),
): T {
  const currY = now.getFullYear();
  const currM = now.getMonth() + 1;
  const currentMonthKey = `${currY}-${String(currM).padStart(2, '0')}`;
  const dueDay = Math.max(1, Math.min(31, client.dueDay || 10));
  const currentDueIso = makeDueIso(currY, currM, dueDay);
  const nextY = currM === 12 ? currY + 1 : currY;
  const nextM = currM === 12 ? 1 : currM + 1;
  const nextMonthDueIso = makeDueIso(nextY, nextM, dueDay);

  const entry = currentLedgerEntries?.[client.dni];
  let entryStatus: string | null = null;
  if (entry) {
    const paid = (Number(entry.cashAmount) || 0) + (Number(entry.transferAmount) || 0);
    entryStatus = entry.status === 'PAGO' || paid > 0 ? 'PAGO' : String(entry.status || 'PENDIENTE');
  } else {
    const paidRec = payments.find(
      (p) =>
        (!p.dni || p.dni === client.dni) &&
        p.status === 'pagado' &&
        (p.period === currentMonthKey || String(p.dueDate || '').startsWith(`${currentMonthKey}-`)),
    );
    if (paidRec) entryStatus = 'PAGO';
  }

  if (entryStatus === 'SUSPENDE' || (!client.active && entryStatus !== 'PAGO')) {
    return {
      ...client,
      active: false,
      nextDueDate: entry ? currentDueIso : client.nextDueDate || currentDueIso,
    };
  }

  if (entryStatus === 'PAGO') {
    const dNext = diffDays(nextMonthDueIso, now);
    const nextStatus = dNext <= 0 ? 'vencido' : dNext <= 5 ? 'por_vencer' : 'al_dia';
    return {
      ...client,
      nextDueDate: nextMonthDueIso,
      paymentStatus: nextStatus,
    };
  }

  if (entryStatus === 'DEBE') {
    return {
      ...client,
      nextDueDate: currentDueIso,
      paymentStatus: 'vencido',
    };
  }

  const storedMonth = String(client.nextDueDate || '').slice(0, 7);
  const targetDue = storedMonth > currentMonthKey && entryStatus === null ? client.nextDueDate : currentDueIso;
  const daysLeft = diffDays(targetDue, now);
  const effectiveStatus = daysLeft <= 0 ? 'vencido' : daysLeft <= 5 ? 'por_vencer' : 'al_dia';

  return {
    ...client,
    nextDueDate: targetDue,
    paymentStatus: effectiveStatus,
  };
}

export interface PaymentRow {
  id: string;
  dni: string;
  period: string;
  amount: number;
  currency: string;
  due_date: string;
  paid_date: string;
  status: string;
  method: string;
  receipt_note: string;
  updated_at: string;
}

export function mapPaymentRow(row: PaymentRow) {
  return {
    id: row.id,
    dni: row.dni,
    period: row.period,
    amount: Number(row.amount) || 0,
    currency: row.currency === 'USD' ? 'USD' : 'ARS',
    dueDate: row.due_date,
    paidDate: row.paid_date || '',
    status: row.status || 'pendiente',
    method: row.method || '',
    receiptNote: row.receipt_note || '',
    updatedAt: row.updated_at,
  };
}

export interface RoutineRow {
  id: string;
  dni: string;
  day_code: string;
  title: string;
  focus: string;
  sort_order: number;
  plan_label: string;
  blocks_json: string;
  updated_at: string;
}

export function mapRoutineRow(row: RoutineRow) {
  let blocks: unknown[] = [];
  try {
    const parsed = JSON.parse(row.blocks_json);
    if (Array.isArray(parsed)) blocks = parsed;
  } catch {
    blocks = [];
  }
  return {
    id: row.id,
    dni: row.dni,
    dayCode: row.day_code,
    title: row.title,
    focus: row.focus || '',
    order: Number(row.sort_order) || 1,
    planLabel: row.plan_label || '',
    blocks,
    updatedAt: row.updated_at,
  };
}

export interface ClientPlanRow {
  id: string;
  dni: string;
  name: string;
  assigned_date: string;
  status: string;
  is_copy: number;
  days_json: string;
  cover_json: string;
  updated_at: string;
}

export function mapClientPlanRow(row: ClientPlanRow) {
  let days: unknown[] = [];
  let cover: Record<string, unknown> = {};
  try {
    const parsedDays = JSON.parse(row.days_json);
    if (Array.isArray(parsedDays)) days = parsedDays;
  } catch {
    days = [];
  }
  try {
    const parsedCover = JSON.parse(row.cover_json);
    if (parsedCover && typeof parsedCover === 'object') cover = parsedCover as Record<string, unknown>;
  } catch {
    cover = {};
  }
  return {
    id: row.id,
    dni: row.dni,
    name: row.name,
    assignedDate: row.assigned_date,
    status: row.status === 'en_progreso' ? 'en_progreso' : 'archivada',
    isCopy: Boolean(row.is_copy),
    days,
    cover,
    updatedAt: row.updated_at,
  };
}

export interface WeightLogRow {
  id: string;
  dni: string;
  exercise_key: string;
  exercise_name: string;
  day_code: string;
  week_label: string;
  kg1: string;
  kg2: string;
  kg3: string;
  kg4: string;
  completed: number;
  rpe: string;
  notes: string;
  recorded_at: string;
  updated_at: string;
}

export function mapWeightLogRow(row: WeightLogRow) {
  return {
    id: row.id,
    dni: row.dni,
    exerciseKey: row.exercise_key,
    exerciseName: row.exercise_name,
    dayCode: row.day_code,
    weekLabel: row.week_label,
    kg1: row.kg1 || '',
    kg2: row.kg2 || '',
    kg3: row.kg3 || '',
    kg4: row.kg4 || '',
    completed: Boolean(row.completed),
    rpe: row.rpe || '',
    notes: row.notes || '',
    recordedAt: row.recorded_at,
    updatedAt: row.updated_at,
  };
}

export interface AttendanceRow {
  id: string;
  dni: string;
  trained_date: string;
  day_code: string;
  day_title: string;
  note: string;
  source: string;
  created_at: string;
  updated_at: string;
}

export function normalizeAttendanceSource(raw: unknown): 'manual' | 'routine' | 'qr' | 'dni' {
  if (raw === 'qr') return 'qr';
  if (raw === 'dni') return 'dni';
  if (raw === 'routine') return 'routine';
  return 'manual';
}

export function mapAttendanceRow(row: AttendanceRow) {
  return {
    id: row.id,
    dni: row.dni,
    date: row.trained_date,
    dayCode: row.day_code || undefined,
    dayTitle: row.day_title || undefined,
    note: row.note || undefined,
    source: normalizeAttendanceSource(row.source),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
