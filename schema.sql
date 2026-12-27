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
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS client_contacts (
  dni TEXT PRIMARY KEY,
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  emergency_contact TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  FOREIGN KEY (dni) REFERENCES clients(dni) ON DELETE CASCADE
);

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
);

CREATE INDEX IF NOT EXISTS idx_payments_dni ON payments(dni);
CREATE INDEX IF NOT EXISTS idx_payments_due_date ON payments(due_date DESC);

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
);

CREATE INDEX IF NOT EXISTS idx_routines_dni ON routines(dni);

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
);

CREATE INDEX IF NOT EXISTS idx_client_plans_dni ON client_plans(dni);

CREATE TABLE IF NOT EXISTS monthly_ledgers (
  month_key TEXT PRIMARY KEY,
  month_label TEXT NOT NULL,
  entries_json TEXT NOT NULL,
  expenses_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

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
);

CREATE INDEX IF NOT EXISTS idx_weight_logs_dni ON weight_logs(dni);
