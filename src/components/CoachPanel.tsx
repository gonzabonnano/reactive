import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ClipboardPenLine,
  Cloud,
  CloudUpload,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Plus,
  ShieldCheck,
  Table2,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import { SEED_ROUTINES } from '../data/seedData';
import {
  authenticateCoach,
  clearSessionCoach,
  getSessionCoach,
  hashPassword,
  loadCoaches,
  loadExerciseCatalog,
  loadLocalClients,
  loadTemplateFolders,
  saveClientPhone,
  saveCoaches,
  saveExerciseCatalog,
  saveLocalClient,
  saveLocalRoutinesForClient,
} from '../lib/adminStore';
import {
  listAllClients,
  seedDemoDataToFirestore,
  upsertClient,
  upsertRoutineDay,
} from '../lib/gymService';
import { ADMIN_EMAIL, auth, googleProvider } from '../lib/firebase';
import { cleanDni, getPaymentStatusLabel } from '../lib/utils';
import {
  CatalogExercise,
  ClientProfile,
  CoachAccount,
  PaymentStatus,
  RoutineDay,
  TemplateFolder,
} from '../types';
import { EvaluationsManager } from './EvaluationsManager';
import { MonthlyCashflowSheet } from './MonthlyCashflowSheet';
import { RoutineBuilder } from './RoutineBuilder';

type CoachSubTab = 'caja' | 'planificar' | 'evaluaciones' | 'coaches';

interface CoachPanelProps {
  onOpenClientByDni: (dni: string) => void;
  onClientDataChanged?: (dni: string) => void;
  onCoachLoggedIn?: () => void;
}

export const CoachPanel: React.FC<CoachPanelProps> = ({
  onOpenClientByDni,
  onClientDataChanged,
  onCoachLoggedIn,
}) => {
  const [sessionReady, setSessionReady] = useState(false);
  const [activeCoach, setActiveCoach] = useState<CoachAccount | null>(null);
  const [coaches, setCoaches] = useState<CoachAccount[]>([]);
  const [subTab, setSubTab] = useState<CoachSubTab>('caja');

  // Login form
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Optional Google cloud sync session
  const [cloudUser, setCloudUser] = useState<User | null>(null);

  // Domain state
  const [clients, setClients] = useState<ClientProfile[]>([]);
  const [catalog, setCatalog] = useState<CatalogExercise[]>([]);
  const [folders, setFolders] = useState<TemplateFolder[]>([]);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Quick Create Client Form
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
      const [session, allCoaches] = await Promise.all([getSessionCoach(), loadCoaches()]);
      if (!mounted) return;
      setCoaches(allCoaches);
      setActiveCoach(session);
      if (session) setNextUsername(session.username);
      setCatalog(loadExerciseCatalog());
      setFolders(loadTemplateFolders());
      setSessionReady(true);
    })();
    const unsub = onAuthStateChanged(auth, (current) => {
      setCloudUser(current);
    });
    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  const isCloudAdmin = Boolean(
    cloudUser &&
      cloudUser.emailVerified &&
      cloudUser.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase(),
  );

  const refreshClients = useCallback(async () => {
    const localList = loadLocalClients();
    if (!isCloudAdmin) {
      setClients(localList);
      return;
    }

    setLoading(true);
    try {
      const cloudList = await listAllClients();
      const map = new Map<string, ClientProfile>();
      for (const c of localList) map.set(c.dni, c);
      for (const c of cloudList) map.set(c.dni, c);
      setClients(
        Array.from(map.values()).sort((a, b) => a.fullName.localeCompare(b.fullName)),
      );
    } catch {
      setClients(localList);
    } finally {
      setLoading(false);
    }
  }, [isCloudAdmin]);

  useEffect(() => {
    if (sessionReady && activeCoach) {
      refreshClients();
    }
  }, [sessionReady, activeCoach, refreshClients]);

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
      setSubTab('caja');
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

  const handleCloudConnect = async () => {
    setFeedback(null);
    try {
      await signInWithPopup(auth, googleProvider);
      setFeedback({
        type: 'ok',
        text: 'Cuenta de Google conectada para sincronizar datos en la nube.',
      });
    } catch (error) {
      setFeedback({
        type: 'err',
        text:
          error instanceof Error
            ? error.message.slice(0, 140)
            : 'No se pudo conectar con Google.',
      });
    }
  };

  const handleSeedCloud = async () => {
    if (!isCloudAdmin) return;
    setLoading(true);
    setFeedback(null);
    try {
      const count = await seedDemoDataToFirestore();
      await refreshClients();
      setFeedback({
        type: 'ok',
        text: `Se sincronizaron ${count} registros de ejemplo en la nube.`,
      });
    } catch (error) {
      setFeedback({
        type: 'err',
        text: error instanceof Error ? error.message.slice(0, 160) : 'Error al sincronizar.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    const dni = cleanDni(newDni);
    if (dni.length < 6 || !newName.trim()) {
      setFeedback({ type: 'err', text: 'Completá un DNI válido y el nombre del alumno.' });
      return;
    }

    setLoading(true);
    setFeedback(null);
    try {
      const dueDay = parseInt(newDueDate.split('-')[2] || '10', 10) || 10;
      const client: ClientProfile = {
        dni,
        fullName: newName.trim(),
        planName: newPlan.trim() || 'Planificación 1 · Fuerza Base',
        planNumber: 1,
        cycleLabel: 'Diciembre 2026',
        objective: 'Fuerza general y control motor',
        coachName: activeCoach?.fullName || 'REACTIVE',
        active: true,
        monthlyFee: Math.max(0, Number(newFee) || 0),
        currency: 'ARS',
        dueDay,
        nextDueDate: newDueDate,
        paymentStatus: 'al_dia',
        updatedAt: new Date().toISOString(),
      };

      saveLocalClient(client);
      if (newPhone.trim()) saveClientPhone(dni, newPhone.trim());

      const baseRoutines: RoutineDay[] = (SEED_ROUTINES['40123456'] || []).map((day) => ({
        ...JSON.parse(JSON.stringify(day)),
        dni,
        planLabel: `PLANIFICACIÓN 1 - ${client.fullName.toUpperCase()}`,
      }));
      saveLocalRoutinesForClient(dni, baseRoutines);

      if (isCloudAdmin) {
        await upsertClient(client, { phone: newPhone });
        for (const day of baseRoutines) {
          await upsertRoutineDay(dni, day);
        }
      }

      setNewDni('');
      setNewName('');
      setNewPhone('');
      setShowCreate(false);
      await refreshClients();
      onClientDataChanged?.(dni);
      setFeedback({
        type: 'ok',
        text: `Alumno ${client.fullName} (DNI ${dni}) agregado a Caja y Cuotas con su rutina base.`,
      });
    } catch (error) {
      setFeedback({
        type: 'err',
        text: error instanceof Error ? error.message.slice(0, 140) : 'Error al crear alumno.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSyncClientStatus = async (dni: string, nextStatus: PaymentStatus) => {
    const target = clients.find((c) => c.dni === dni);
    if (!target) return;
    const updated: ClientProfile = {
      ...target,
      paymentStatus: nextStatus,
      updatedAt: new Date().toISOString(),
    };
    saveLocalClient(updated);
    setClients((prev) => prev.map((c) => (c.dni === dni ? updated : c)));
    if (isCloudAdmin) {
      try {
        await upsertClient(updated);
      } catch {
        // Keep local sync intact
      }
    }
    onClientDataChanged?.(dni);
    setFeedback({
      type: 'ok',
      text: `Estado de ${target.fullName} sincronizado con su tarjeta de membresía: "${getPaymentStatusLabel(nextStatus)}".`,
    });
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
    saveLocalClient(updated);
    saveClientPhone(dni, patch.phone);
    setClients((prev) =>
      prev
        .map((c) => (c.dni === dni ? updated : c))
        .sort((a, b) => a.fullName.localeCompare(b.fullName)),
    );
    if (isCloudAdmin) {
      try {
        await upsertClient(updated, { phone: patch.phone });
      } catch {
        // Local update remains intact
      }
    }
    onClientDataChanged?.(dni);
    setFeedback({
      type: 'ok',
      text: `Datos de ${patch.fullName} actualizados (vence el día ${patch.dueDay} de cada mes).`,
    });
  };

  const handleSaveRoutineDays = async (dni: string, days: RoutineDay[]) => {
    saveLocalRoutinesForClient(dni, days);
    if (isCloudAdmin) {
      for (const d of days) {
        await upsertRoutineDay(dni, d);
      }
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
      <div className="bg-white border border-neutral-200 p-10 text-center text-sm text-neutral-500">
        Verificando acceso...
      </div>
    );
  }

  if (!activeCoach) {
    return (
      <div className="max-w-md mx-auto bg-white border border-neutral-200 shadow-sm">
        <div className="h-1 bg-[#005cf8]" />
        <div className="p-7 sm:p-8">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-10 h-10 bg-[#0A0A0C] text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-sheet italic text-2xl font-extrabold uppercase tracking-wide text-[#111315] leading-none">
                Panel de Coaches
              </h2>
              <p className="text-xs text-neutral-500 mt-1">
                Acceso exclusivo para dirección y entrenadores
              </p>
            </div>
          </div>

          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="coach-login-user"
                className="block text-xs font-semibold text-neutral-700 mb-1"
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
                className="w-full h-11 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-[#005cf8]"
              />
            </div>

            <div>
              <label
                htmlFor="coach-login-pass"
                className="block text-xs font-semibold text-neutral-700 mb-1"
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
                  className="w-full h-11 px-3 pr-10 border border-neutral-300 text-sm focus:outline-none focus:border-[#005cf8]"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPass((v) => !v)}
                  aria-label={showLoginPass ? 'Ocultar contraseña' : 'Ver contraseña'}
                  className="absolute right-0 top-0 h-11 w-10 flex items-center justify-center text-neutral-400 hover:text-neutral-700"
                >
                  {showLoginPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {loginError && (
              <p className="text-xs font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] px-3 py-2">
                {loginError}
              </p>
            )}

            <button
              type="submit"
              disabled={loginBusy}
              className="w-full h-11 bg-[#005cf8] text-white text-sm font-semibold hover:bg-[#004ad1] transition-colors disabled:opacity-60"
            >
              {loginBusy ? 'Ingresando...' : 'Ingresar al panel'}
            </button>
          </form>

          <p className="mt-5 pt-4 border-t border-neutral-100 text-[11px] text-neutral-500 leading-relaxed">
            Acceso inicial de superadmin: usuario{' '}
            <strong className="font-mono text-[#111315]">admin</strong> y contraseña{' '}
            <strong className="font-mono text-[#111315]">admin</strong>. Podés cambiarla y
            sumar nuevos coaches desde <strong className="text-[#111315]">Coaches y clave</strong>.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <section className="bg-white border border-neutral-200 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-sheet italic text-2xl font-extrabold uppercase tracking-wide text-[#111315] leading-none">
                Panel de Coaches
              </h2>
              <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 bg-[#0A0A0C] text-white">
                {activeCoach.role === 'superadmin' ? 'Superadmin' : 'Coach'}
              </span>
            </div>
            <p className="text-xs text-neutral-500 mt-1">
              {activeCoach.fullName} · @{activeCoach.username}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isCloudAdmin ? (
              <button
                type="button"
                onClick={handleCloudConnect}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-neutral-300 bg-white text-xs font-medium text-neutral-700 hover:border-[#111315] whitespace-nowrap"
              >
                <Cloud className="w-3.5 h-3.5" />
                Sincronizar nube (Google)
              </button>
            ) : (
              <div className="inline-flex items-center gap-2">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleSeedCloud}
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-neutral-300 bg-white text-xs font-medium text-[#111315] hover:border-[#111315] whitespace-nowrap"
                >
                  <CloudUpload className="w-3.5 h-3.5" />
                  Subir ejemplos
                </button>
                <button
                  type="button"
                  onClick={() => signOut(auth)}
                  className="text-xs text-neutral-500 hover:text-[#111315] whitespace-nowrap"
                >
                  Desconectar nube
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleLogoutCoach}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-neutral-200 text-xs font-medium text-neutral-600 hover:text-[#111315] hover:border-neutral-400 whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Salir
            </button>
          </div>
        </div>

        {/* Section Tabs */}
        <div className="pt-3 border-t border-neutral-200 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSubTab('caja')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border transition-colors whitespace-nowrap ${
                subTab === 'caja'
                  ? 'bg-[#0A0A0C] text-white border-[#0A0A0C]'
                  : 'bg-white text-neutral-700 border-neutral-300 hover:border-[#0A0A0C]'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              Caja y Cuotas
            </button>

            <button
              type="button"
              onClick={() => setSubTab('evaluaciones')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border transition-colors whitespace-nowrap ${
                subTab === 'evaluaciones'
                  ? 'bg-[#0A0A0C] text-white border-[#0A0A0C]'
                  : 'bg-white text-neutral-700 border-neutral-300 hover:border-[#0A0A0C]'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              Evaluaciones
            </button>

            <button
              type="button"
              onClick={() => setSubTab('coaches')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border transition-colors whitespace-nowrap ${
                subTab === 'coaches'
                  ? 'bg-[#0A0A0C] text-white border-[#0A0A0C]'
                  : 'bg-white text-neutral-700 border-neutral-300 hover:border-[#0A0A0C]'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              {activeCoach.role === 'superadmin' ? 'Coaches y clave' : 'Mi clave'}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setSubTab('planificar')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'planificar'
                ? 'bg-[#004ad1] text-white ring-2 ring-[#005cf8]/30'
                : 'bg-[#005cf8] text-white hover:bg-[#004ad1]'
            }`}
          >
            <ClipboardPenLine className="w-3.5 h-3.5" />
            Planificar rutinas
          </button>
        </div>
      </section>

      {feedback && (
        <div
          className={`px-4 py-3 text-xs font-medium border ${
            feedback.type === 'ok'
              ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
              : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* ---------------- TAB: CAJA Y CUOTAS (Excel-style) ---------------- */}
      {subTab === 'caja' && (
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
                  required
                  inputMode="numeric"
                  value={newDni}
                  onChange={(e) => setNewDni(cleanDni(e.target.value))}
                  placeholder="DNI (ej: 39111222)"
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
          />
        </div>
      )}

      {/* ---------------- TAB: PLANIFICAR RUTINAS (includes Plantillas BASE & Catálogo) ---------------- */}
      {subTab === 'planificar' && (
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
        />
      )}

      {/* ---------------- TAB: EVALUACIONES (Salto CMJ, RM, gráficos) ---------------- */}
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
