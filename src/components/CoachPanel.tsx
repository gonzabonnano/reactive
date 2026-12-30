import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BookOpen,
  ClipboardPenLine,
  CreditCard,
  Eye,
  EyeOff,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LogOut,
  Plus,
  QrCode,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { isProvisoryDni } from '../data/decemberRosterImport';
import { SEED_ROUTINES } from '../data/seedData';
import {
  authenticateCoach,
  buildInitialMonthlyLedger,
  clearSessionCoach,
  cloneRoutineDaysFresh,
  getSessionCoach,
  hashPassword,
  loadCoaches,
  loadExerciseCatalog,
  loadLocalClients,
  loadTemplateFolders,
  normalizeLedgerStatusesForDate,
  saveClientPhone,
  saveCoaches,
  saveExerciseCatalog,
} from '../lib/adminStore';
import { addOneMonthDueDateIso, makeMonthDueDateIso } from '../lib/paymentRules';
import {
  clearClientWeightLogs,
  DECEMBER_ROSTER_SYNC_FLAG,
  fetchMonthlyLedgerFromD1,
  listAllClients,
  saveClientRoutineDaysToD1,
  syncDecemberRosterToD1AndLocal,
  upsertClient,
  upsertPayment,
} from '../lib/gymService';
import { cleanDni, getPaymentStatusLabel } from '../lib/utils';
import {
  CatalogExercise,
  ClientProfile,
  CoachAccount,
  MonthlyLedger,
  PaymentStatus,
  RoutineDay,
  TemplateFolder,
} from '../types';
import {
  ClientDirectoryFilter,
  CoachClientsDirectory,
} from './CoachClientsDirectory';
import {
  CoachOverviewDashboard,
  OverviewMonthSeriesPoint,
} from './CoachOverviewDashboard';
import { EvaluationsManager } from './EvaluationsManager';
import { ExerciseCatalog } from './ExerciseCatalog';
import { MonthlyCashflowSheet } from './MonthlyCashflowSheet';
import { RoutineBuilder } from './RoutineBuilder';

type CoachSubTab =
  | 'resumen'
  | 'pagos'
  | 'alumnos'
  | 'rutinas'
  | 'catalogo'
  | 'evaluaciones'
  | 'coaches';

const COACH_SUBTAB_KEY = 'rtc_coach_subtab_v2';

const OVERVIEW_MONTHS = [
  { key: '2026-12', shortLabel: 'Dic', label: 'DICIEMBRE' },
  { key: '2027-01', shortLabel: 'Ene', label: 'ENERO' },
  { key: '2027-02', shortLabel: 'Feb', label: 'FEBRERO' },
  { key: '2027-03', shortLabel: 'Mar', label: 'MARZO' },
  { key: '2027-04', shortLabel: 'Abr', label: 'ABRIL' },
  { key: '2027-05', shortLabel: 'May', label: 'MAYO' },
] as const;

function loadSavedCoachSubTab(): CoachSubTab {
  if (typeof window !== 'undefined') {
    try {
      const tabParam = new URLSearchParams(window.location.search).get('tab');
      if (
        tabParam === 'resumen' ||
        tabParam === 'pagos' ||
        tabParam === 'alumnos' ||
        tabParam === 'rutinas' ||
        tabParam === 'catalogo' ||
        tabParam === 'evaluaciones' ||
        tabParam === 'coaches'
      ) {
        return tabParam;
      }
    } catch {
      // Ignore URL parse errors
    }
  }
  try {
    const val = sessionStorage.getItem(COACH_SUBTAB_KEY);
    if (
      val === 'resumen' ||
      val === 'pagos' ||
      val === 'alumnos' ||
      val === 'rutinas' ||
      val === 'catalogo' ||
      val === 'evaluaciones' ||
      val === 'coaches'
    ) {
      return val;
    }
  } catch {
    // Ignore storage errors
  }
  return 'resumen';
}

interface CoachPanelProps {
  onOpenClientByDni: (dni: string) => void;
  onClientDataChanged?: (dni: string) => void;
  onCoachLoggedIn?: () => void;
  onAuthStateChange?: (isAuthenticated: boolean) => void;
  onOpenCheckIn?: () => void;
}

export const CoachPanel: React.FC<CoachPanelProps> = ({
  onOpenClientByDni,
  onClientDataChanged,
  onCoachLoggedIn,
  onAuthStateChange,
  onOpenCheckIn,
}) => {
  const [sessionReady, setSessionReady] = useState(false);
  const [activeCoach, setActiveCoach] = useState<CoachAccount | null>(null);
  const [coaches, setCoaches] = useState<CoachAccount[]>([]);
  const [subTab, setSubTab] = useState<CoachSubTab>(() => loadSavedCoachSubTab());

  useEffect(() => {
    try {
      sessionStorage.setItem(COACH_SUBTAB_KEY, subTab);
    } catch {
      // Ignore storage errors
    }
  }, [subTab]);

  useEffect(() => {
    if (!sessionReady) return;
    onAuthStateChange?.(Boolean(activeCoach));
  }, [sessionReady, activeCoach, onAuthStateChange]);

  // Login form
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Domain state
  const [clients, setClients] = useState<ClientProfile[]>([]);
  const [catalog, setCatalog] = useState<CatalogExercise[]>([]);
  const [folders, setFolders] = useState<TemplateFolder[]>([]);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [currentLedger, setCurrentLedger] = useState<MonthlyLedger | null>(null);
  const [ledgerRefreshKey, setLedgerRefreshKey] = useState(0);
  const [monthlySeries, setMonthlySeries] = useState<OverviewMonthSeriesPoint[]>([]);
  const [directoryFilter, setDirectoryFilter] = useState<ClientDirectoryFilter>('all');
  const [plannerClientDni, setPlannerClientDni] = useState<string | undefined>(undefined);

  // Quick Create Client Form (used in Pagos inline modal)
  const [showCreate, setShowCreate] = useState(false);
  const [newDni, setNewDni] = useState('');
  const [newName, setNewName] = useState('');
  const [newPlan, setNewPlan] = useState('Planificación 1 · Fuerza Base');
  const [newFee, setNewFee] = useState('60000');
  const [newDueDate, setNewDueDate] = useState('2026-12-10');
  const [newPhone, setNewPhone] = useState('');

  // Change own credentials form
  const [currPass, setCurrPass] = useState('');
  const [nextUsername, setNextUsername] = useState('');
  const [nextPass, setNextPass] = useState('');
  const [nextPassConfirm, setNextPassConfirm] = useState('');

  // Create new coach form (superadmin only)
  const [coachName, setCoachName] = useState('');
  const [coachUsername, setCoachUsername] = useState('');
  const [coachSpecialty, setCoachSpecialty] = useState('Fuerza y semipersonalizado');
  const [coachPass, setCoachPass] = useState('');

  useEffect(() => {
    let mounted = true;
    (async () => {
      const [session, allCoaches] = await Promise.all([
        getSessionCoach(),
        loadCoaches(),
      ]);
      if (!mounted) return;
      setCoaches(allCoaches);
      setActiveCoach(session);
      if (session) setNextUsername(session.username);
      setCatalog(loadExerciseCatalog());
      setFolders(loadTemplateFolders());
      setSessionReady(true);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const refreshClients = useCallback(async () => {
    setLoading(true);
    try {
      let cloudList = await listAllClients();
      let alreadySynced = false;
      try {
        alreadySynced = localStorage.getItem(DECEMBER_ROSTER_SYNC_FLAG) === 'done';
      } catch {
        alreadySynced = false;
      }
      if (!alreadySynced || cloudList.length < 100) {
        const res = await syncDecemberRosterToD1AndLocal(cloudList);
        if (res.cloudSynced) {
          cloudList = await listAllClients();
        }
        setCurrentLedger(res.ledger);
        setLedgerRefreshKey((k) => k + 1);
      }
      setClients([...cloudList].sort((a, b) => a.fullName.localeCompare(b.fullName)));
    } catch {
      const localList = loadLocalClients();
      setClients(localList);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleManualSyncDecemberRoster = async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const res = await syncDecemberRosterToD1AndLocal(clients);
      if (res.cloudSynced) {
        const refreshed = await listAllClients();
        setClients([...refreshed].sort((a, b) => a.fullName.localeCompare(b.fullName)));
      } else {
        setClients(loadLocalClients());
      }
      setCurrentLedger(res.ledger);
      setLedgerRefreshKey((k) => k + 1);
      setFeedback({
        type: 'ok',
        text: `Padrón de Diciembre sincronizado: ${res.totalProfiles} perfiles (${res.matchedExisting} vinculados sin duplicar, ${res.createdNew} nuevos).`,
      });
    } catch (error) {
      setFeedback({
        type: 'err',
        text:
          error instanceof Error
            ? error.message.slice(0, 140)
            : 'No se pudo importar el padrón de Diciembre.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (sessionReady && activeCoach) {
      refreshClients();
    }
  }, [sessionReady, activeCoach, refreshClients]);

  const refreshOverviewLedgers = useCallback(async (roster: ClientProfile[]) => {
    const activeMonth = OVERVIEW_MONTHS[0];
    const remoteList = await Promise.all(
      OVERVIEW_MONTHS.map((m) => fetchMonthlyLedgerFromD1(m.key).catch(() => null)),
    );

    const results = OVERVIEW_MONTHS.map((m, idx) => {
      const remote = remoteList[idx];
      const prevRemote = idx > 0 ? remoteList[idx - 1] : null;
      const excluded = remote?.excludedDnis || prevRemote?.excludedDnis || [];
      const base = buildInitialMonthlyLedger(m.key, m.label, roster, {
        prevLedger: prevRemote,
        excludedDnis: excluded,
      });
      if (!remote) {
        return {
          meta: m,
          ledger: null as MonthlyLedger | null,
          fallbackBase: normalizeLedgerStatusesForDate(base),
        };
      }
      const excludedSet = new Set(remote.excludedDnis || []);
      const mergedEntries = {} as MonthlyLedger['entries'];
      for (const [dni, baseEntry] of Object.entries(base.entries)) {
        if (!excludedSet.has(dni)) mergedEntries[dni] = baseEntry;
      }
      for (const [dni, remoteEntry] of Object.entries(remote.entries || {})) {
        if (excludedSet.has(dni)) continue;
        const clientMeta = base.entries[dni];
        mergedEntries[dni] = {
          ...(clientMeta || remoteEntry),
          ...remoteEntry,
          clientName: clientMeta?.clientName || remoteEntry.clientName,
          dueDay: clientMeta?.dueDay || remoteEntry.dueDay,
        };
      }
      const merged = normalizeLedgerStatusesForDate({
        monthKey: m.key,
        monthLabel: m.label,
        entries: mergedEntries,
        expenses: Array.isArray(remote.expenses) ? remote.expenses : [],
        excludedDnis: Array.from(excludedSet),
        updatedAt: remote.updatedAt,
      });
      return { meta: m, ledger: merged, fallbackBase: normalizeLedgerStatusesForDate(base) };
    });

    const decEntry = results.find((r) => r.meta.key === activeMonth.key);
    setCurrentLedger(decEntry?.ledger || decEntry?.fallbackBase || null);

    setMonthlySeries(
      results.map(({ meta, ledger, fallbackBase }) => {
        const activeLedger = ledger || (meta.key === activeMonth.key ? fallbackBase : null);
        if (!activeLedger) {
          return {
            key: meta.key,
            shortLabel: meta.shortLabel,
            label: meta.label,
            paidCount: 0,
            activeCount: 0,
            netCashflow: 0,
          };
        }
        const entries = Object.values(activeLedger.entries);
        const paidCount = entries.filter((e) => e.status === 'PAGO').length;
        const activeCount = entries.filter((e) => e.status !== 'SUSPENDE').length;
        const gross = entries.reduce(
          (sum, e) => sum + (Number(e.cashAmount) || 0) + (Number(e.transferAmount) || 0),
          0,
        );
        const expenses = activeLedger.expenses.reduce(
          (sum, x) => sum + (Number(x.amount) || 0),
          0,
        );
        return {
          key: meta.key,
          shortLabel: meta.shortLabel,
          label: meta.label,
          paidCount,
          activeCount,
          netCashflow: gross - expenses,
        };
      }),
    );
  }, []);

  useEffect(() => {
    if (!activeCoach || subTab !== 'resumen') return;
    void refreshOverviewLedgers(clients);
  }, [activeCoach, clients, subTab, refreshOverviewLedgers]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginBusy(true);
    setLoginError(null);
    try {
      const coach = await authenticateCoach(loginUser, loginPass);
      if (!coach) {
        setLoginError('Usuario o contraseña incorrectos, o la cuenta está inactiva.');
        return;
      }
      const allCoaches = await loadCoaches();
      setCoaches(allCoaches);
      setActiveCoach(coach);
      setNextUsername(coach.username);
      setLoginPass('');
      setSubTab('resumen');
      setFeedback(null);
      onCoachLoggedIn?.();
    } finally {
      setLoginBusy(false);
    }
  };

  const handleLogoutCoach = () => {
    clearSessionCoach();
    setActiveCoach(null);
    setFeedback(null);
  };

  const createClientRecord = async (input: {
    dni: string;
    fullName: string;
    planName: string;
    monthlyFee: number;
    dueDate: string;
    phone: string;
  }): Promise<boolean> => {
    const rawDni = cleanDni(input.dni);
    if (rawDni.length > 0 && rawDni.length < 6) {
      setFeedback({
        type: 'err',
        text: 'Si ingresás un DNI, debe tener al menos 6 dígitos (o dejalo vacío).',
      });
      return false;
    }
    if (!input.fullName.trim()) {
      setFeedback({ type: 'err', text: 'Completá el nombre del alumno.' });
      return false;
    }

    let dni = rawDni;
    if (!dni) {
      let maxNum = 90010123;
      for (const c of clients) {
        if (/^9001\d{4}$/.test(c.dni)) {
          const n = Number(c.dni);
          if (n >= maxNum) maxNum = n + 1;
        }
      }
      dni = String(maxNum);
    }

    setLoading(true);
    setFeedback(null);
    try {
      const dueDay = parseInt(input.dueDate.split('-')[2] || '10', 10) || 10;
      const client: ClientProfile = {
        dni,
        fullName: input.fullName.trim(),
        planName: input.planName.trim() || 'Planificación 1 · Fuerza Base',
        planNumber: 1,
        cycleLabel: 'Diciembre 2026',
        objective: 'Fuerza general y control motor',
        coachName: activeCoach?.fullName || 'REACTIVE',
        active: true,
        monthlyFee: Math.max(0, Number(input.monthlyFee) || 0),
        currency: 'ARS',
        dueDay,
        nextDueDate: input.dueDate,
        paymentStatus: 'al_dia',
        updatedAt: new Date().toISOString(),
      };

      if (input.phone.trim()) saveClientPhone(dni, input.phone.trim());

      const baseRoutines: RoutineDay[] = cloneRoutineDaysFresh(
        SEED_ROUTINES['40123456'] || [],
        dni,
        `PLANIFICACIÓN 1 - ${client.fullName.toUpperCase()}`,
      );

      await upsertClient(client, { phone: input.phone });
      await saveClientRoutineDaysToD1(dni, baseRoutines, client, true);
      await clearClientWeightLogs(dni);

      await refreshClients();
      onClientDataChanged?.(dni);
      setFeedback({
        type: 'ok',
        text: isProvisoryDni(dni)
          ? `Alumno ${client.fullName} guardado en D1 (sin DNI asignado) con su rutina base.`
          : `Alumno ${client.fullName} (DNI ${dni}) guardado en D1 con su rutina base.`,
      });
      return true;
    } catch (error) {
      setFeedback({
        type: 'err',
        text: error instanceof Error ? error.message.slice(0, 140) : 'Error al crear alumno.',
      });
      return false;
    } finally {
      setLoading(false);
    }
  };

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await createClientRecord({
      dni: newDni,
      fullName: newName,
      planName: newPlan,
      monthlyFee: Math.max(0, Number(newFee) || 0),
      dueDate: newDueDate,
      phone: newPhone,
    });
    if (ok) {
      setNewDni('');
      setNewName('');
      setNewPhone('');
      setShowCreate(false);
    }
  };

  const handleSyncClientStatus = async (
    dni: string,
    nextStatus: PaymentStatus,
    paymentDetails?: {
      amount?: number;
      method?: string;
      periodKey?: string;
      cashflowStatus?: 'PAGO' | 'DEBE' | 'SUSPENDE' | 'PENDIENTE';
    },
  ) => {
    const target = clients.find((c) => c.dni === dni);
    if (!target) return;
    const now = new Date();
    const ym =
      paymentDetails?.periodKey ||
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const [ymYear, ymMonth] = ym.split('-').map((n) => parseInt(n, 10) || 0);
    const dueDay = target.dueDay || 10;
    const dueIso =
      ymYear && ymMonth ? makeMonthDueDateIso(ymYear, ymMonth, dueDay) : target.nextDueDate;
    const nextDueIso =
      paymentDetails?.cashflowStatus === 'PAGO' && ymYear && ymMonth
        ? addOneMonthDueDateIso(ymYear, ymMonth, dueDay)
        : dueIso;
    const nextActive =
      paymentDetails?.cashflowStatus !== undefined
        ? paymentDetails.cashflowStatus !== 'SUSPENDE'
        : target.active;

    const updated: ClientProfile = {
      ...target,
      active: nextActive,
      paymentStatus: nextStatus,
      nextDueDate: nextDueIso,
      updatedAt: new Date().toISOString(),
    };
    setClients((prev) => prev.map((c) => (c.dni === dni ? updated : c)));
    try {
      const recordStatus =
        nextStatus === 'al_dia'
          ? 'pagado'
          : nextStatus === 'vencido'
          ? 'vencido'
          : 'pendiente';
      const paidAmount =
        paymentDetails?.amount !== undefined && paymentDetails.amount > 0
          ? paymentDetails.amount
          : updated.monthlyFee;
      await upsertPayment(
        dni,
        {
          id: `pay_${dni}_${ym}`,
          dni,
          period: ym,
          amount: paidAmount,
          currency: updated.currency,
          dueDate: dueIso,
          paidDate: nextStatus === 'al_dia' ? now.toISOString().split('T')[0] : '',
          status: recordStatus,
          method:
            paymentDetails?.method ||
            (nextStatus === 'al_dia' ? 'Caja REACTIVE' : ''),
          receiptNote: '',
        },
        nextStatus,
        'PUT',
        nextActive,
      );
      onClientDataChanged?.(dni);
      setFeedback({
        type: 'ok',
        text:
          paymentDetails?.cashflowStatus === 'SUSPENDE'
            ? `${target.fullName} marcado como SUSPENDE (se mantendrá así en el próximo mes).`
            : `Pago y estado de ${target.fullName} guardados en D1 ("${getPaymentStatusLabel(nextStatus)}").`,
      });
    } catch (error) {
      setFeedback({
        type: 'err',
        text:
          error instanceof Error
            ? error.message.slice(0, 140)
            : 'No se pudo guardar el pago en Cloudflare D1.',
      });
    }
  };

  const handleUpdateClientBasics = async (
    dni: string,
    patch: {
      fullName: string;
      phone: string;
      monthlyFee: number;
      planName: string;
      dueDay: number;
    },
  ) => {
    const target = clients.find((c) => c.dni === dni);
    if (!target) return;
    const [y, m] = (target.nextDueDate || '2026-12-10').split('-');
    const nextDueDate = `${y || '2026'}-${m || '12'}-${String(patch.dueDay).padStart(2, '0')}`;
    const updated: ClientProfile = {
      ...target,
      fullName: patch.fullName,
      monthlyFee: patch.monthlyFee,
      planName: patch.planName,
      dueDay: patch.dueDay,
      nextDueDate,
      updatedAt: new Date().toISOString(),
    };
    saveClientPhone(dni, patch.phone);
    setClients((prev) =>
      prev
        .map((c) => (c.dni === dni ? updated : c))
        .sort((a, b) => a.fullName.localeCompare(b.fullName)),
    );
    try {
      await upsertClient(updated, { phone: patch.phone });
      onClientDataChanged?.(dni);
      setFeedback({
        type: 'ok',
        text: `Datos de ${patch.fullName} actualizados en D1 (vence el día ${patch.dueDay} de cada mes).`,
      });
    } catch (error) {
      setFeedback({
        type: 'err',
        text:
          error instanceof Error
            ? error.message.slice(0, 140)
            : 'No se pudieron actualizar los datos en D1.',
      });
    }
  };

  const handleSaveRoutineDays = async (
    dni: string,
    days: RoutineDay[],
    resetWeights = false,
  ) => {
    const target = clients.find((c) => c.dni === dni);
    await saveClientRoutineDaysToD1(dni, days, target, resetWeights);
    if (resetWeights) {
      await clearClientWeightLogs(dni);
    }
    onClientDataChanged?.(dni);
  };

  const handleChangeOwnCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCoach) return;
    setFeedback(null);

    const trimmedUser = nextUsername.trim();
    if (!trimmedUser) {
      setFeedback({ type: 'err', text: 'El usuario no puede estar vacío.' });
      return;
    }

    const currentHash = await hashPassword(currPass);
    if (currentHash !== activeCoach.passwordHash) {
      setFeedback({ type: 'err', text: 'La contraseña actual no coincide.' });
      return;
    }

    if (nextPass && nextPass !== nextPassConfirm) {
      setFeedback({ type: 'err', text: 'Las nuevas contraseñas no coinciden.' });
      return;
    }

    if (nextPass && nextPass.length < 4) {
      setFeedback({ type: 'err', text: 'La nueva contraseña debe tener al menos 4 caracteres.' });
      return;
    }

    const duplicate = coaches.some(
      (c) =>
        c.id !== activeCoach.id &&
        c.username.trim().toLowerCase() === trimmedUser.toLowerCase(),
    );
    if (duplicate) {
      setFeedback({ type: 'err', text: 'Ya existe otro coach con ese nombre de usuario.' });
      return;
    }

    const newHash = nextPass ? await hashPassword(nextPass) : activeCoach.passwordHash;
    const updatedList = coaches.map((c) =>
      c.id === activeCoach.id ? { ...c, username: trimmedUser, passwordHash: newHash } : c,
    );
    saveCoaches(updatedList);
    setCoaches(updatedList);
    const updatedSelf = updatedList.find((c) => c.id === activeCoach.id) || activeCoach;
    setActiveCoach(updatedSelf);
    setCurrPass('');
    setNextPass('');
    setNextPassConfirm('');
    setFeedback({
      type: 'ok',
      text: 'Tus credenciales de acceso se actualizaron correctamente.',
    });
  };

  const handleCreateCoach = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCoach || activeCoach.role !== 'superadmin') return;
    setFeedback(null);

    const u = coachUsername.trim();
    if (!coachName.trim() || !u || coachPass.length < 4) {
      setFeedback({
        type: 'err',
        text: 'Completá nombre, usuario y una contraseña de al menos 4 caracteres.',
      });
      return;
    }

    if (coaches.some((c) => c.username.trim().toLowerCase() === u.toLowerCase())) {
      setFeedback({ type: 'err', text: 'Ese usuario ya existe en el equipo.' });
      return;
    }

    const passwordHash = await hashPassword(coachPass);
    const newCoach: CoachAccount = {
      id: `coach_${Date.now().toString(36)}`,
      username: u,
      fullName: coachName.trim(),
      specialty: coachSpecialty.trim() || 'Entrenamiento',
      role: 'coach',
      passwordHash,
      active: true,
      createdAt: new Date().toISOString().split('T')[0],
    };

    const next = [...coaches, newCoach];
    saveCoaches(next);
    setCoaches(next);
    setCoachName('');
    setCoachUsername('');
    setCoachPass('');
    setFeedback({
      type: 'ok',
      text: `Coach ${newCoach.fullName} (usuario "${newCoach.username}") creado correctamente.`,
    });
  };

  const handleToggleCoachActive = (id: string) => {
    const next = coaches.map((c) =>
      c.id === id && c.role !== 'superadmin' ? { ...c, active: !c.active } : c,
    );
    saveCoaches(next);
    setCoaches(next);
  };

  const handleDeleteCoach = (id: string) => {
    const target = coaches.find((c) => c.id === id);
    if (!target || target.role === 'superadmin') return;
    const next = coaches.filter((c) => c.id !== id);
    saveCoaches(next);
    setCoaches(next);
    setFeedback({ type: 'ok', text: `Coach ${target.fullName} eliminado del equipo.` });
  };

  if (!sessionReady) {
    return (
      <div className="w-full max-w-sm mx-auto rounded-2xl bg-[#0E1014]/90 border border-white/12 p-8 text-center text-sm text-neutral-300 shadow-2xl font-sans">
        <Loader2 className="w-5 h-5 animate-spin text-[#6EA8FF] mx-auto mb-2.5" />
        Verificando acceso...
      </div>
    );
  }

  if (!activeCoach) {
    return (
      <div className="w-full max-w-md mx-auto rounded-2xl bg-[#0E1014]/92 backdrop-blur-xl text-white border border-white/12 shadow-[0_24px_64px_rgba(0,0,0,0.65)] overflow-hidden font-sans">
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-gradient-to-r from-[#005cf8] via-white/30 to-[#C2184C]"
        />
        <div className="p-7 sm:p-8">
          <div className="flex items-center justify-between gap-3 mb-6">
            <img
              src="/assets/brand/reactive_logo_white.png"
              alt="REACTIVE"
              className="h-6 sm:h-7 w-auto object-contain"
            />
            <span className="w-9 h-9 rounded-xl bg-[#005cf8]/15 border border-[#005cf8]/30 text-[#6EA8FF] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </span>
          </div>

          <div className="mb-6">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#6EA8FF]">
              Dirección y entrenadores
            </p>
            <h1 className="mt-1.5 text-2xl sm:text-[26px] font-bold tracking-[-0.03em] text-white leading-tight">
              Panel de Coaches
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-neutral-400">
              Ingresá con tu usuario y contraseña para gestionar el club.
            </p>
          </div>

          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="coach-login-user"
                className="block text-xs font-medium text-neutral-300 mb-1.5"
              >
                Usuario
              </label>
              <input
                id="coach-login-user"
                type="text"
                required
                autoComplete="username"
                value={loginUser}
                onChange={(e) => setLoginUser(e.target.value)}
                placeholder="admin"
                className="w-full h-12 px-4 rounded-xl bg-[#0A0A0C] border border-white/15 focus:border-[#005cf8] focus:ring-2 focus:ring-[#005cf8]/25 focus:outline-none text-sm text-white placeholder:text-neutral-500 transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="coach-login-pass"
                className="block text-xs font-medium text-neutral-300 mb-1.5"
              >
                Contraseña
              </label>
              <div className="relative">
                <input
                  id="coach-login-pass"
                  type={showLoginPass ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={loginPass}
                  onChange={(e) => setLoginPass(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-12 px-4 pr-11 rounded-xl bg-[#0A0A0C] border border-white/15 focus:border-[#005cf8] focus:ring-2 focus:ring-[#005cf8]/25 focus:outline-none text-sm text-white placeholder:text-neutral-500 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPass((v) => !v)}
                  aria-label={showLoginPass ? 'Ocultar contraseña' : 'Ver contraseña'}
                  className="absolute right-0 top-0 h-12 w-11 flex items-center justify-center text-neutral-400 hover:text-white transition-colors"
                >
                  {showLoginPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {loginError && (
              <p
                className="rounded-xl text-xs font-medium text-[#FCA5A5] bg-red-500/10 border border-red-500/35 px-3.5 py-2.5"
                role="alert"
              >
                {loginError}
              </p>
            )}

            <button
              type="submit"
              disabled={loginBusy}
              className="w-full h-12 rounded-xl bg-[#005cf8] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#004ad1] transition-colors disabled:opacity-60"
            >
              {loginBusy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Ingresando...
                </>
              ) : (
                <>
                  Ingresar al panel
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <p className="mt-6 pt-4 border-t border-white/10 text-[11px] text-neutral-400 leading-relaxed">
            Acceso inicial: usuario <strong className="text-white font-semibold">admin</strong> y
            contraseña <strong className="text-white font-semibold">admin</strong>. Podés cambiarla
            desde <strong className="text-white font-semibold">Coach y claves</strong>.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 print:space-y-0 font-sans">
      {/* Header Toolbar & Practical Top Navigation */}
      <section className="no-print bg-[#0A0A0C] text-white border border-white/10 rounded-2xl overflow-hidden shadow-lg">
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-gradient-to-r from-[#005cf8] via-white/30 to-[#C2184C]"
        />
        <div className="px-5 sm:px-6 pt-5 pb-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="hidden sm:flex w-10 h-10 rounded-xl bg-[#005cf8]/15 border border-[#005cf8]/30 text-[#6EA8FF] items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-white leading-tight truncate">
                Panel de Coaches
              </h2>
              <p className="text-xs text-neutral-400 mt-0.5 truncate">
                {activeCoach.fullName} · @{activeCoach.username} ·{' '}
                {activeCoach.role === 'superadmin' ? 'Superadmin' : 'Coach'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenCheckIn && (
              <button
                type="button"
                onClick={onOpenCheckIn}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#005cf8] hover:bg-[#004ad1] text-xs font-semibold text-white whitespace-nowrap shrink-0 transition-colors"
              >
                <QrCode className="w-3.5 h-3.5" />
                Check-In QR
              </button>
            )}
            <button
              type="button"
              onClick={handleLogoutCoach}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-neutral-200 hover:text-white whitespace-nowrap shrink-0 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Salir
            </button>
          </div>
        </div>

        {/* Clean Single-Row Section Tabs */}
        <nav
          aria-label="Secciones del panel de coaches"
          className="px-4 sm:px-5 py-2 border-t border-white/10 flex items-center gap-1.5 overflow-x-auto bg-[#111318]"
        >
          {(
            [
              { id: 'resumen', label: 'Resumen', icon: LayoutDashboard },
              { id: 'pagos', label: 'Pagos', icon: CreditCard },
              { id: 'alumnos', label: 'Alumnos', icon: Users },
              { id: 'rutinas', label: 'Rutinas', icon: ClipboardPenLine },
              { id: 'catalogo', label: 'Catálogo de ejercicios', icon: BookOpen },
              { id: 'evaluaciones', label: 'Evaluaciones', icon: Activity },
              {
                id: 'coaches',
                label: activeCoach.role === 'superadmin' ? 'Coach y claves' : 'Mi clave',
                icon: KeyRound,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSubTab(item.id);
                  if (item.id === 'alumnos') {
                    setDirectoryFilter('all');
                  }
                }}
                className={`relative inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#005cf8] text-white font-semibold shadow-sm'
                    : 'text-neutral-400 hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </section>

      {feedback && (
        <div
          className={`no-print rounded-xl px-4 py-3 text-xs font-medium border ${
            feedback.type === 'ok'
              ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
              : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* ---------------- TAB: RESUMEN GENERAL ---------------- */}
      {subTab === 'resumen' && (
        <CoachOverviewDashboard
          clients={clients}
          currentMonthLabel={OVERVIEW_MONTHS[0].label}
          currentLedger={currentLedger}
          monthlySeries={monthlySeries}
          onNavigateTab={(targetTab, options) => {
            if (options?.clientFilter) {
              setDirectoryFilter(options.clientFilter);
            }
            if (options?.clientDni) {
              setPlannerClientDni(options.clientDni);
            }
            setSubTab(targetTab);
          }}
          onOpenClientByDni={onOpenClientByDni}
        />
      )}

      {/* ---------------- TAB: PAGOS (Registro de pagos) ---------------- */}
      {subTab === 'pagos' && (
        <div className="space-y-4">
          {showCreate && (
            <form
              onSubmit={handleCreateClient}
              className="bg-white border border-neutral-900 p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#111315]">Alta de nuevo alumno</h3>
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="text-xs text-neutral-500 hover:text-[#111315]"
                >
                  Cerrar
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <input
                  type="text"
                  inputMode="numeric"
                  value={newDni}
                  onChange={(e) => setNewDni(cleanDni(e.target.value))}
                  placeholder="DNI (opcional por ahora)"
                  className="h-10 px-3 border border-neutral-300 text-sm font-mono focus:outline-none focus:border-[#005cf8]"
                />
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Nombre completo"
                  className="h-10 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-[#005cf8]"
                />
                <input
                  type="text"
                  value={newPlan}
                  onChange={(e) => setNewPlan(e.target.value)}
                  placeholder="Plan"
                  className="h-10 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-[#005cf8]"
                />
                <input
                  type="number"
                  value={newFee}
                  onChange={(e) => setNewFee(e.target.value)}
                  placeholder="Cuota mensual (ARS)"
                  className="h-10 px-3 border border-neutral-300 text-sm font-mono focus:outline-none focus:border-[#005cf8]"
                />
                <input
                  type="date"
                  value={newDueDate}
                  onChange={(e) => setNewDueDate(e.target.value)}
                  className="h-10 px-3 border border-neutral-300 text-sm font-mono focus:outline-none focus:border-[#005cf8]"
                />
                <input
                  type="text"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="WhatsApp (ej: 54911...)"
                  className="h-10 px-3 border border-neutral-300 text-sm font-mono focus:outline-none focus:border-[#005cf8]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="px-4 py-2 bg-[#005cf8] text-white text-xs font-semibold hover:bg-[#004ad1]"
              >
                Guardar alumno
              </button>
            </form>
          )}

          <MonthlyCashflowSheet
            clients={clients}
            onSyncClientStatus={handleSyncClientStatus}
            onUpdateClientBasics={handleUpdateClientBasics}
            onOpenClientByDni={onOpenClientByDni}
            onToggleNewClient={() => setShowCreate((v) => !v)}
            ledgerRefreshKey={ledgerRefreshKey}
          />
        </div>
      )}

      {/* ---------------- TAB: ALUMNOS (Todos los alumnos) ---------------- */}
      {subTab === 'alumnos' && (
        <CoachClientsDirectory
          clients={clients}
          initialFilter={directoryFilter}
          loading={loading}
          onCreateClient={createClientRecord}
          onUpdateClientBasics={handleUpdateClientBasics}
          onOpenClientByDni={onOpenClientByDni}
          onPlanClientRoutine={(dni) => {
            setPlannerClientDni(dni);
            setSubTab('rutinas');
          }}
          onSyncDecemberRoster={handleManualSyncDecemberRoster}
        />
      )}

      {/* ---------------- TAB: RUTINAS (Planificador + Plantillas BASE) ---------------- */}
      {subTab === 'rutinas' && (
        <RoutineBuilder
          clients={clients}
          catalog={catalog}
          onChangeCatalog={(next) => {
            setCatalog(next);
            saveExerciseCatalog(next);
          }}
          folders={folders}
          onChangeFolders={setFolders}
          onSaveRoutineDays={handleSaveRoutineDays}
          onAssignedFromTemplates={(dni, msg) => {
            onClientDataChanged?.(dni);
            setFeedback({ type: 'ok', text: msg });
          }}
          onPreviewClient={onOpenClientByDni}
          initialClientDni={plannerClientDni}
          hideCatalogTab
        />
      )}

      {/* ---------------- TAB: CATÁLOGO DE EJERCICIOS ---------------- */}
      {subTab === 'catalogo' && (
        <ExerciseCatalog
          catalog={catalog}
          onChangeCatalog={(next) => {
            setCatalog(next);
            saveExerciseCatalog(next);
          }}
        />
      )}

      {/* ---------------- TAB: EVALUACIONES ---------------- */}
      {subTab === 'evaluaciones' && (
        <EvaluationsManager
          clients={clients}
          onPreviewClient={onOpenClientByDni}
        />
      )}

      {/* ---------------- TAB: COACHES Y CLAVE ---------------- */}
      {subTab === 'coaches' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleChangeOwnCredentials}
            className="lg:col-span-5 bg-white border border-neutral-200 p-6 space-y-4"
          >
            <div>
              <h3 className="font-sheet italic text-xl font-extrabold uppercase tracking-wide text-[#111315]">
                Cambiar mi usuario y clave
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                Confirmá tu contraseña actual para guardar los cambios.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-1">
                Usuario de acceso
              </label>
              <input
                type="text"
                required
                value={nextUsername}
                onChange={(e) => setNextUsername(e.target.value)}
                className="w-full h-10 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-[#005cf8]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-1">
                Contraseña actual
              </label>
              <input
                type="password"
                required
                value={currPass}
                onChange={(e) => setCurrPass(e.target.value)}
                className="w-full h-10 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-[#005cf8]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-1">
                Nueva contraseña (opcional si solo cambiás usuario)
              </label>
              <input
                type="password"
                value={nextPass}
                onChange={(e) => setNextPass(e.target.value)}
                placeholder="Mínimo 4 caracteres"
                className="w-full h-10 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-[#005cf8]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-neutral-600 mb-1">
                Repetir nueva contraseña
              </label>
              <input
                type="password"
                value={nextPassConfirm}
                onChange={(e) => setNextPassConfirm(e.target.value)}
                className="w-full h-10 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-[#005cf8]"
              />
            </div>

            <button
              type="submit"
              className="w-full h-10 bg-[#0A0A0C] text-white text-xs font-semibold hover:bg-neutral-800"
            >
              Actualizar mis datos
            </button>
          </form>

          {activeCoach.role === 'superadmin' && (
            <div className="lg:col-span-7 space-y-6">
              <form
                onSubmit={handleCreateCoach}
                className="bg-white border border-neutral-200 p-6 space-y-4"
              >
                <div className="flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-[#005cf8]" />
                  <h3 className="font-sheet italic text-xl font-extrabold uppercase tracking-wide text-[#111315]">
                    Alta de nuevo coach
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <input
                    type="text"
                    required
                    value={coachName}
                    onChange={(e) => setCoachName(e.target.value)}
                    placeholder="Nombre completo"
                    className="h-10 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-[#005cf8]"
                  />
                  <input
                    type="text"
                    required
                    value={coachUsername}
                    onChange={(e) => setCoachUsername(e.target.value)}
                    placeholder="Usuario (ej: smedina)"
                    className="h-10 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-[#005cf8]"
                  />
                  <input
                    type="text"
                    value={coachSpecialty}
                    onChange={(e) => setCoachSpecialty(e.target.value)}
                    placeholder="Especialidad"
                    className="h-10 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-[#005cf8]"
                  />
                  <input
                    type="password"
                    required
                    value={coachPass}
                    onChange={(e) => setCoachPass(e.target.value)}
                    placeholder="Contraseña inicial (mín. 4)"
                    className="h-10 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-[#005cf8]"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#005cf8] text-white text-xs font-semibold hover:bg-[#004ad1]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Agregar coach
                </button>
              </form>

              <section className="bg-white border border-neutral-200 overflow-hidden">
                <div className="px-5 py-3 bg-[#0A0A0C] text-white">
                  <span className="font-sheet italic text-sm uppercase tracking-wider font-bold">
                    Equipo habilitado ({coaches.length})
                  </span>
                </div>
                <div className="divide-y divide-neutral-200">
                  {coaches.map((c) => (
                    <div
                      key={c.id}
                      className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[#111315]">
                            {c.fullName}
                          </span>
                          <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 bg-neutral-100 text-neutral-700 border border-neutral-200">
                            {c.role === 'superadmin' ? 'Superadmin' : 'Coach'}
                          </span>
                          {!c.active && (
                            <span className="text-[10px] font-medium text-[#B91C1C]">
                              Inactivo
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-neutral-500 mt-0.5">
                          @{c.username} · {c.specialty}
                        </p>
                      </div>

                      {c.role !== 'superadmin' && (
                        <div className="flex items-center gap-3 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleCoachActive(c.id)}
                            className="text-xs font-medium text-neutral-700 hover:text-[#111315] hover:underline"
                          >
                            {c.active ? 'Desactivar' : 'Activar'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCoach(c.id)}
                            aria-label={`Eliminar a ${c.fullName}`}
                            className="p-1.5 text-neutral-400 hover:text-[#B91C1C]"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
