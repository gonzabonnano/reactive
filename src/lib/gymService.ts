import {
  buildDedupedDecemberBundle,
  DECEMBER_MONTH_KEY,
} from '../data/decemberRosterImport';
import {
  LEGACY_DEMO_CLIENTS,
  SEED_ATTENDANCE_LOGS,
  SEED_CLIENTS,
  SEED_CONTACTS,
  SEED_PAYMENTS,
  SEED_ROUTINES,
  SEED_WEIGHT_LOGS,
} from '../data/seedData';
import {
  AttendanceRecord,
  AttendanceSource,
  CheckInFeedItem,
  CheckInResult,
  ClientContact,
  ClientProfile,
  MonthlyLedger,
  PaymentRecord,
  PaymentStatus,
  PlanCoverSheet,
  RoutineDay,
  SavedPlanRecord,
  WeightLog,
} from '../types';
import {
  buildInitialMonthlyLedger,
  loadClientPhones,
  loadLocalClients,
  saveLocalClientsBatch,
} from './adminStore';
import {
  calculateWeeklyStreak,
  countRoutinesInYear,
  formatLocalTimeHHMM,
  parseLocalDate,
  parseMemberQrPayload,
  toLocalIsoDate,
} from './attendanceUtils';
import { resolveEffectiveClientBilling } from './paymentRules';
import { cleanDni } from './utils';

export type DataSourceMode = 'cloud' | 'demo';

export interface LoadedClientBundle {
  client: ClientProfile;
  payments: PaymentRecord[];
  routines: RoutineDay[];
  weightLogs: WeightLog[];
  attendanceLogs: AttendanceRecord[];
  plans?: SavedPlanRecord[];
  cover?: PlanCoverSheet | null;
  mode: DataSourceMode;
}

const LOCAL_LOGS_PREFIX = 'rtc_demo_logs_';
const LOCAL_ATTENDANCE_PREFIX = 'rtc_demo_attendance_';

function loadLocalLogs(dni: string): WeightLog[] | null {
  try {
    const raw = localStorage.getItem(`${LOCAL_LOGS_PREFIX}${dni}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function saveLocalLogs(dni: string, logs: WeightLog[]): void {
  try {
    localStorage.setItem(`${LOCAL_LOGS_PREFIX}${dni}`, JSON.stringify(logs));
  } catch {
    // Ignore storage quota errors in restricted frames
  }
}

function loadLocalAttendance(dni: string): AttendanceRecord[] | null {
  try {
    const raw = localStorage.getItem(`${LOCAL_ATTENDANCE_PREFIX}${dni}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function saveLocalAttendance(dni: string, logs: AttendanceRecord[]): void {
  try {
    localStorage.setItem(`${LOCAL_ATTENDANCE_PREFIX}${dni}`, JSON.stringify(logs));
  } catch {
    // Ignore storage quota errors
  }
}

function isJsonResponse(res: Response): boolean {
  const ct = res.headers.get('Content-Type') || '';
  return ct.includes('application/json');
}

async function readErrorMessage(res: Response, fallback: string): Promise<string> {
  if (!isJsonResponse(res)) return fallback;
  try {
    const data = (await res.json()) as { error?: string };
    return data.error || fallback;
  } catch {
    return fallback;
  }
}

export async function checkCloudConnection(): Promise<boolean> {
  try {
    const res = await fetch('/api/health', {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        'Cache-Control': 'no-store',
      },
    });
    if (!res.ok || !isJsonResponse(res)) return false;
    const body = (await res.json()) as { ok?: boolean };
    return Boolean(body.ok);
  } catch {
    return false;
  }
}

export function getDemoClientBundle(rawDni: string): LoadedClientBundle | null {
  const dni = cleanDni(rawDni);
  const allLocalClients = loadLocalClients();
  const client =
    allLocalClients.find((c) => c.dni === dni) ||
    SEED_CLIENTS.find((c) => c.dni === dni) ||
    LEGACY_DEMO_CLIENTS.find((c) => c.dni === dni);
  if (!client) return null;
  const savedLocal = loadLocalLogs(dni);
  const savedAttendance = loadLocalAttendance(dni);
  const payments = [...(SEED_PAYMENTS[dni] || [])];
  const now = new Date();
  const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const currentLedger = buildInitialMonthlyLedger(
    currentMonthKey,
    currentMonthKey,
    allLocalClients.length > 0 ? allLocalClients : SEED_CLIENTS,
    { referenceDate: now },
  );
  const effectiveClient = resolveEffectiveClientBilling(client, currentLedger, payments, now);

  return {
    client: effectiveClient,
    payments,
    routines: [...(SEED_ROUTINES[dni] || [])].sort((a, b) => a.order - b.order),
    weightLogs: savedLocal ?? [...(SEED_WEIGHT_LOGS[dni] || [])],
    attendanceLogs: savedAttendance ?? [...(SEED_ATTENDANCE_LOGS[dni] || [])],
    mode: 'demo',
  };
}

export async function lookupClientByDni(rawDni: string): Promise<LoadedClientBundle | null> {
  const dni = cleanDni(rawDni);
  if (dni.length < 6) return null;

  try {
    const res = await fetch(`/api/clients/${encodeURIComponent(dni)}`, {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        'Cache-Control': 'no-store',
      },
    });

    if (res.ok && isJsonResponse(res)) {
      const data = (await res.json()) as {
        client: ClientProfile;
        payments: PaymentRecord[];
        routines: RoutineDay[];
        weightLogs: WeightLog[];
        attendanceLogs?: AttendanceRecord[];
        plans?: SavedPlanRecord[];
        cover?: PlanCoverSheet | null;
      };

      if (data?.client) {
        return {
          client: data.client,
          payments: (data.payments || []).sort((a, b) => b.dueDate.localeCompare(a.dueDate)),
          routines: (data.routines || []).sort((a, b) => a.order - b.order),
          weightLogs: data.weightLogs || [],
          attendanceLogs: data.attendanceLogs || [],
          plans: data.plans,
          cover: data.cover ?? null,
          mode: 'cloud',
        };
      }
    }
  } catch (error) {
    console.warn('D1 lookup unavailable, checking seed profiles.', error);
  }

  return getDemoClientBundle(dni);
}

export async function saveWeightLog(
  dni: string,
  log: WeightLog,
  allCurrentLogs: WeightLog[],
  mode: DataSourceMode,
): Promise<WeightLog[]> {
  const cleanId = cleanDni(dni);
  const nowIso = new Date().toISOString();
  const payload: WeightLog = {
    id: log.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128),
    dni: cleanId,
    exerciseKey: log.exerciseKey.slice(0, 80),
    exerciseName: log.exerciseName.slice(0, 160),
    dayCode: log.dayCode.slice(0, 10),
    weekLabel: log.weekLabel.slice(0, 30),
    kg1: (log.kg1 || '').slice(0, 12),
    kg2: (log.kg2 || '').slice(0, 12),
    kg3: (log.kg3 || '').slice(0, 12),
    kg4: (log.kg4 || '').slice(0, 12),
    completed: Boolean(log.completed),
    rpe: (log.rpe || '').slice(0, 8),
    notes: (log.notes || '').slice(0, 240),
    recordedAt: (log.recordedAt || nowIso.split('T')[0]).slice(0, 30),
    updatedAt: nowIso,
  };

  const nextLogs = (() => {
    const idx = allCurrentLogs.findIndex(
      (item) =>
        item.id === payload.id ||
        (item.dayCode === payload.dayCode &&
          item.exerciseKey === payload.exerciseKey &&
          item.weekLabel === payload.weekLabel),
    );
    if (idx >= 0) {
      const copy = [...allCurrentLogs];
      copy[idx] = payload;
      return copy;
    }
    return [...allCurrentLogs, payload];
  })();

  if (mode === 'cloud') {
    const res = await fetch(`/api/clients/${encodeURIComponent(cleanId)}/weight-logs`, {
      method: 'PUT',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(await readErrorMessage(res, 'No se pudo guardar el peso en Cloudflare D1.'));
    }
  } else {
    saveLocalLogs(cleanId, nextLogs);
  }

  return nextLogs;
}

export async function upsertAttendanceLog(
  rawDni: string,
  entry: {
    date: string;
    dayCode?: string;
    dayTitle?: string;
    note?: string;
    source?: AttendanceSource;
  },
  currentLogs: AttendanceRecord[],
  mode: DataSourceMode,
): Promise<AttendanceRecord[]> {
  const dni = cleanDni(rawDni);
  const nowIso = new Date().toISOString();
  const payload: AttendanceRecord = {
    id: `${dni}_${entry.date}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128),
    dni,
    date: entry.date,
    dayCode: entry.dayCode ? entry.dayCode.slice(0, 12) : undefined,
    dayTitle: entry.dayTitle ? entry.dayTitle.slice(0, 60) : undefined,
    note: entry.note ? entry.note.slice(0, 200) : undefined,
    source: entry.source || 'manual',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const nextLocal = (() => {
    const filtered = currentLogs.filter((l) => l.date !== payload.date);
    return [payload, ...filtered].sort((a, b) => b.date.localeCompare(a.date));
  })();

  if (mode === 'cloud') {
    const res = await fetch(`/api/clients/${encodeURIComponent(dni)}/attendance`, {
      method: 'PUT',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(await readErrorMessage(res, 'No se pudo registrar la asistencia en D1.'));
    }
    if (isJsonResponse(res)) {
      const data = (await res.json()) as { attendanceLogs?: AttendanceRecord[] };
      if (Array.isArray(data.attendanceLogs)) {
        return data.attendanceLogs;
      }
    }
  } else {
    saveLocalAttendance(dni, nextLocal);
  }

  return nextLocal;
}

export async function deleteAttendanceLog(
  rawDni: string,
  date: string,
  currentLogs: AttendanceRecord[],
  mode: DataSourceMode,
): Promise<AttendanceRecord[]> {
  const dni = cleanDni(rawDni);
  const nextLocal = currentLogs.filter((l) => l.date !== date);

  if (mode === 'cloud') {
    const res = await fetch(
      `/api/clients/${encodeURIComponent(dni)}/attendance?date=${encodeURIComponent(date)}`,
      {
        method: 'DELETE',
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
          'Cache-Control': 'no-store',
        },
      },
    );
    if (!res.ok) {
      throw new Error(await readErrorMessage(res, 'No se pudo eliminar la asistencia en D1.'));
    }
    if (isJsonResponse(res)) {
      const data = (await res.json()) as { attendanceLogs?: AttendanceRecord[] };
      if (Array.isArray(data.attendanceLogs)) {
        return data.attendanceLogs;
      }
    }
  } else {
    saveLocalAttendance(dni, nextLocal);
  }

  return nextLocal;
}

export async function clearClientWeightLogs(rawDni: string): Promise<void> {
  const dni = cleanDni(rawDni);
  if (!dni) return;
  saveLocalLogs(dni, []);
  if (dni.length < 6) return;
  try {
    await fetch(`/api/clients/${encodeURIComponent(dni)}/weight-logs`, {
      method: 'DELETE',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    // Local cache is already cleared when offline or in demo mode
  }
}

export async function listAllClients(): Promise<ClientProfile[]> {
  const res = await fetch('/api/clients', {
    method: 'GET',
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      'Cache-Control': 'no-store',
    },
  });
  if (!res.ok || !isJsonResponse(res)) {
    throw new Error('No se pudo listar alumnos desde D1.');
  }
  const data = (await res.json()) as { clients?: ClientProfile[] };
  return Array.isArray(data.clients) ? data.clients : [];
}

export async function getClientContact(rawDni: string): Promise<ClientContact | null> {
  const dni = cleanDni(rawDni);
  const res = await fetch(`/api/clients/${encodeURIComponent(dni)}/contact`, {
    method: 'GET',
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      'Cache-Control': 'no-store',
    },
  });
  if (!res.ok || !isJsonResponse(res)) return null;
  const data = (await res.json()) as { contact?: ClientContact | null };
  return data.contact ?? null;
}

export async function upsertClient(
  client: ClientProfile,
  contact?: Partial<ClientContact>,
): Promise<boolean> {
  const dni = cleanDni(client.dni);
  const nowIso = new Date().toISOString();
  const payload: ClientProfile = {
    dni,
    fullName: client.fullName.trim().slice(0, 120),
    planName: client.planName.trim().slice(0, 80),
    planNumber: Number.isFinite(client.planNumber) ? client.planNumber : 1,
    cycleLabel: (client.cycleLabel || '').trim().slice(0, 60),
    objective: (client.objective || '').trim().slice(0, 200),
    coachName: (client.coachName || 'Gonza Bonnano').trim().slice(0, 80),
    active: Boolean(client.active),
    monthlyFee: Math.max(0, Number(client.monthlyFee) || 0),
    currency: client.currency === 'USD' ? 'USD' : 'ARS',
    dueDay: Math.min(31, Math.max(1, Math.round(client.dueDay || 10))),
    nextDueDate: client.nextDueDate.slice(0, 20),
    paymentStatus: client.paymentStatus,
    updatedAt: nowIso,
  };

  const contactPayload: ClientContact | undefined = contact
    ? {
        dni,
        email: (contact.email || '').trim().slice(0, 160),
        phone: (contact.phone || '').trim().slice(0, 40),
        emergencyContact: (contact.emergencyContact || '').trim().slice(0, 120),
        notes: (contact.notes || '').trim().slice(0, 500),
      }
    : undefined;

  const res = await fetch(`/api/clients/${encodeURIComponent(dni)}`, {
    method: 'PUT',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
    body: JSON.stringify({ client: payload, contact: contactPayload }),
  });
  if (!isJsonResponse(res)) return false;
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'No se pudo guardar el alumno en Cloudflare D1.'));
  }
  return true;
}

export async function fetchPaymentsFromD1(dniRaw?: string): Promise<PaymentRecord[]> {
  const endpoint = dniRaw
    ? `/api/pagos?dni=${encodeURIComponent(cleanDni(dniRaw))}`
    : '/api/pagos';
  const res = await fetch(endpoint, {
    method: 'GET',
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      'Cache-Control': 'no-store',
    },
  });
  if (!res.ok || !isJsonResponse(res)) {
    throw new Error('No se pudieron consultar los pagos en Cloudflare D1.');
  }
  const data = (await res.json()) as { pagos?: PaymentRecord[]; payments?: PaymentRecord[] };
  return Array.isArray(data.pagos)
    ? data.pagos
    : Array.isArray(data.payments)
    ? data.payments
    : [];
}

export async function upsertPayment(
  dniRaw: string,
  payment: PaymentRecord,
  clientPaymentStatus?: PaymentStatus,
  methodType: 'POST' | 'PUT' = 'PUT',
  clientActive?: boolean,
): Promise<boolean> {
  const dni = cleanDni(dniRaw);
  const id = payment.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const payload = {
    id,
    dni,
    period: payment.period.trim().slice(0, 40),
    amount: Math.max(0, Number(payment.amount) || 0),
    currency: payment.currency === 'USD' ? 'USD' : 'ARS',
    dueDate: payment.dueDate.slice(0, 20),
    paidDate: (payment.paidDate || '').slice(0, 20),
    status: payment.status,
    method: (payment.method || '').slice(0, 40),
    receiptNote: (payment.receiptNote || '').slice(0, 200),
    clientPaymentStatus,
    ...(typeof clientActive === 'boolean' ? { clientActive } : {}),
    updatedAt: new Date().toISOString(),
  };

  const res = await fetch('/api/pagos', {
    method: methodType,
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
    body: JSON.stringify(payload),
  });
  if (!isJsonResponse(res)) return false;
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'No se pudo guardar el pago en Cloudflare D1.'));
  }
  return true;
}

export async function removePayment(dniRaw: string, paymentId: string): Promise<void> {
  const dni = cleanDni(dniRaw);
  const res = await fetch(
    `/api/pagos?dni=${encodeURIComponent(dni)}&id=${encodeURIComponent(paymentId)}`,
    {
      method: 'DELETE',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        'Cache-Control': 'no-store',
      },
    },
  );
  if (isJsonResponse(res) && !res.ok) {
    throw new Error(await readErrorMessage(res, 'No se pudo eliminar el pago en Cloudflare D1.'));
  }
}

export async function saveClientRoutineDaysToD1(
  dniRaw: string,
  days: RoutineDay[],
  clientHint?: ClientProfile,
  resetWeights = false,
): Promise<boolean> {
  const dni = cleanDni(dniRaw);
  if (resetWeights) {
    saveLocalLogs(dni, []);
  }
  const sanitizedDays = days.map((routine, idx) => {
    const dayCode = routine.dayCode.slice(0, 10);
    return {
      ...routine,
      id: `day_${dni}_${dayCode.replace(/[^a-zA-Z0-9_-]/g, '_') || idx + 1}`,
      dni,
      dayCode,
      title: routine.title.slice(0, 80),
      focus: (routine.focus || '').slice(0, 120),
      order: Number(routine.order) || idx + 1,
      planLabel: (routine.planLabel || '').slice(0, 80),
      blocks: routine.blocks.slice(0, 12),
      updatedAt: new Date().toISOString(),
    };
  });

  const res = await fetch(`/api/clients/${encodeURIComponent(dni)}/routines`, {
    method: 'PUT',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
    body: JSON.stringify({ days: sanitizedDays, client: clientHint, resetWeights }),
  });
  if (!isJsonResponse(res)) return false;
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'No se pudo guardar la rutina en Cloudflare D1.'));
  }
  return true;
}

export async function upsertRoutineDay(dniRaw: string, routine: RoutineDay): Promise<void> {
  const dni = cleanDni(dniRaw);
  const dayCode = routine.dayCode.slice(0, 10);
  const id = `day_${dni}_${dayCode.replace(/[^a-zA-Z0-9_-]/g, '_') || 'A'}`;
  const payload: RoutineDay = {
    id,
    dni,
    dayCode,
    title: routine.title.slice(0, 80),
    focus: (routine.focus || '').slice(0, 120),
    order: Number(routine.order) || 1,
    planLabel: (routine.planLabel || '').slice(0, 80),
    blocks: routine.blocks.slice(0, 12),
    updatedAt: new Date().toISOString(),
  };

  const res = await fetch(`/api/clients/${encodeURIComponent(dni)}/routines`, {
    method: 'PUT',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
    body: JSON.stringify(payload),
  });
  if (isJsonResponse(res) && !res.ok) {
    throw new Error(await readErrorMessage(res, 'No se pudo guardar la rutina en Cloudflare D1.'));
  }
}

export async function fetchClientPlansFromD1(rawDni: string): Promise<SavedPlanRecord[] | null> {
  const dni = cleanDni(rawDni);
  if (dni.length < 6) return null;
  try {
    const res = await fetch(`/api/clients/${encodeURIComponent(dni)}/plans`, {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        'Cache-Control': 'no-store',
      },
    });
    if (!res.ok || !isJsonResponse(res)) return null;
    const data = (await res.json()) as { plans?: SavedPlanRecord[] };
    return Array.isArray(data.plans) ? data.plans : null;
  } catch {
    return null;
  }
}

export async function saveClientPlanToD1(
  rawDni: string,
  plan: SavedPlanRecord,
  makeActive: boolean,
  clientHint?: ClientProfile,
  resetWeights = false,
): Promise<SavedPlanRecord[] | null> {
  const dni = cleanDni(rawDni);
  if (resetWeights) {
    saveLocalLogs(dni, []);
  }
  const res = await fetch(`/api/clients/${encodeURIComponent(dni)}/plans`, {
    method: 'PUT',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
    body: JSON.stringify({ plan, makeActive, client: clientHint, resetWeights }),
  });
  if (!isJsonResponse(res)) return null;
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'No se pudo guardar la planificación en D1.'));
  }
  const data = (await res.json()) as { plans?: SavedPlanRecord[] };
  return Array.isArray(data.plans) ? data.plans : null;
}

export async function activateClientPlanInD1(
  rawDni: string,
  planId: string,
  resetWeights = false,
): Promise<SavedPlanRecord[] | null> {
  const dni = cleanDni(rawDni);
  if (resetWeights) {
    saveLocalLogs(dni, []);
  }
  const res = await fetch(`/api/clients/${encodeURIComponent(dni)}/plans`, {
    method: 'PUT',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
    body: JSON.stringify({ activatePlanId: planId, resetWeights }),
  });
  if (!isJsonResponse(res)) return null;
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'No se pudo activar la planificación en D1.'));
  }
  const data = (await res.json()) as { plans?: SavedPlanRecord[] };
  return Array.isArray(data.plans) ? data.plans : null;
}

export async function deleteClientPlanInD1(
  rawDni: string,
  planId: string,
): Promise<SavedPlanRecord[] | null> {
  const dni = cleanDni(rawDni);
  const res = await fetch(
    `/api/clients/${encodeURIComponent(dni)}/plans?id=${encodeURIComponent(planId)}`,
    {
      method: 'DELETE',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        'Cache-Control': 'no-store',
      },
    },
  );
  if (!isJsonResponse(res)) return null;
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'No se pudo eliminar la planificación en D1.'));
  }
  const data = (await res.json()) as { plans?: SavedPlanRecord[] };
  return Array.isArray(data.plans) ? data.plans : null;
}

export async function fetchMonthlyLedgerFromD1(
  monthKey: string,
): Promise<MonthlyLedger | null> {
  try {
    const res = await fetch(`/api/pagos?monthKey=${encodeURIComponent(monthKey)}`, {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        'Cache-Control': 'no-store',
      },
    });
    if (!res.ok || !isJsonResponse(res)) return null;
    const data = (await res.json()) as { ledger?: MonthlyLedger | null };
    return data.ledger ?? null;
  } catch {
    return null;
  }
}

export async function saveMonthlyLedgerToD1(
  ledger: MonthlyLedger,
  methodType: 'POST' | 'PUT' = 'PUT',
): Promise<boolean> {
  const res = await fetch('/api/pagos', {
    method: methodType,
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
    body: JSON.stringify({
      monthKey: ledger.monthKey,
      monthLabel: ledger.monthLabel,
      entries: ledger.entries,
      expenses: ledger.expenses,
      excludedDnis: ledger.excludedDnis || [],
    }),
  });
  if (!isJsonResponse(res)) return false;
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'No se pudo guardar la caja mensual en D1.'));
  }
  return true;
}

export async function deleteMonthlyExpenseFromD1(
  monthKey: string,
  expenseId: string,
): Promise<MonthlyLedger | null> {
  const res = await fetch(
    `/api/pagos?monthKey=${encodeURIComponent(monthKey)}&expenseId=${encodeURIComponent(expenseId)}`,
    {
      method: 'DELETE',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        'Cache-Control': 'no-store',
      },
    },
  );
  if (!isJsonResponse(res)) return null;
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'No se pudo eliminar el gasto en D1.'));
  }
  const data = (await res.json()) as { ledger?: MonthlyLedger | null };
  return data.ledger ?? null;
}

export async function seedDemoDataToD1(): Promise<number> {
  const payments: PaymentRecord[] = [];
  const routines: RoutineDay[] = [];
  const weightLogs: WeightLog[] = [];
  const attendanceLogs: AttendanceRecord[] = [];

  for (const c of SEED_CLIENTS) {
    payments.push(...(SEED_PAYMENTS[c.dni] || []));
    routines.push(...(SEED_ROUTINES[c.dni] || []));
    weightLogs.push(...(SEED_WEIGHT_LOGS[c.dni] || []));
    attendanceLogs.push(...(SEED_ATTENDANCE_LOGS[c.dni] || []));
  }

  const res = await fetch('/api/seed', {
    method: 'POST',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
    body: JSON.stringify({
      clients: SEED_CLIENTS,
      contacts: SEED_CONTACTS,
      payments,
      routines,
      weightLogs,
      attendanceLogs,
    }),
  });

  if (!res.ok || !isJsonResponse(res)) {
    throw new Error('No se pudieron subir los datos de ejemplo a Cloudflare D1.');
  }
  const data = (await res.json()) as { count?: number };
  return Number(data.count) || 0;
}

export const DECEMBER_ROSTER_SYNC_FLAG = 'rtc_dec2026_roster_synced_v2';

export interface DecemberRosterSyncResult {
  totalProfiles: number;
  matchedExisting: number;
  createdNew: number;
  cloudSynced: boolean;
  ledger: MonthlyLedger;
}

export async function syncDecemberRosterToD1AndLocal(
  existingClientsHint?: ClientProfile[],
): Promise<DecemberRosterSyncResult> {
  let cloudClients: ClientProfile[] = [];
  let cloudAvailable = false;
  try {
    cloudClients = await listAllClients();
    cloudAvailable = true;
  } catch {
    cloudClients = existingClientsHint || loadLocalClients();
  }

  const existingLedger = cloudAvailable
    ? await fetchMonthlyLedgerFromD1(DECEMBER_MONTH_KEY).catch(() => null)
    : null;

  const mergedSource = new Map<string, ClientProfile>();
  for (const c of loadLocalClients()) mergedSource.set(c.dni, c);
  for (const c of cloudClients) mergedSource.set(c.dni, c);

  const bundle = buildDedupedDecemberBundle(
    Array.from(mergedSource.values()),
    existingLedger,
    loadClientPhones(),
  );

  saveLocalClientsBatch(bundle.clients);

  let cloudSynced = false;
  if (cloudAvailable) {
    const res = await fetch('/api/seed', {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
      },
      body: JSON.stringify({
        clients: bundle.clients,
        contacts: bundle.contacts,
        payments: bundle.payments,
        monthlyLedgers: [
          {
            monthKey: bundle.ledger.monthKey,
            monthLabel: bundle.ledger.monthLabel,
            entries: bundle.ledger.entries,
            expenses: bundle.ledger.expenses,
          },
        ],
      }),
    });

    if (!res.ok || !isJsonResponse(res)) {
      throw new Error('No se pudo sincronizar el padrón de Diciembre en Cloudflare D1.');
    }

    // Remove legacy sample December payment ID for Martina Kirchner so December never duplicates
    await removePayment('40123456', 'pay_2026_12').catch(() => undefined);
    cloudSynced = true;
  }

  try {
    localStorage.setItem(DECEMBER_ROSTER_SYNC_FLAG, 'done');
  } catch {
    // Ignore storage errors
  }

  return {
    totalProfiles: bundle.clients.length,
    matchedExisting: bundle.matchedExistingCount,
    createdNew: bundle.createdNewCount,
    cloudSynced,
    ledger: bundle.ledger,
  };
}

export async function fetchClientAttendanceLogs(
  rawDni: string,
  mode: DataSourceMode,
): Promise<AttendanceRecord[] | null> {
  const dni = cleanDni(rawDni);
  if (!dni) return null;
  if (mode !== 'cloud') {
    return loadLocalAttendance(dni);
  }
  try {
    const res = await fetch(`/api/clients/${encodeURIComponent(dni)}/attendance`, {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        'Cache-Control': 'no-store',
      },
    });
    if (!res.ok || !isJsonResponse(res)) return null;
    const data = (await res.json()) as { attendanceLogs?: AttendanceRecord[] };
    return Array.isArray(data.attendanceLogs) ? data.attendanceLogs : null;
  } catch {
    return null;
  }
}

export async function fetchTodayCheckIns(dateIso: string): Promise<CheckInFeedItem[]> {
  try {
    const res = await fetch(`/api/checkin?date=${encodeURIComponent(dateIso)}`, {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        'Cache-Control': 'no-store',
      },
    });
    if (res.ok && isJsonResponse(res)) {
      const data = (await res.json()) as { checkIns?: CheckInFeedItem[] };
      if (Array.isArray(data.checkIns)) return data.checkIns;
    }
  } catch {
    // Fallback to localStorage check-ins below when API is unavailable
  }

  // Demo / offline fallback from local storage
  const localClients = loadLocalClients();
  const pool = localClients.length > 0 ? localClients : SEED_CLIENTS;
  const items: CheckInFeedItem[] = [];
  for (const c of pool) {
    const logs = loadLocalAttendance(c.dni) ?? [];
    const hit = logs.find((l) => l.date === dateIso);
    if (!hit) continue;
    items.push({
      id: hit.id,
      fullName: c.fullName,
      avatarUrl: c.avatarUrl || null,
      time: hit.note && /^\d{2}:\d{2}$/.test(hit.note) ? hit.note : formatLocalTimeHHMM(new Date(hit.createdAt)),
      source: hit.source === 'dni' ? 'dni' : 'qr',
      paymentStatus: c.paymentStatus,
    });
  }
  return items.sort((a, b) => b.time.localeCompare(a.time)).slice(0, 50);
}

export async function performMemberCheckIn(
  rawValue: string,
  method: 'qr' | 'dni',
): Promise<CheckInResult> {
  const parsedDni = parseMemberQrPayload(rawValue);
  if (!parsedDni) {
    throw new Error('Código QR o DNI inválido. Verificá los dígitos e intentá de nuevo.');
  }

  const now = new Date();
  const dateIso = toLocalIsoDate(now);
  const timeHHMM = formatLocalTimeHHMM(now);

  let serverResponded = false;
  try {
    const res = await fetch('/api/checkin', {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'Cache-Control': 'no-store',
      },
      body: JSON.stringify({
        ...(method === 'qr' ? { qrCode: rawValue } : { dni: parsedDni }),
        source: method,
        date: dateIso,
        time: timeHHMM,
      }),
    });

    if (isJsonResponse(res)) {
      serverResponded = true;
      const body = (await res.json()) as Partial<CheckInResult> & { error?: string };
      if (!res.ok) {
        throw new Error(body.error || 'No se pudo registrar el check-in.');
      }
      if (body.ok && body.member && body.checkIn && body.stats) {
        return body as CheckInResult;
      }
    }
  } catch (err) {
    if (serverResponded) {
      throw err;
    }
    // Otherwise fall through to local demo storage
  }

  const localPool = loadLocalClients();
  const pool = localPool.length > 0 ? localPool : [...SEED_CLIENTS, ...LEGACY_DEMO_CLIENTS];
  const matched = pool.find((c) => cleanDni(c.dni) === parsedDni);
  if (!matched) {
    throw new Error('No encontramos un socio activo con ese QR o DNI.');
  }

  const existingLogs = loadLocalAttendance(matched.dni) ?? [];
  const already = existingLogs.find((l) => l.date === dateIso);
  let updatedLogs: AttendanceRecord[] = existingLogs;

  if (!already) {
    const newRecord: AttendanceRecord = {
      id: `${matched.dni}_${dateIso}`,
      dni: matched.dni,
      date: dateIso,
      dayTitle: method === 'qr' ? 'Check-in QR' : 'Check-in DNI',
      note: timeHHMM,
      source: method,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
    updatedLogs = [newRecord, ...existingLogs].sort((a, b) => b.date.localeCompare(a.date));
    saveLocalAttendance(matched.dni, updatedLogs);
  }

  const refDate = parseLocalDate(dateIso);
  return {
    ok: true,
    alreadyCheckedIn: Boolean(already),
    member: {
      fullName: matched.fullName,
      avatarUrl: matched.avatarUrl || null,
      paymentStatus: matched.paymentStatus,
      nextDueDate: matched.nextDueDate,
      active: matched.active,
    },
    checkIn: {
      date: dateIso,
      time:
        already?.note && /^\d{2}:\d{2}$/.test(already.note) ? already.note : timeHHMM,
      source: already ? (already.source === 'dni' ? 'dni' : 'qr') : method,
    },
    stats: {
      weeklyStreak: calculateWeeklyStreak(updatedLogs, refDate),
      routinesThisYear: countRoutinesInYear(updatedLogs, refDate.getFullYear()),
      totalRoutines: updatedLogs.length,
    },
  };
}


