import {
  SEED_CLIENTS,
  SEED_CONTACTS,
  SEED_PAYMENTS,
  SEED_ROUTINES,
  SEED_WEIGHT_LOGS,
} from '../data/seedData';
import {
  ClientContact,
  ClientProfile,
  PaymentRecord,
  RoutineDay,
  WeightLog,
} from '../types';
import {
  loadLocalClients,
  loadLocalPaymentsForClient,
  loadLocalRoutinesForClient,
} from './adminStore';
import { cleanDni } from './utils';

export type DataSourceMode = 'cloud' | 'demo';

export interface LoadedClientBundle {
  client: ClientProfile;
  payments: PaymentRecord[];
  routines: RoutineDay[];
  weightLogs: WeightLog[];
  mode: DataSourceMode;
}

const LOCAL_LOGS_PREFIX = 'rtc_demo_logs_';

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

function isJsonResponse(res: Response): boolean {
  const ct = res.headers.get('Content-Type') || '';
  return ct.includes('application/json');
}

export async function checkCloudConnection(): Promise<boolean> {
  try {
    const res = await fetch('/api/health', {
      method: 'GET',
      headers: { Accept: 'application/json' },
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
    SEED_CLIENTS.find((c) => c.dni === dni);
  if (!client) return null;
  const savedLocal = loadLocalLogs(dni);
  const customRoutines = loadLocalRoutinesForClient(dni);
  const customPayments = loadLocalPaymentsForClient(dni);
  return {
    client,
    payments:
      customPayments.length > 0 ? customPayments : [...(SEED_PAYMENTS[dni] || [])],
    routines: customRoutines
      ? customRoutines
      : [...(SEED_ROUTINES[dni] || [])].sort((a, b) => a.order - b.order),
    weightLogs: savedLocal ?? [...(SEED_WEIGHT_LOGS[dni] || [])],
    mode: 'demo',
  };
}

export async function lookupClientByDni(rawDni: string): Promise<LoadedClientBundle | null> {
  const dni = cleanDni(rawDni);
  if (dni.length < 6) return null;

  try {
    const res = await fetch(`/api/clients/${encodeURIComponent(dni)}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });

    if (res.ok && isJsonResponse(res)) {
      const data = (await res.json()) as {
        client: ClientProfile;
        payments: PaymentRecord[];
        routines: RoutineDay[];
        weightLogs: WeightLog[];
      };

      if (data?.client) {
        return {
          client: data.client,
          payments: (data.payments || []).sort((a, b) => b.dueDate.localeCompare(a.dueDate)),
          routines: (data.routines || []).sort((a, b) => a.order - b.order),
          weightLogs: data.weightLogs || [],
          mode: 'cloud',
        };
      }
    }
  } catch (error) {
    console.warn('D1 lookup unavailable, checking local demo profiles.', error);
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
    const idx = allCurrentLogs.findIndex((item) => item.id === payload.id);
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
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error('No se pudo guardar el peso en Cloudflare D1.');
    }
  } else {
    saveLocalLogs(cleanId, nextLogs);
  }

  return nextLogs;
}

export async function listAllClients(): Promise<ClientProfile[]> {
  const res = await fetch('/api/clients', {
    method: 'GET',
    headers: { Accept: 'application/json' },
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
    headers: { Accept: 'application/json' },
  });
  if (!res.ok || !isJsonResponse(res)) return null;
  const data = (await res.json()) as { contact?: ClientContact | null };
  return data.contact ?? null;
}

export async function upsertClient(
  client: ClientProfile,
  contact?: Partial<ClientContact>,
): Promise<void> {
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
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client: payload, contact: contactPayload }),
  });
  if (!res.ok) {
    throw new Error('No se pudo guardar el alumno en Cloudflare D1.');
  }
}

export async function upsertPayment(dniRaw: string, payment: PaymentRecord): Promise<void> {
  const dni = cleanDni(dniRaw);
  const id = payment.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const payload: PaymentRecord = {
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
    updatedAt: new Date().toISOString(),
  };

  const res = await fetch(`/api/clients/${encodeURIComponent(dni)}/payments`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error('No se pudo guardar el pago en Cloudflare D1.');
  }
}

export async function removePayment(dniRaw: string, paymentId: string): Promise<void> {
  const dni = cleanDni(dniRaw);
  const res = await fetch(
    `/api/clients/${encodeURIComponent(dni)}/payments?id=${encodeURIComponent(paymentId)}`,
    { method: 'DELETE' },
  );
  if (!res.ok) {
    throw new Error('No se pudo eliminar el pago en Cloudflare D1.');
  }
}

export async function upsertRoutineDay(dniRaw: string, routine: RoutineDay): Promise<void> {
  const dni = cleanDni(dniRaw);
  const id = routine.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const payload: RoutineDay = {
    id,
    dni,
    dayCode: routine.dayCode.slice(0, 10),
    title: routine.title.slice(0, 80),
    focus: (routine.focus || '').slice(0, 120),
    order: Number(routine.order) || 1,
    planLabel: (routine.planLabel || '').slice(0, 80),
    blocks: routine.blocks.slice(0, 10),
    updatedAt: new Date().toISOString(),
  };

  const res = await fetch(`/api/clients/${encodeURIComponent(dni)}/routines`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error('No se pudo guardar la rutina en Cloudflare D1.');
  }
}

export async function seedDemoDataToD1(): Promise<number> {
  const payments: PaymentRecord[] = [];
  const routines: RoutineDay[] = [];
  const weightLogs: WeightLog[] = [];

  for (const c of SEED_CLIENTS) {
    payments.push(...(SEED_PAYMENTS[c.dni] || []));
    routines.push(...(SEED_ROUTINES[c.dni] || []));
    weightLogs.push(...(SEED_WEIGHT_LOGS[c.dni] || []));
  }

  const res = await fetch('/api/seed', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      clients: SEED_CLIENTS,
      contacts: SEED_CONTACTS,
      payments,
      routines,
      weightLogs,
    }),
  });

  if (!res.ok || !isJsonResponse(res)) {
    throw new Error('No se pudieron subir los datos de ejemplo a Cloudflare D1.');
  }
  const data = (await res.json()) as { count?: number };
  return Number(data.count) || 0;
}
