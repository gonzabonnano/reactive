// Shared Cloudflare Pages Functions helpers and types for D1 (DB) and R2 (BUCKET)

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

export interface R2HTTPMetadata {
  contentType?: string;
  cacheControl?: string;
}

export interface R2ObjectBody {
  body: ReadableStream<Uint8Array>;
  size: number;
  httpMetadata?: R2HTTPMetadata;
  writeHttpMetadata?(headers: Headers): void;
  httpEtag?: string;
}

export interface R2PutOptions {
  httpMetadata?: R2HTTPMetadata;
}

export interface R2Bucket {
  get(key: string): Promise<R2ObjectBody | null>;
  head(key: string): Promise<{ size: number; httpMetadata?: R2HTTPMetadata } | null>;
  put(
    key: string,
    value: ReadableStream<Uint8Array> | ArrayBuffer | ArrayBufferView | string | Blob,
    options?: R2PutOptions,
  ): Promise<unknown>;
  delete(keys: string | string[]): Promise<void>;
}

export interface Env {
  DB: D1Database;
  BUCKET: R2Bucket;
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
        avatar_key TEXT,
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
  ]);
  schemaInitialized = true;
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
  avatar_key: string | null;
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
    avatarUrl: row.avatar_key ? `/api/avatars/${encodeURIComponent(row.dni)}` : null,
    updatedAt: row.updated_at,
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
