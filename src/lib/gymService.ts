import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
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
import { db, handleFirestoreError, OperationType } from './firebase';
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
    const clientRef = doc(db, 'clients', dni);
    const snap = await getDoc(clientRef);

    if (snap.exists()) {
      const client = snap.data() as ClientProfile;

      const [paymentsSnap, routinesSnap, logsSnap] = await Promise.all([
        getDocs(query(collection(db, 'clients', dni, 'payments'), limit(40))),
        getDocs(query(collection(db, 'clients', dni, 'routines'), limit(14))),
        getDocs(query(collection(db, 'clients', dni, 'weightLogs'), limit(250))),
      ]);

      const payments = paymentsSnap.docs
        .map((d) => d.data() as PaymentRecord)
        .sort((a, b) => b.dueDate.localeCompare(a.dueDate));

      const routines = routinesSnap.docs
        .map((d) => d.data() as RoutineDay)
        .sort((a, b) => a.order - b.order);

      const weightLogs = logsSnap.docs.map((d) => d.data() as WeightLog);

      return {
        client,
        payments,
        routines,
        weightLogs,
        mode: 'cloud',
      };
    }
  } catch (error) {
    // Log structured error context and gracefully fall back only for built-in demo DNIs
    console.warn('Firestore lookup unavailable, checking local demo profiles.', error);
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
    const path = `clients/${cleanId}/weightLogs/${payload.id}`;
    try {
      await setDoc(doc(db, 'clients', cleanId, 'weightLogs', payload.id), payload, {
        merge: true,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  } else {
    saveLocalLogs(cleanId, nextLogs);
  }

  return nextLogs;
}

export async function listAllClients(): Promise<ClientProfile[]> {
  const path = 'clients';
  try {
    const q = query(collection(db, path), orderBy('fullName'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ClientProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getClientContact(rawDni: string): Promise<ClientContact | null> {
  const dni = cleanDni(rawDni);
  const path = `clients/${dni}/private/contact`;
  try {
    const snap = await getDoc(doc(db, 'clients', dni, 'private', 'contact'));
    return snap.exists() ? (snap.data() as ClientContact) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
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

  try {
    await setDoc(doc(db, 'clients', dni), payload);
    if (contact) {
      const contactPayload: ClientContact = {
        dni,
        email: (contact.email || '').trim().slice(0, 160),
        phone: (contact.phone || '').trim().slice(0, 40),
        emergencyContact: (contact.emergencyContact || '').trim().slice(0, 120),
        notes: (contact.notes || '').trim().slice(0, 500),
      };
      await setDoc(doc(db, 'clients', dni, 'private', 'contact'), contactPayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `clients/${dni}`);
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

  try {
    await setDoc(doc(db, 'clients', dni, 'payments', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `clients/${dni}/payments/${id}`);
  }
}

export async function removePayment(dniRaw: string, paymentId: string): Promise<void> {
  const dni = cleanDni(dniRaw);
  try {
    await deleteDoc(doc(db, 'clients', dni, 'payments', paymentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `clients/${dni}/payments/${paymentId}`);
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

  try {
    await setDoc(doc(db, 'clients', dni, 'routines', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `clients/${dni}/routines/${id}`);
  }
}

export async function seedDemoDataToFirestore(): Promise<number> {
  const nowIso = new Date().toISOString();
  const batch = writeBatch(db);
  let count = 0;

  for (const client of SEED_CLIENTS) {
    batch.set(doc(db, 'clients', client.dni), { ...client, updatedAt: nowIso });
    count += 1;

    const contact = SEED_CONTACTS.find((c) => c.dni === client.dni);
    if (contact) {
      batch.set(doc(db, 'clients', client.dni, 'private', 'contact'), contact);
      count += 1;
    }

    for (const payment of SEED_PAYMENTS[client.dni] || []) {
      batch.set(doc(db, 'clients', client.dni, 'payments', payment.id), {
        ...payment,
        updatedAt: nowIso,
      });
      count += 1;
    }

    for (const routine of SEED_ROUTINES[client.dni] || []) {
      batch.set(doc(db, 'clients', client.dni, 'routines', routine.id), {
        ...routine,
        updatedAt: nowIso,
      });
      count += 1;
    }

    for (const log of SEED_WEIGHT_LOGS[client.dni] || []) {
      batch.set(doc(db, 'clients', client.dni, 'weightLogs', log.id), {
        ...log,
        updatedAt: nowIso,
      });
      count += 1;
    }
  }

  try {
    await batch.commit();
    return count;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'clients (seed batch)');
  }
}
