import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  ChevronDown,
  ChevronUp,
  MessageCircle,
  MessageSquarePlus,
  Pencil,
  Plus,
  Search,
  Square,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { isProvisoryDni } from '../data/decemberRosterImport';
import {
  buildInitialMonthlyLedger,
  loadClientPhones,
  mapCashflowStatusToPaymentStatus,
  normalizeLedgerStatusesForDate,
  saveClientPhone,
} from '../lib/adminStore';
import {
  deleteMonthlyExpenseFromD1,
  fetchMonthlyLedgerFromD1,
  saveMonthlyLedgerToD1,
} from '../lib/gymService';
import { SheetImportPreview } from '../lib/googleSheetsSync';
import { formatCurrency } from '../lib/utils';
import {
  CashflowStatus,
  ClientProfile,
  MonthlyLedger,
  MonthlyLedgerEntry,
  PaymentStatus,
} from '../types';
import { GoogleSheetsSyncBar } from './GoogleSheetsSyncBar';
import {
  WhatsAppImportApplyItem,
  WhatsAppImportModal,
} from './WhatsAppImportModal';

interface MonthlyCashflowSheetProps {
  clients: ClientProfile[];
  onSyncClientStatus: (
    dni: string,
    status: PaymentStatus,
    paymentDetails?: {
      amount?: number;
      method?: string;
      periodKey?: string;
      cashflowStatus?: CashflowStatus;
    },
  ) => Promise<void>;
  onUpdateClientBasics: (
    dni: string,
    patch: {
      fullName: string;
      phone: string;
      monthlyFee: number;
      planName: string;
      dueDay: number;
    },
  ) => Promise<void>;
  onOpenClientByDni: (dni: string) => void;
  onToggleNewClient: () => void;
  ledgerRefreshKey?: number;
}

const MONTH_OPTIONS = [
  { key: '2026-12', label: 'DICIEMBRE', num: '12' },
  { key: '2027-01', label: 'ENERO', num: '01' },
  { key: '2027-02', label: 'FEBRERO', num: '02' },
  { key: '2027-03', label: 'MARZO', num: '03' },
  { key: '2027-04', label: 'ABRIL', num: '04' },
  { key: '2027-05', label: 'MAYO', num: '05' },
];

function cleanWhatsAppPhone(raw: string): string {
  return raw.replace(/[^\d]/g, '');
}

function sanitizePhone(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed || /^\+54\s*9\s*11\s*5555-/.test(trimmed)) return '';
  return trimmed;
}

const CASHFLOW_MONTH_KEY = 'rtc_cashflow_month_idx_v1';

export const MonthlyCashflowSheet: React.FC<MonthlyCashflowSheetProps> = ({
  clients,
  onSyncClientStatus,
  onUpdateClientBasics,
  onOpenClientByDni,
  onToggleNewClient,
  ledgerRefreshKey = 0,
}) => {
  const [monthIdx, setMonthIdx] = useState<number>(() => {
    try {
      const idx = Number(sessionStorage.getItem(CASHFLOW_MONTH_KEY));
      if (Number.isInteger(idx) && idx >= 0 && idx < MONTH_OPTIONS.length) return idx;
    } catch {
      // Ignore
    }
    return 0;
  });
  const activeMonth = MONTH_OPTIONS[monthIdx];

  useEffect(() => {
    try {
      sessionStorage.setItem(CASHFLOW_MONTH_KEY, String(monthIdx));
    } catch {
      // Ignore
    }
  }, [monthIdx]);

  const [ledger, setLedger] = useState<MonthlyLedger>(() =>
    buildInitialMonthlyLedger(activeMonth.key, activeMonth.label, clients),
  );
  const saveTimerRef = React.useRef<number | null>(null);
  const paymentTimerRef = React.useRef<Record<string, number>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [sheetsChangeVersion, setSheetsChangeVersion] = useState(0);
  const [showExpenses, setShowExpenses] = useState(false);
  const [newExpConcept, setNewExpConcept] = useState('');
  const [newExpAmount, setNewExpAmount] = useState('');
  const [newExpNotes, setNewExpNotes] = useState('');

  // Quick-Edit Student Modal
  const [editingEntry, setEditingEntry] = useState<MonthlyLedgerEntry | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editFee, setEditFee] = useState('');
  const [editPlan, setEditPlan] = useState('');
  const [editDueDay, setEditDueDay] = useState('10');
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmRemoveFromTable, setConfirmRemoveFromTable] = useState(false);
  const [showExcludedDrawer, setShowExcludedDrawer] = useState(false);
  const [showWhatsAppImport, setShowWhatsAppImport] = useState(false);

  // Merge roster changes without wiping already loaded entries (including imported sheet rows)
  useEffect(() => {
    const base = buildInitialMonthlyLedger(activeMonth.key, activeMonth.label, clients);
    setLedger((prev) => {
      if (prev.monthKey !== activeMonth.key) {
        return normalizeLedgerStatusesForDate(base);
      }
      const excludedSet = new Set(prev.excludedDnis || []);
      const mergedEntries: Record<string, MonthlyLedgerEntry> = {};
      for (const [dni, baseEntry] of Object.entries(base.entries)) {
        if (!excludedSet.has(dni)) {
          mergedEntries[dni] = baseEntry;
        }
      }
      for (const [dni, existingEntry] of Object.entries(prev.entries)) {
        if (excludedSet.has(dni)) continue;
        const cleanPhone = sanitizePhone(existingEntry.phone);
        if (mergedEntries[dni]) {
          mergedEntries[dni] = {
            ...mergedEntries[dni],
            ...existingEntry,
            phone: cleanPhone,
            clientName: mergedEntries[dni].clientName,
            dueDay: mergedEntries[dni].dueDay,
          };
        } else {
          mergedEntries[dni] = {
            ...existingEntry,
            phone: cleanPhone,
          };
        }
      }
      return normalizeLedgerStatusesForDate({
        ...prev,
        entries: mergedEntries,
        excludedDnis: Array.from(excludedSet),
      });
    });
  }, [activeMonth.key, activeMonth.label, clients]);

  // Fetch authoritative monthly ledger from Cloudflare D1 (/api/pagos) when switching month
  useEffect(() => {
    let cancelled = false;
    const prevMonth = monthIdx > 0 ? MONTH_OPTIONS[monthIdx - 1] : null;
    const base = buildInitialMonthlyLedger(activeMonth.key, activeMonth.label, clients);
    setLedger(normalizeLedgerStatusesForDate(base));
    setShowExcludedDrawer(false);

    void Promise.all([
      fetchMonthlyLedgerFromD1(activeMonth.key),
      prevMonth ? fetchMonthlyLedgerFromD1(prevMonth.key) : Promise.resolve(null),
    ]).then(([remote, prevRemote]) => {
      if (cancelled) return;
      const effectiveExcluded = remote
        ? Array.isArray(remote.excludedDnis)
          ? remote.excludedDnis
          : []
        : Array.isArray(prevRemote?.excludedDnis)
        ? prevRemote.excludedDnis
        : [];
      const currentBase = buildInitialMonthlyLedger(activeMonth.key, activeMonth.label, clients, {
        prevLedger: prevRemote,
        excludedDnis: effectiveExcluded,
      });

      if (!remote) {
        setLedger(normalizeLedgerStatusesForDate(currentBase));
        return;
      }

      const excludedSet = new Set(effectiveExcluded);
      const mergedEntries: Record<string, MonthlyLedgerEntry> = {};
      for (const [dni, entry] of Object.entries(currentBase.entries)) {
        if (!excludedSet.has(dni)) {
          mergedEntries[dni] = entry;
        }
      }
      for (const [dni, remoteEntry] of Object.entries(remote.entries || {})) {
        if (excludedSet.has(dni)) continue;
        const clientMeta = currentBase.entries[dni];
        const cleanPhone = sanitizePhone(remoteEntry.phone);
        const merged: MonthlyLedgerEntry = {
          ...(clientMeta || remoteEntry),
          ...remoteEntry,
          phone: cleanPhone,
          clientName: clientMeta?.clientName || remoteEntry.clientName,
          dueDay: clientMeta?.dueDay || remoteEntry.dueDay,
        };
        // Keep unedited SUSPENDE rows carried over from previous month if remote snapshot was still empty PENDIENTE
        const prevStatus = prevRemote?.entries?.[dni]?.status;
        if (
          activeMonth.key !== '2026-12' &&
          merged.status === 'PENDIENTE' &&
          !merged.manuallySet &&
          !merged.observations &&
          (Number(merged.cashAmount) || 0) === 0 &&
          (Number(merged.transferAmount) || 0) === 0 &&
          prevStatus === 'SUSPENDE'
        ) {
          merged.status = 'SUSPENDE';
          merged.manuallySet = true;
        }
        mergedEntries[dni] = merged;
      }

      const next: MonthlyLedger = normalizeLedgerStatusesForDate({
        monthKey: activeMonth.key,
        monthLabel: activeMonth.label,
        entries: mergedEntries,
        expenses: Array.isArray(remote.expenses) ? remote.expenses : currentBase.expenses,
        excludedDnis: Array.from(excludedSet),
        updatedAt: remote.updatedAt,
      });
      setLedger(next);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMonth.key, activeMonth.label, monthIdx, ledgerRefreshKey]);

  const flushLedgerToD1 = (
    next: MonthlyLedger,
    immediate = false,
    methodType: 'POST' | 'PUT' = 'PUT',
  ) => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (immediate) {
      void saveMonthlyLedgerToD1(next, methodType).catch(() => undefined);
    } else {
      saveTimerRef.current = window.setTimeout(() => {
        void saveMonthlyLedgerToD1(next, methodType).catch(() => undefined);
      }, 300);
    }
  };

  const persist = (
    next: MonthlyLedger,
    immediate = false,
    methodType: 'POST' | 'PUT' = 'PUT',
  ) => {
    setLedger(next);
    setSheetsChangeVersion((v) => v + 1);
    flushLedgerToD1(next, immediate, methodType);
  };

  const updateEntry = (
    dni: string,
    patch: Partial<MonthlyLedgerEntry>,
    syncStatus = false,
  ) => {
    const current = ledger.entries[dni];
    if (!current) return;

    const nextCash =
      patch.cashAmount !== undefined ? patch.cashAmount : current.cashAmount || 0;
    const nextTransfer =
      patch.transferAmount !== undefined ? patch.transferAmount : current.transferAmount || 0;

    // Auto-switch to PAGO when entering any cash or transfer amount
    const amountModified =
      patch.cashAmount !== undefined || patch.transferAmount !== undefined;
    const paymentEntered = amountModified && nextCash + nextTransfer > 0;

    const nextStatus: CashflowStatus = paymentEntered
      ? 'PAGO'
      : patch.status ?? current.status;

    const updatedEntry: MonthlyLedgerEntry = {
      ...current,
      ...patch,
      status: nextStatus,
      manuallySet:
        syncStatus || paymentEntered
          ? true
          : patch.manuallySet ?? current.manuallySet,
    };
    const next: MonthlyLedger = {
      ...ledger,
      entries: {
        ...ledger.entries,
        [dni]: updatedEntry,
      },
    };
    persist(next, syncStatus);

    const isRealClient = clients.some((c) => c.dni === dni);

    if (patch.phone !== undefined && isRealClient) {
      saveClientPhone(dni, patch.phone);
    }

    if (isRealClient && ((syncStatus && patch.status) || amountModified)) {
      const methodParts: string[] = [];
      if (nextCash > 0) methodParts.push('Efectivo');
      if (nextTransfer > 0) methodParts.push('Transferencia');
      const method = methodParts.join(' + ') || (nextStatus === 'PAGO' ? 'Caja REACTIVE' : '');
      const amount = nextCash + nextTransfer;

      if (paymentTimerRef.current[dni]) {
        window.clearTimeout(paymentTimerRef.current[dni]);
      }
      if (syncStatus) {
        void onSyncClientStatus(
          dni,
          mapCashflowStatusToPaymentStatus(nextStatus, current.dueDay, activeMonth.key),
          {
            amount,
            method,
            periodKey: activeMonth.key,
            cashflowStatus: nextStatus,
          },
        );
      } else {
        paymentTimerRef.current[dni] = window.setTimeout(() => {
          void onSyncClientStatus(
            dni,
            mapCashflowStatusToPaymentStatus(nextStatus, current.dueDay, activeMonth.key),
            {
              amount,
              method,
              periodKey: activeMonth.key,
              cashflowStatus: nextStatus,
            },
          );
        }, 450);
      }
    }
  };

  const openQuickEdit = (entry: MonthlyLedgerEntry) => {
    const client = clients.find((c) => c.dni === entry.dni);
    setEditingEntry(entry);
    setConfirmRemoveFromTable(false);
    setEditName(client?.fullName || entry.clientName);
    setEditPhone(sanitizePhone(entry.phone));
    setEditFee(String(client?.monthlyFee ?? 60000));
    setEditPlan(client?.planName || '');
    setEditDueDay(String(client?.dueDay || entry.dueDay || 10));
  };

  const handleRemoveFromTable = () => {
    if (!editingEntry) return;
    const dni = editingEntry.dni;
    const nextEntries = { ...ledger.entries };
    delete nextEntries[dni];
    const nextExcluded = Array.from(new Set([...(ledger.excludedDnis || []), dni]));
    const next: MonthlyLedger = {
      ...ledger,
      entries: nextEntries,
      excludedDnis: nextExcluded,
    };
    persist(next, true, 'PUT');
    setConfirmRemoveFromTable(false);
    setEditingEntry(null);
  };

  const handleRestoreToTable = (dni: string) => {
    const client = clients.find((c) => c.dni === dni);
    if (!client) return;
    const phones = loadClientPhones();
    const nextExcluded = (ledger.excludedDnis || []).filter((id) => id !== dni);
    const restoredEntry: MonthlyLedgerEntry = {
      dni: client.dni,
      clientName: client.fullName,
      phone: sanitizePhone(phones[client.dni] || ''),
      dueDay: client.dueDay || 10,
      status: client.active === false ? 'SUSPENDE' : 'PENDIENTE',
      cashAmount: 0,
      transferAmount: 0,
      observations: '',
      reminderSent: false,
      manuallySet: client.active === false,
    };
    const next = normalizeLedgerStatusesForDate({
      ...ledger,
      excludedDnis: nextExcluded,
      entries: {
        ...ledger.entries,
        [dni]: restoredEntry,
      },
    });
    persist(next, true, 'PUT');
  };

  const handleSaveQuickEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntry || !editName.trim()) return;
    const dueDayNum = Math.min(31, Math.max(1, parseInt(editDueDay, 10) || 10));
    const existingClient = clients.find((c) => c.dni === editingEntry.dni);
    setSavingEdit(true);
    try {
      if (existingClient) {
        await onUpdateClientBasics(editingEntry.dni, {
          fullName: editName.trim(),
          phone: editPhone.trim(),
          monthlyFee: Math.max(0, Number(editFee) || 0),
          planName: editPlan.trim() || 'Entrenamiento semipersonalizado',
          dueDay: dueDayNum,
        });
      }
      updateEntry(editingEntry.dni, {
        clientName: editName.trim(),
        phone: editPhone.trim(),
        dueDay: dueDayNum,
      });
      setEditingEntry(null);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleAddExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Math.max(0, Number(newExpAmount) || 0);
    if (!newExpConcept.trim() || amount <= 0) return;
    const next: MonthlyLedger = {
      ...ledger,
      expenses: [
        ...ledger.expenses,
        {
          id: `exp_${Date.now().toString(36)}`,
          concept: newExpConcept.trim(),
          amount,
          ...(newExpNotes.trim() ? { notes: newExpNotes.trim() } : {}),
        },
      ],
    };
    persist(next, true, 'POST');
    setNewExpConcept('');
    setNewExpAmount('');
    setNewExpNotes('');
  };

  const handleImportFromSheet = async (
    importedLedger: MonthlyLedger,
    preview: SheetImportPreview,
  ) => {
    setLedger(importedLedger);
    await saveMonthlyLedgerToD1(importedLedger, 'POST').catch(() => undefined);

    for (const row of preview.rows) {
      if (!row.matchedClient) continue;
      const methodParts: string[] = [];
      if (row.cashAmount > 0) methodParts.push('Efectivo');
      if (row.transferAmount > 0) methodParts.push('Transferencia');
      const totalAmt = row.cashAmount + row.transferAmount;
      await onSyncClientStatus(
        row.matchedClient.dni,
        mapCashflowStatusToPaymentStatus(row.status),
        {
          amount: totalAmt > 0 ? totalAmt : undefined,
          method: methodParts.join(' + ') || (row.status === 'PAGO' ? 'Google Sheets' : ''),
          periodKey: importedLedger.monthKey,
        },
      ).catch(() => undefined);
    }
  };

  const handleApplyWhatsAppPayments = async (
    items: WhatsAppImportApplyItem[],
    addToExisting: boolean,
  ) => {
    if (items.length === 0) return;

    const phones = loadClientPhones();
    const excludedSet = new Set(ledger.excludedDnis || []);
    const nextEntries: Record<string, MonthlyLedgerEntry> = { ...ledger.entries };
    const touchedDnis: string[] = [];

    for (const item of items) {
      const existing = nextEntries[item.dni];
      const client = clients.find((c) => c.dni === item.dni);
      if (!existing && !client) continue;

      excludedSet.delete(item.dni);
      const baseCash = addToExisting ? Number(existing?.cashAmount) || 0 : 0;
      const baseTransfer = addToExisting ? Number(existing?.transferAmount) || 0 : 0;
      const nextCash = Math.max(0, baseCash + (Number(item.cashAmount) || 0));
      const nextTransfer = Math.max(0, baseTransfer + (Number(item.transferAmount) || 0));

      const obsParts = addToExisting
        ? [existing?.observations?.trim(), item.observations.trim()].filter(Boolean)
        : [item.observations.trim() || existing?.observations?.trim()].filter(Boolean);
      const nextObs = Array.from(new Set(obsParts)).join(' · ');

      const nextStatus: CashflowStatus =
        nextCash + nextTransfer > 0 && item.status !== 'SUSPENDE'
          ? 'PAGO'
          : item.status;

      nextEntries[item.dni] = {
        dni: item.dni,
        clientName: client?.fullName || existing?.clientName || item.dni,
        phone: sanitizePhone(existing?.phone || phones[item.dni] || ''),
        dueDay: client?.dueDay || existing?.dueDay || 10,
        status: nextStatus,
        cashAmount: nextCash,
        transferAmount: nextTransfer,
        observations: nextObs,
        reminderSent: existing?.reminderSent ?? false,
        manuallySet: true,
      };
      touchedDnis.push(item.dni);
    }

    const nextLedger = normalizeLedgerStatusesForDate({
      ...ledger,
      entries: nextEntries,
      excludedDnis: Array.from(excludedSet),
    });
    persist(nextLedger, true, 'PUT');

    for (const dni of touchedDnis) {
      const entry = nextEntries[dni];
      if (!entry) continue;
      const methodParts: string[] = [];
      if (entry.cashAmount > 0) methodParts.push('Efectivo');
      if (entry.transferAmount > 0) methodParts.push('Transferencia');
      const totalAmt = entry.cashAmount + entry.transferAmount;
      await onSyncClientStatus(
        dni,
        mapCashflowStatusToPaymentStatus(entry.status, entry.dueDay, activeMonth.key),
        {
          amount: totalAmt > 0 ? totalAmt : undefined,
          method:
            methodParts.join(' + ') ||
            (entry.status === 'PAGO' ? 'WhatsApp REACTIVE' : ''),
          periodKey: activeMonth.key,
          cashflowStatus: entry.status,
        },
      ).catch(() => undefined);
    }
  };

  const handleRemoveExpense = (id: string) => {
    const next: MonthlyLedger = {
      ...ledger,
      expenses: ledger.expenses.filter((e) => e.id !== id),
    };
    setLedger(next);
    setSheetsChangeVersion((v) => v + 1);
    void deleteMonthlyExpenseFromD1(activeMonth.key, id).catch(() => undefined);
  };

  const handleSendWhatsApp = (entry: MonthlyLedgerEntry) => {
    const digits = cleanWhatsAppPhone(entry.phone || '');
    const client = clients.find((c) => c.dni === entry.dni);
    const fee = client ? formatCurrency(client.monthlyFee, client.currency) : '';
    const text = `Hola ${entry.clientName.split(' ')[0]}! Te escribimos de REACTIVE Club de Entrenamiento para recordarte la cuota de ${activeMonth.label.toLowerCase()}${fee ? ` (${fee})` : ''}. ¡Cualquier duda avisanos!`;
    const url = digits
      ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;

    updateEntry(entry.dni, { reminderSent: true });
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.click();
  };

  const allEntries = useMemo(
    () =>
      Object.values(ledger.entries).sort((a, b) =>
        a.dueDay === b.dueDay
          ? a.clientName.localeCompare(b.clientName)
          : a.dueDay - b.dueDay,
      ),
    [ledger.entries],
  );

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allEntries;
    return allEntries.filter((e) => {
      const visibleDni = !isProvisoryDni(e.dni) && e.dni.includes(q);
      const visiblePhone = sanitizePhone(e.phone).toLowerCase().includes(q);
      return e.clientName.toLowerCase().includes(q) || visibleDni || visiblePhone;
    });
  }, [allEntries, searchQuery]);

  const groupedByDueDay = useMemo(() => {
    const map = new Map<string, MonthlyLedgerEntry[]>();
    for (const entry of filteredEntries) {
      const dd = String(entry.dueDay || 10).padStart(2, '0');
      const label = `${dd}/${activeMonth.num}`;
      if (!map.has(label)) map.set(label, []);
      map.get(label)!.push(entry);
    }
    return Array.from(map.entries());
  }, [filteredEntries, activeMonth.num]);

  const paidCount = allEntries.filter((e) => e.status === 'PAGO').length;
  const oweCount = allEntries.filter((e) => e.status === 'DEBE').length;
  const totalCash = allEntries.reduce((s, e) => s + (Number(e.cashAmount) || 0), 0);
  const totalTransfer = allEntries.reduce((s, e) => s + (Number(e.transferAmount) || 0), 0);
  const totalExpenses = ledger.expenses.reduce((s, x) => s + (Number(x.amount) || 0), 0);
  const totalGross = totalCash + totalTransfer;
  const netCaja = totalGross - totalExpenses;

  const statusClasses = (st: CashflowStatus) => {
    if (st === 'PAGO') return 'bg-[#15803D] text-white border-[#15803D]';
    if (st === 'DEBE') return 'bg-[#B91C1C] text-white border-[#B91C1C]';
    if (st === 'SUSPENDE') return 'bg-[#6D28D9] text-white border-[#6D28D9]';
    return 'bg-[#52525B] text-white border-[#52525B]';
  };

  return (
    <div className="space-y-4">
      {/* Excel-inspired Black Summary Header (CAJA / GASTOS / EFECTIVO / TRANSFERENCIA) */}
      <section className="bg-[#0A0A0C] text-white border border-neutral-800 overflow-hidden shadow-sm">
        <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          {/* Month badge + selector */}
          <div className="lg:col-span-3 flex items-center gap-3">
            <img
              src="/assets/brand/reactive_isotipo_white.png"
              alt=""
              className="h-7 w-auto object-contain shrink-0"
            />
            <select
              value={monthIdx}
              onChange={(e) => setMonthIdx(Number(e.target.value))}
              aria-label="Seleccionar mes"
              className="bg-[#005cf8] text-white font-sheet italic text-xl font-extrabold uppercase tracking-wider px-3 py-1 border border-white/20 focus:outline-none cursor-pointer"
            >
              {MONTH_OPTIONS.map((m, idx) => (
                <option key={m.key} value={idx} className="bg-[#0A0A0C] text-white">
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          {/* CAJA & GASTOS KPIs */}
          <div className="lg:col-span-5 grid grid-cols-2 gap-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                Caja Neta
              </p>
              <p className="font-mono tabular-nums text-2xl font-extrabold text-white">
                {formatCurrency(netCaja, 'ARS')}
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => setShowExpenses((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-red-400 hover:text-red-300"
              >
                Gastos del mes
                {showExpenses ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
              <p className="font-mono tabular-nums text-2xl font-extrabold text-red-400">
                {formatCurrency(totalExpenses, 'ARS')}
              </p>
            </div>
          </div>

          {/* Paid / Owe + EFECTIVO (green) + TRANSFERENCIA (blue) */}
          <div className="lg:col-span-4 grid grid-cols-3 gap-2 text-center">
            <div className="bg-white/10 px-2 py-2 flex flex-col justify-center">
              <span className="text-[10px] text-neutral-300 uppercase">Estado</span>
              <span className="font-mono tabular-nums text-xs font-bold mt-0.5">
                <span className="text-emerald-400">{paidCount} ✓</span>
                <span className="text-neutral-400 mx-1">|</span>
                <span className="text-red-400">{oweCount} ✕</span>
              </span>
            </div>
            <div className="bg-[#65A30D] px-2 py-2">
              <span className="block text-[10px] font-bold uppercase text-white/90">
                Efectivo
              </span>
              <span className="font-mono tabular-nums text-xs sm:text-sm font-extrabold text-white">
                {formatCurrency(totalCash, 'ARS')}
              </span>
            </div>
            <div className="bg-[#005cf8] px-2 py-2">
              <span className="block text-[10px] font-bold uppercase text-white/90">
                Transfer.
              </span>
              <span className="font-mono tabular-nums text-xs sm:text-sm font-extrabold text-white">
                {formatCurrency(totalTransfer, 'ARS')}
              </span>
            </div>
          </div>
        </div>

        {/* Collapsible Monthly Expenses Drawer */}
        {showExpenses && (
          <div className="bg-[#14161A] border-t border-white/10 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-red-400">
                Detalle de gastos de {activeMonth.label}
              </h4>
              <span className="text-[11px] text-neutral-400">
                Bruto cobrado: {formatCurrency(totalGross, 'ARS')} · Neto en caja:{' '}
                <strong className="text-white">{formatCurrency(netCaja, 'ARS')}</strong>
              </span>
            </div>

            <form onSubmit={handleAddExpense} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newExpConcept}
                onChange={(e) => setNewExpConcept(e.target.value)}
                placeholder="Concepto (ej: Alquiler, Luz, Sueldo...)"
                className="flex-1 h-9 px-3 bg-[#0A0A0C] border border-white/20 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#005cf8]"
              />
              <input
                type="number"
                value={newExpAmount}
                onChange={(e) => setNewExpAmount(e.target.value)}
                placeholder="Monto ARS"
                className="w-full sm:w-32 h-9 px-3 bg-[#0A0A0C] border border-white/20 text-xs font-mono text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#005cf8]"
              />
              <input
                type="text"
                value={newExpNotes}
                onChange={(e) => setNewExpNotes(e.target.value)}
                placeholder="Notas (opcional)"
                className="w-full sm:w-44 h-9 px-3 bg-[#0A0A0C] border border-white/20 text-xs text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#005cf8]"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1 h-9 px-4 bg-red-600 text-white text-xs font-semibold hover:bg-red-700 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar gasto
              </button>
            </form>

            {ledger.expenses.length > 0 && (
              <div className="divide-y divide-white/10 border border-white/10">
                {ledger.expenses.map((exp) => (
                  <div
                    key={exp.id}
                    className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="text-neutral-200 font-medium">{exp.concept}</span>
                      {exp.notes && (
                        <span className="ml-2 text-[11px] text-neutral-400">
                          · {exp.notes}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono tabular-nums font-bold text-red-400">
                        -{formatCurrency(exp.amount, 'ARS')}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveExpense(exp.id)}
                        className="text-neutral-500 hover:text-red-400"
                        aria-label="Eliminar gasto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Search & Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar cliente por nombre, DNI o teléfono..."
            className="w-full h-10 pl-9 pr-9 border border-neutral-300 bg-white text-sm focus:outline-none focus:border-[#005cf8]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Limpiar búsqueda"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-[#111315]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowWhatsAppImport(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] transition-colors"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            Cargar desde WhatsApp
          </button>
          <button
            type="button"
            onClick={() => setShowExpenses((v) => !v)}
            className="px-3 py-2 border border-neutral-300 bg-white text-xs font-medium text-neutral-700 hover:border-[#111315]"
          >
            {showExpenses ? 'Ocultar gastos' : 'Gastos del mes'}
          </button>
          <button
            type="button"
            onClick={onToggleNewClient}
            className="inline-flex items-center gap-1 px-3 py-2 bg-[#0A0A0C] text-white text-xs font-semibold hover:bg-neutral-800"
          >
            <Plus className="w-3.5 h-3.5" />
            Nuevo alumno
          </button>
        </div>
      </div>

      {/* Live filter hint & excluded students restore option */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-500">
        <p>
          {searchQuery
            ? `Mostrando ${filteredEntries.length} de ${allEntries.length} clientes.`
            : 'Cada mes replica automáticamente en $0 y PENDIENTE (mantiene SUSPENDE). Al llegar el vencimiento pasa a DEBE salvo pago.'}
        </p>
        {(ledger.excludedDnis?.length || 0) > 0 && (
          <button
            type="button"
            onClick={() => setShowExcludedDrawer((v) => !v)}
            className="text-[11px] font-medium text-[#005cf8] hover:underline whitespace-nowrap"
          >
            {showExcludedDrawer
              ? 'Ocultar quitados'
              : `${ledger.excludedDnis!.length} quitado(s) de esta tabla · Restaurar`}
          </button>
        )}
      </div>

      {showExcludedDrawer && (ledger.excludedDnis?.length || 0) > 0 && (
        <div className="bg-neutral-50 border border-neutral-200 p-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-neutral-600 font-medium">
            Quitados de {activeMonth.label} (siguen guardados en Alumnos):
          </span>
          {ledger.excludedDnis!.map((dni) => {
            const c = clients.find((item) => item.dni === dni);
            if (!c) return null;
            return (
              <button
                key={dni}
                type="button"
                onClick={() => handleRestoreToTable(dni)}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-neutral-300 hover:border-[#005cf8] hover:text-[#005cf8] text-neutral-800 font-medium"
              >
                <Plus className="w-3 h-3" />
                {c.fullName}
              </button>
            );
          })}
        </div>
      )}

      {/* Excel-Style Spreadsheet Table */}
      <section className="bg-white border border-neutral-900 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[840px] text-xs">
            <thead>
              <tr className="bg-[#0A0A0C] text-white font-bold uppercase tracking-wider text-[11px]">
                <th className="py-2.5 px-2 text-center w-12" title="Editar datos del alumno">
                  <span className="sr-only">Editar</span>
                </th>
                <th className="py-2.5 px-3 min-w-[180px]">Cliente</th>
                <th className="py-2.5 px-2 w-32 text-center">Estado</th>
                <th className="py-2.5 px-2 w-28 text-right bg-[#4D7C0F]/90">Efectivo</th>
                <th className="py-2.5 px-2 w-32 text-right bg-[#005cf8]">Transferencia</th>
                <th className="py-2.5 px-3 min-w-[190px]">Observaciones</th>
                <th className="py-2.5 px-2 w-52 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {groupedByDueDay.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-neutral-500">
                    No hay clientes que coincidan con &ldquo;{searchQuery}&rdquo;.
                  </td>
                </tr>
              ) : (
                groupedByDueDay.map(([dateLabel, rows]) => (
                  <React.Fragment key={dateLabel}>
                    {/* Signature Blue Date Separator Row */}
                    <tr className="bg-[#005cf8] text-white">
                      <td
                        colSpan={7}
                        className="py-1 px-3 font-mono font-bold text-xs tracking-wider"
                      >
                        Vence {dateLabel}
                      </td>
                    </tr>

                    {rows.map((entry) => {
                      const obsAlert = /falta|debe|atras/i.test(entry.observations || '');
                      const hasRealDni = clients.some((c) => c.dni === entry.dni);
                      const hasVisibleDni = hasRealDni && !isProvisoryDni(entry.dni);
                      const visiblePhone = sanitizePhone(entry.phone);
                      return (
                        <tr
                          key={entry.dni}
                          className="border-b border-neutral-300 hover:bg-neutral-50"
                        >
                          {/* Quick Edit Pencil Button */}
                          <td className="py-1.5 px-2 text-center bg-[#0A0A0C]">
                            <button
                              type="button"
                              onClick={() => openQuickEdit(entry)}
                              title={`Editar datos básicos de ${entry.clientName}`}
                              aria-label={`Editar datos de ${entry.clientName}`}
                              className="inline-flex items-center justify-center w-7 h-7 text-neutral-300 hover:text-white hover:bg-[#005cf8] transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          </td>

                          {/* Client Name */}
                          <td className="py-1.5 px-3 bg-[#121417] text-white font-medium">
                            <div className="truncate">{entry.clientName}</div>
                            {(hasVisibleDni || visiblePhone) && (
                              <div className="text-[10px] font-mono text-neutral-400">
                                {hasVisibleDni ? `DNI ${entry.dni}` : ''}
                                {hasVisibleDni && visiblePhone ? ' · ' : ''}
                                {visiblePhone}
                              </div>
                            )}
                          </td>

                          {/* Status Colored Dropdown */}
                          <td className="py-1.5 px-2 bg-[#121417]">
                            <select
                              value={entry.status}
                              onChange={(e) =>
                                updateEntry(
                                  entry.dni,
                                  { status: e.target.value as CashflowStatus },
                                  true,
                                )
                              }
                              className={`w-full h-7 px-1.5 text-[11px] font-bold uppercase tracking-wide border rounded-none cursor-pointer focus:outline-none ${statusClasses(entry.status)}`}
                            >
                              <option value="PAGO" className="bg-white text-[#15803D]">
                                PAGO
                              </option>
                              <option value="DEBE" className="bg-white text-[#B91C1C]">
                                DEBE
                              </option>
                              <option value="SUSPENDE" className="bg-white text-[#6D28D9]">
                                SUSPENDE
                              </option>
                              <option value="PENDIENTE" className="bg-white text-[#52525B]">
                                PENDIENTE
                              </option>
                            </select>
                          </td>

                          {/* Cash (light green tint) */}
                          <td className="p-0 bg-[#ECFCCB] border-l border-neutral-300">
                            <input
                              type="number"
                              value={entry.cashAmount || ''}
                              onChange={(e) =>
                                updateEntry(entry.dni, {
                                  cashAmount: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              placeholder="—"
                              className="w-full h-11 px-2 text-right font-mono tabular-nums font-semibold text-[#111315] bg-transparent focus:outline-none focus:bg-[#D9F99D]"
                            />
                          </td>

                          {/* Transfer (light blue tint) */}
                          <td className="p-0 bg-[#DBEAFE] border-l border-neutral-300">
                            <input
                              type="number"
                              value={entry.transferAmount || ''}
                              onChange={(e) =>
                                updateEntry(entry.dni, {
                                  transferAmount: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              placeholder="—"
                              className="w-full h-11 px-2 text-right font-mono tabular-nums font-semibold text-[#111315] bg-transparent focus:outline-none focus:bg-[#BFDBFE]"
                            />
                          </td>

                          {/* Observations (red alert highlight) */}
                          <td
                            className={`p-0 border-l border-neutral-300 ${
                              obsAlert ? 'bg-[#EF4444]' : 'bg-[#F3F4F6]'
                            }`}
                          >
                            <input
                              type="text"
                              value={entry.observations}
                              onChange={(e) =>
                                updateEntry(entry.dni, { observations: e.target.value })
                              }
                              placeholder="Observaciones..."
                              className={`w-full h-11 px-2.5 text-xs bg-transparent focus:outline-none ${
                                obsAlert
                                  ? 'text-white font-bold placeholder:text-white/70'
                                  : 'text-[#111315] placeholder:text-neutral-400'
                              }`}
                            />
                          </td>

                          {/* Actions: Enviar recordatorio + WA Tilde + Ver ficha */}
                          <td className="py-1.5 px-2.5 bg-white border-l border-neutral-300 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleSendWhatsApp(entry)}
                                title="Enviar recordatorio por WhatsApp"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#15803D] text-white text-[11px] font-semibold hover:bg-[#166534] transition-colors"
                              >
                                <MessageCircle className="w-3 h-3" />
                                Recordatorio
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  updateEntry(entry.dni, { reminderSent: !entry.reminderSent })
                                }
                                title={
                                  entry.reminderSent
                                    ? 'Recordatorio enviado'
                                    : 'Marcar recordatorio como enviado'
                                }
                                aria-label={`Recordatorio enviado para ${entry.clientName}`}
                                className={`inline-flex items-center justify-center transition-colors ${
                                  entry.reminderSent
                                    ? 'text-[#15803D]'
                                    : 'text-neutral-300 hover:text-neutral-600'
                                }`}
                              >
                                {entry.reminderSent ? (
                                  <CheckSquare className="w-4 h-4" />
                                ) : (
                                  <Square className="w-4 h-4" />
                                )}
                              </button>

                              {hasRealDni && (
                                <button
                                  type="button"
                                  onClick={() => onOpenClientByDni(entry.dni)}
                                  title="Ver ficha del alumno"
                                  className="inline-flex items-center justify-center p-1.5 bg-[#0A0A0C] text-white hover:bg-neutral-800"
                                >
                                  <UserCheck className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </React.Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Google Sheets Export / Import Section */}
      <GoogleSheetsSyncBar
        ledger={ledger}
        clients={clients}
        changeVersion={sheetsChangeVersion}
        onImportFromSheet={handleImportFromSheet}
        onSelectMonthKey={(monthKey) => {
          const idx = MONTH_OPTIONS.findIndex((m) => m.key === monthKey);
          if (idx >= 0) setMonthIdx(idx);
        }}
      />

      {/* Quick Edit Basic Student Data Floating Modal */}
      {editingEntry && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Editar datos de ${editingEntry.clientName}`}
          className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setEditingEntry(null)}
        >
          <form
            onSubmit={handleSaveQuickEdit}
            className="w-full max-w-md bg-white border border-neutral-300 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#0A0A0C] text-white px-5 py-3.5 flex items-center justify-between">
              <div>
                <h4 className="font-sheet italic text-lg font-extrabold uppercase tracking-wide">
                  Edición rápida
                </h4>
                <p className="text-[11px] font-mono text-neutral-400">
                  {clients.some((c) => c.dni === editingEntry.dni) &&
                  !isProvisoryDni(editingEntry.dni)
                    ? `DNI ${editingEntry.dni}`
                    : 'Sin DNI asignado'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingEntry(null)}
                aria-label="Cerrar ventana"
                className="text-neutral-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Nombre completo
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full h-10 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-[#005cf8]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Vence el día (de cada mes)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    required
                    value={editDueDay}
                    onChange={(e) => setEditDueDay(e.target.value)}
                    className="w-full h-10 px-3 border border-neutral-300 text-sm font-mono font-bold focus:outline-none focus:border-[#005cf8]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Cuota mensual (ARS)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editFee}
                    onChange={(e) => setEditFee(e.target.value)}
                    className="w-full h-10 px-3 border border-neutral-300 text-sm font-mono focus:outline-none focus:border-[#005cf8]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Teléfono WhatsApp
                </label>
                <input
                  type="text"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="Ej: 5491155667788"
                  className="w-full h-10 px-3 border border-neutral-300 text-sm font-mono focus:outline-none focus:border-[#005cf8]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Plan asignado
                </label>
                <input
                  type="text"
                  value={editPlan}
                  onChange={(e) => setEditPlan(e.target.value)}
                  className="w-full h-10 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-[#005cf8]"
                />
              </div>

              {confirmRemoveFromTable ? (
                <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] space-y-2.5">
                  <p className="text-xs text-[#991B1B] leading-relaxed">
                    ¿Quitar a <strong>{editingEntry.clientName}</strong> solo de la tabla de pagos de{' '}
                    <strong>{activeMonth.label}</strong>? El alumno, su rutina y todo su recorrido
                    siguen guardados en la base de datos.
                  </p>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmRemoveFromTable(false)}
                      className="px-3 py-1.5 text-xs font-medium text-neutral-700 hover:text-[#111315]"
                    >
                      No, cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleRemoveFromTable}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#B91C1C] text-white text-xs font-semibold hover:bg-[#991B1B]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Sí, eliminar de tabla
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-100">
                  <button
                    type="button"
                    onClick={() => setConfirmRemoveFromTable(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Eliminar de tabla
                  </button>
                  <div className="flex items-center gap-2 ml-auto">
                    <button
                      type="button"
                      onClick={() => setEditingEntry(null)}
                      className="px-3.5 py-2 text-xs font-medium text-neutral-600 hover:text-[#111315]"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={savingEdit}
                      className="px-4 py-2 bg-[#005cf8] text-white text-xs font-semibold hover:bg-[#004ad1]"
                    >
                      {savingEdit ? 'Guardando...' : 'Guardar cambios'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </form>
        </div>
      )}
      {showWhatsAppImport && (
        <WhatsAppImportModal
          monthLabel={activeMonth.label}
          clients={clients}
          currentLedger={ledger}
          onClose={() => setShowWhatsAppImport(false)}
          onApplyPayments={handleApplyWhatsAppPayments}
        />
      )}
    </div>
  );
};
