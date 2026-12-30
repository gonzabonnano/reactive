import {
  CashflowStatus,
  ClientProfile,
  MonthlyLedger,
  MonthlyLedgerEntry,
  PaymentRecord,
  PaymentStatus,
} from '../types';

export function clampDayInMonth(year: number, month1To12: number, dueDay: number): number {
  const daysInMonth = new Date(year, month1To12, 0).getDate();
  return Math.max(1, Math.min(daysInMonth, Math.round(dueDay || 10)));
}

export function makeMonthDueDateIso(year: number, month1To12: number, dueDay: number): string {
  const clamped = clampDayInMonth(year, month1To12, dueDay);
  return `${year}-${String(month1To12).padStart(2, '0')}-${String(clamped).padStart(2, '0')}`;
}

export function addOneMonthDueDateIso(year: number, month1To12: number, dueDay: number): string {
  const nextY = month1To12 === 12 ? year + 1 : year;
  const nextM = month1To12 === 12 ? 1 : month1To12 + 1;
  return makeMonthDueDateIso(nextY, nextM, dueDay);
}

export function daysBetweenIsoDates(targetIso: string, referenceDate = new Date()): number {
  const parts = targetIso.split('T')[0].split('-');
  if (parts.length !== 3) return 0;
  const target = new Date(
    Number(parts[0]),
    Number(parts[1]) - 1,
    Number(parts[2]),
    12,
    0,
    0,
  );
  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    12,
    0,
    0,
  );
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function shouldAutoMarkDebe(
  monthKey: string,
  dueDay: number,
  referenceDate = new Date(),
): boolean {
  const [yStr, mStr] = monthKey.split('-');
  const y = parseInt(yStr || '2026', 10);
  const m = parseInt(mStr || '12', 10);
  const currY = referenceDate.getFullYear();
  const currM = referenceDate.getMonth() + 1;
  const currD = referenceDate.getDate();

  if (y < currY) return true;
  if (y > currY) return false;
  if (m < currM) return true;
  if (m > currM) return false;
  return currD >= clampDayInMonth(y, m, dueDay);
}

/**
 * Transitions un-paid, untouched `PENDIENTE` entries to `DEBE` once their due date
 * arrives (or passes), while leaving `PAGO`, `SUSPENDE`, and manually-set entries intact.
 */
export function normalizeLedgerStatusesForDate(
  ledger: MonthlyLedger,
  referenceDate = new Date(),
): MonthlyLedger {
  const excludedSet = new Set(ledger.excludedDnis || []);
  let changed = false;
  const nextEntries: Record<string, MonthlyLedgerEntry> = {};

  for (const [dni, entry] of Object.entries(ledger.entries || {})) {
    if (excludedSet.has(dni)) {
      changed = true;
      continue;
    }
    const totalPaid = (Number(entry.cashAmount) || 0) + (Number(entry.transferAmount) || 0);
    if (
      entry.status === 'PENDIENTE' &&
      !entry.manuallySet &&
      totalPaid <= 0 &&
      shouldAutoMarkDebe(ledger.monthKey, entry.dueDay, referenceDate)
    ) {
      changed = true;
      nextEntries[dni] = {
        ...entry,
        status: 'DEBE',
      };
    } else {
      nextEntries[dni] = entry;
    }
  }

  if (!changed) return ledger;
  return {
    ...ledger,
    entries: nextEntries,
  };
}

export function isClientEntryPaidForMonth(
  dni: string,
  monthKey: string,
  ledger: MonthlyLedger | null | undefined,
  payments: PaymentRecord[] = [],
): CashflowStatus | null {
  const entry = ledger?.entries?.[dni];
  if (entry) {
    const totalPaid = (Number(entry.cashAmount) || 0) + (Number(entry.transferAmount) || 0);
    if (entry.status === 'PAGO' || totalPaid > 0) return 'PAGO';
    return entry.status;
  }

  const paidRecord = payments.find(
    (p) =>
      p.status === 'pagado' &&
      (p.period === monthKey || (p.dueDate && p.dueDate.startsWith(`${monthKey}-`))),
  );
  if (paidRecord) return 'PAGO';
  return null;
}

/**
 * Computes the student-facing `paymentStatus` and `nextDueDate` for a reference date:
 * - While un-paid in the current month (`PENDIENTE` or not yet registered):
 *   - > 5 days before due date -> `'al_dia'` (no early warning)
 *   - 1 to 5 days before due date -> `'por_vencer'` ("Está por vencer")
 *   - on or after due date -> `'vencido'` ("Vencido")
 * - If marked `PAGO` for the current month:
 *   - Next due date advances to next month; shows `'por_vencer'` only within 5 days of it.
 */
export function resolveEffectiveClientBilling(
  client: ClientProfile,
  currentMonthLedger?: MonthlyLedger | null,
  payments: PaymentRecord[] = [],
  referenceDate = new Date(),
): ClientProfile {
  const currY = referenceDate.getFullYear();
  const currM = referenceDate.getMonth() + 1;
  const currentMonthKey = `${currY}-${String(currM).padStart(2, '0')}`;
  const dueDay = Math.max(1, Math.min(31, client.dueDay || 10));
  const currentDueIso = makeMonthDueDateIso(currY, currM, dueDay);
  const nextMonthDueIso = addOneMonthDueDateIso(currY, currM, dueDay);

  const monthStatus = isClientEntryPaidForMonth(
    client.dni,
    currentMonthKey,
    currentMonthLedger,
    payments,
  );

  // Suspended profiles do not accumulate automatic overdue alerts
  if (monthStatus === 'SUSPENDE' || (!client.active && monthStatus !== 'PAGO')) {
    return {
      ...client,
      active: false,
      nextDueDate: currentMonthLedger?.entries?.[client.dni]
        ? currentDueIso
        : client.nextDueDate || currentDueIso,
    };
  }

  // Already paid for the current calendar month -> look ahead to next month's due date
  if (monthStatus === 'PAGO') {
    const daysToNext = daysBetweenIsoDates(nextMonthDueIso, referenceDate);
    let nextStatus: PaymentStatus = 'al_dia';
    if (daysToNext <= 0) {
      nextStatus = 'vencido';
    } else if (daysToNext <= 5) {
      nextStatus = 'por_vencer';
    }
    return {
      ...client,
      nextDueDate: nextMonthDueIso,
      paymentStatus: nextStatus,
    };
  }

  // Explicit DEBE in current month ledger
  if (monthStatus === 'DEBE') {
    return {
      ...client,
      nextDueDate: currentDueIso,
      paymentStatus: 'vencido',
    };
  }

  // Pending current month (either explicit `PENDIENTE` row or newly entered month before ledger exists)
  // Also respect if coach explicitly stored nextDueDate in a future month > currentMonthKey
  const storedMonthKey = (client.nextDueDate || '').slice(0, 7);
  const targetDueIso =
    storedMonthKey > currentMonthKey && monthStatus === null
      ? client.nextDueDate
      : currentDueIso;

  const daysLeft = daysBetweenIsoDates(targetDueIso, referenceDate);
  let effectiveStatus: PaymentStatus = 'al_dia';
  if (daysLeft <= 0) {
    effectiveStatus = 'vencido';
  } else if (daysLeft <= 5) {
    effectiveStatus = 'por_vencer';
  }

  return {
    ...client,
    nextDueDate: targetDueIso,
    paymentStatus: effectiveStatus,
  };
}
