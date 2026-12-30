import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Flame,
  Home,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { AvatarCropModal } from './components/AvatarCropModal';
import { BodyCompositionView } from './components/BodyCompositionView';
import { CheckInKioskPage } from './components/CheckInKioskPage';
import { CoachPanel } from './components/CoachPanel';
import { DniLogin } from './components/DniLogin';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExerciseModal } from './components/ExerciseModal';
import { KettlebellIcon } from './components/KettlebellIcon';
import { LandingPage } from './components/LandingPage';
import { MembershipCard, PlanProgressBar } from './components/MembershipCard';
import { PaymentsView } from './components/PaymentsView';
import { ProgressView } from './components/ProgressView';
import { RoutineSheet } from './components/RoutineSheet';
import { StudentHomeView } from './components/StudentHomeView';
import { StudentSettingsMenu } from './components/StudentSettingsMenu';
import {
  clearSessionCoach,
  fetchClientAvatarFromD1,
  getSessionCoach,
  loadClientAvatar,
  saveClientAvatarToD1,
} from './lib/adminStore';
import { toLocalIsoDate } from './lib/attendanceUtils';
import { daysUntilDate, formatDateEs } from './lib/utils';
import {
  checkCloudConnection,
  DataSourceMode,
  deleteAttendanceLog,
  fetchClientAttendanceLogs,
  lookupClientByDni,
  saveWeightLog,
  upsertAttendanceLog,
} from './lib/gymService';
import {
  AppTab,
  AttendanceRecord,
  AttendanceSource,
  ClientProfile,
  ExerciseItem,
  PaymentRecord,
  PlanCoverSheet,
  RoutineDay,
  WeightLog,
} from './types';

const LAST_DNI_KEY = 'rtc_last_dni';
const NAV_STATE_KEY = 'rtc_nav_state_v1';

type ViewMode = 'home' | 'portal' | 'coach' | 'checkin';

interface PersistedNavState {
  viewMode: ViewMode;
  activeTab: AppTab;
  activeDayCode: string;
  previewingAsCoach: boolean;
  previewDni: string | null;
}

function isValidAppTab(val: string | null | undefined): val is AppTab {
  return (
    val === 'inicio' ||
    val === 'rutina' ||
    val === 'pagos' ||
    val === 'progreso' ||
    val === 'composicion'
  );
}

function loadInitialNavState(): PersistedNavState {
  const defaults: PersistedNavState = {
    viewMode: 'home',
    activeTab: 'inicio',
    activeDayCode: 'C',
    previewingAsCoach: false,
    previewDni: null,
  };

  let stored: Partial<PersistedNavState> = {};
  try {
    const raw = sessionStorage.getItem(NAV_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        stored = parsed as Partial<PersistedNavState>;
      }
    }
  } catch {
    // Ignore storage errors
  }

  let pathMode: ViewMode | null = null;
  let urlTab: AppTab | null = null;
  let urlDay: string | null = null;
  let urlPreviewDni: string | null = null;

  if (typeof window !== 'undefined') {
    const path = window.location.pathname.toLowerCase();
    if (path.startsWith('/checkin') || path.startsWith('/check-in')) pathMode = 'checkin';
    else if (path.startsWith('/coach')) pathMode = 'coach';
    else if (path.startsWith('/portal')) pathMode = 'portal';

    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    if (isValidAppTab(tabParam)) urlTab = tabParam;
    const diaParam = params.get('dia');
    if (diaParam) urlDay = diaParam;
    const previewParam = params.get('preview');
    if (previewParam) urlPreviewDni = previewParam;
  }

  const storedMode: ViewMode =
    stored.viewMode === 'coach' ||
    stored.viewMode === 'portal' ||
    stored.viewMode === 'checkin' ||
    stored.viewMode === 'home'
      ? stored.viewMode
      : 'home';

  const resolvedViewMode: ViewMode = pathMode ?? storedMode;
  const resolvedTab: AppTab = urlTab ?? (isValidAppTab(stored.activeTab) ? stored.activeTab : defaults.activeTab);
  const resolvedDay = urlDay ?? (typeof stored.activeDayCode === 'string' && stored.activeDayCode ? stored.activeDayCode : defaults.activeDayCode);
  const resolvedPreviewDni = urlPreviewDni ?? (typeof stored.previewDni === 'string' && stored.previewDni ? stored.previewDni : null);
  const resolvedPreviewing =
    resolvedViewMode === 'portal' &&
    Boolean(urlPreviewDni || (stored.previewingAsCoach && resolvedPreviewDni));

  return {
    viewMode: resolvedViewMode,
    activeTab: resolvedTab,
    activeDayCode: resolvedDay,
    previewingAsCoach: resolvedPreviewing,
    previewDni: resolvedPreviewing ? resolvedPreviewDni : null,
  };
}

function saveNavState(state: PersistedNavState): void {
  try {
    sessionStorage.setItem(NAV_STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors
  }

  if (typeof window === 'undefined') return;
  try {
    let targetUrl = '/';
    if (state.viewMode === 'checkin') {
      targetUrl = '/checkin';
    } else if (state.viewMode === 'coach') {
      targetUrl = '/coach';
    } else if (state.viewMode === 'portal') {
      const params = new URLSearchParams();
      if (state.activeTab !== 'inicio') params.set('tab', state.activeTab);
      if (state.activeDayCode) params.set('dia', state.activeDayCode);
      if (state.previewingAsCoach && state.previewDni) params.set('preview', state.previewDni);
      const qs = params.toString();
      targetUrl = qs ? `/portal?${qs}` : '/portal';
    }
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (currentUrl !== targetUrl) {
      const hash = state.viewMode === 'home' ? window.location.hash : '';
      window.history.replaceState(null, '', `${targetUrl}${hash}`);
    }
  } catch {
    // Ignore history API restrictions
  }
}

interface SelectedExerciseState {
  exercise: ExerciseItem;
  dayCode: string;
  accentHex: string;
}

function AppContent() {
  const [initialNav] = useState<PersistedNavState>(() => loadInitialNavState());
  const [activeTab, setActiveTab] = useState<AppTab>(initialNav.activeTab);
  const [client, setClient] = useState<ClientProfile | null>(null);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [routines, setRoutines] = useState<RoutineDay[]>([]);
  const [clientCover, setClientCover] = useState<PlanCoverSheet | null>(null);
  const [weightLogs, setWeightLogs] = useState<WeightLog[]>([]);
  const [attendanceLogs, setAttendanceLogs] = useState<AttendanceRecord[]>([]);
  const [savingAttendanceDate, setSavingAttendanceDate] = useState<string | null>(null);
  const [sourceMode, setSourceMode] = useState<DataSourceMode>('demo');
  const [activeDayCode, setActiveDayCode] = useState<string>(initialNav.activeDayCode);
  const [printScope, setPrintScope] = useState<'day' | 'all'>('day');

  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>(initialNav.viewMode);
  const [coachAuthed, setCoachAuthed] = useState(false);
  const [previewingAsCoach, setPreviewingAsCoach] = useState(initialNav.previewingAsCoach);
  const [previewDni, setPreviewDni] = useState<string | null>(initialNav.previewDni);
  const [restoringSession, setRestoringSession] = useState<boolean>(() => {
    if (initialNav.viewMode !== 'portal') return false;
    if (initialNav.previewingAsCoach && initialNav.previewDni) return true;
    try {
      return Boolean(localStorage.getItem(LAST_DNI_KEY));
    } catch {
      return false;
    }
  });

  const [selectedExercise, setSelectedExercise] = useState<SelectedExerciseState | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [lastSavedKey, setLastSavedKey] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [showAvatarModal, setShowAvatarModal] = useState(false);
  const [showPdfPreview, setShowPdfPreview] = useState(false);
  const [showSettingsMenu, setShowSettingsMenu] = useState(false);

  useEffect(() => {
    saveNavState({
      viewMode,
      activeTab,
      activeDayCode,
      previewingAsCoach,
      previewDni,
    });
  }, [viewMode, activeTab, activeDayCode, previewingAsCoach, previewDni]);

  useEffect(() => {
    const onPopState = () => {
      const next = loadInitialNavState();
      setViewMode(next.viewMode);
      setActiveTab(next.activeTab);
      setActiveDayCode(next.activeDayCode);
      setPreviewingAsCoach(next.previewingAsCoach);
      setPreviewDni(next.previewDni);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Keep student calendar checkmark synced automatically when they check in at the gym kiosk
  useEffect(() => {
    if (!client || viewMode !== 'portal') return;
    let cancelled = false;
    const syncAttendance = () => {
      void fetchClientAttendanceLogs(client.dni, sourceMode).then((fresh) => {
        if (!cancelled && fresh) {
          setAttendanceLogs(fresh);
        }
      });
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        syncAttendance();
      }
    };
    window.addEventListener('focus', syncAttendance);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', syncAttendance);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [client, viewMode, sourceMode]);

  const clearStudentSession = () => {
    localStorage.removeItem(LAST_DNI_KEY);
    setClient(null);
    setPayments([]);
    setRoutines([]);
    setClientCover(null);
    setWeightLogs([]);
    setAttendanceLogs([]);
    setSavingAttendanceDate(null);
    setPreviewDni(null);
    setSelectedExercise(null);
    setAvatarUrl(null);
    setShowAvatarModal(false);
    setShowPdfPreview(false);
    setShowSettingsMenu(false);
    setLoginError(null);
  };

  const goToCoach = () => {
    clearStudentSession();
    setPreviewingAsCoach(false);
    setRestoringSession(false);
    setViewMode('coach');
  };

  const goToStudentPortal = () => {
    clearSessionCoach();
    setPreviewingAsCoach(false);
    setPreviewDni(null);
    setActiveTab('inicio');
    setViewMode('portal');
  };

  useEffect(() => {
    void checkCloudConnection();
    let cancelled = false;
    (async () => {
      try {
        const coachSession = await getSessionCoach();
        if (cancelled) return;

        if (initialNav.viewMode === 'portal' && initialNav.previewingAsCoach && initialNav.previewDni) {
          if (coachSession) {
            await handleLookupDni(initialNav.previewDni, false, false, true, true);
            return;
          }
          // Coach session expired; fall back to coach login
          setPreviewingAsCoach(false);
          setPreviewDni(null);
          setViewMode('coach');
          return;
        }

        if (coachSession && initialNav.viewMode === 'coach') {
          localStorage.removeItem(LAST_DNI_KEY);
          return;
        }

        const savedDni = localStorage.getItem(LAST_DNI_KEY);
        if (initialNav.viewMode === 'portal') {
          if (savedDni) {
            await handleLookupDni(savedDni, true, false, true);
          }
          return;
        }

        if (coachSession) {
          localStorage.removeItem(LAST_DNI_KEY);
          return;
        }

        if (savedDni) {
          // Preload saved student profile silently when user is on Home
          await handleLookupDni(savedDni, true, true);
        }
      } finally {
        if (!cancelled) {
          setRestoringSession(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLookupDni = async (
    dni: string,
    silent = false,
    stayOnHome = false,
    preserveTab = false,
    fromCoach = false,
  ) => {
    setLoginLoading(true);
    setLoginError(null);
    try {
      const bundle = await lookupClientByDni(dni);
      if (!bundle) {
        if (!silent) {
          setLoginError(
            'No encontramos un perfil con ese DNI. Verificá que esté bien escrito e intentá nuevamente.',
          );
        } else {
          localStorage.removeItem(LAST_DNI_KEY);
        }
        return;
      }

      if (fromCoach) {
        // Viewing a student ficha from the Coach Panel must not persist as a student login
        localStorage.removeItem(LAST_DNI_KEY);
        setPreviewingAsCoach(true);
        setPreviewDni(bundle.client.dni);
      } else if (!stayOnHome && !preserveTab) {
        // Normal student login clears any lingering coach session
        clearSessionCoach();
        setPreviewingAsCoach(false);
        setPreviewDni(null);
        localStorage.setItem(LAST_DNI_KEY, bundle.client.dni);
      }

      setClient(bundle.client);
      setPayments(bundle.payments);
      setRoutines(bundle.routines);
      setClientCover(bundle.cover ?? null);
      setWeightLogs(bundle.weightLogs);
      setAttendanceLogs(bundle.attendanceLogs || []);
      setSourceMode(bundle.mode);
      setAvatarUrl(bundle.client.avatarUrl || loadClientAvatar(bundle.client.dni));
      void fetchClientAvatarFromD1(bundle.client.dni).then((d1Avatar) => {
        if (d1Avatar !== undefined) {
          setAvatarUrl(d1Avatar);
        }
      });
      if (!stayOnHome && (!preserveTab || fromCoach)) {
        setViewMode('portal');
      }

      // Default to DÍA "C" if present (matches the reference PDF!), otherwise first available day
      const preferred =
        bundle.routines.find((d) => d.dayCode === 'C') || bundle.routines[0];
      if (preferred) {
        if (!preserveTab) {
          setActiveDayCode(preferred.dayCode);
        } else {
          const isValidStoredDay =
            activeDayCode === 'CARATULA' ||
            bundle.routines.some((d) => d.dayCode === activeDayCode);
          if (!isValidStoredDay) {
            setActiveDayCode(preferred.dayCode);
          }
        }
      }

      if (!stayOnHome && !preserveTab) {
        setActiveTab('inicio');
      }
    } catch {
      if (!silent) {
        setLoginError('Hubo un problema al buscar tu perfil. Intentá nuevamente.');
      }
    } finally {
      setLoginLoading(false);
      setRestoringSession(false);
    }
  };

  const handleLogout = () => {
    const returnToCoach = previewingAsCoach;
    clearStudentSession();
    setPreviewingAsCoach(false);
    if (returnToCoach) {
      setViewMode('coach');
      return;
    }
    clearSessionCoach();
    setViewMode('portal');
  };

  const handleSaveWeightRow = async (log: WeightLog) => {
    if (!client) return;
    setSavingKey(log.id);
    try {
      const updated = await saveWeightLog(client.dni, log, weightLogs, sourceMode);
      setWeightLogs(updated);
      setLastSavedKey(log.id);
      window.setTimeout(() => {
        setLastSavedKey((curr) => (curr === log.id ? null : curr));
      }, 1800);

      if (log.completed && !attendanceLogs.some((a) => a.date === todayIso)) {
        const matchedDay = routines.find((d) => d.dayCode === log.dayCode);
        try {
          const updatedAttendance = await upsertAttendanceLog(
            client.dni,
            {
              date: todayIso,
              dayCode: log.dayCode,
              dayTitle: matchedDay?.title,
              source: 'routine',
            },
            attendanceLogs,
            sourceMode,
          );
          setAttendanceLogs(updatedAttendance);
        } catch {
          // Keep weight log save successful even if attendance sync is offline
        }
      }
    } finally {
      setSavingKey((curr) => (curr === log.id ? null : curr));
    }
  };

  const handleMarkAttendance = async (
    date: string,
    options?: { dayCode?: string; dayTitle?: string; source?: AttendanceSource },
  ) => {
    if (!client) return;
    setSavingAttendanceDate(date);
    try {
      const updated = await upsertAttendanceLog(
        client.dni,
        {
          date,
          dayCode: options?.dayCode,
          dayTitle: options?.dayTitle,
          source: options?.source || 'manual',
        },
        attendanceLogs,
        sourceMode,
      );
      setAttendanceLogs(updated);
    } finally {
      setSavingAttendanceDate((curr) => (curr === date ? null : curr));
    }
  };

  const handleUnmarkAttendance = async (date: string) => {
    if (!client) return;
    setSavingAttendanceDate(date);
    try {
      const updated = await deleteAttendanceLog(
        client.dni,
        date,
        attendanceLogs,
        sourceMode,
      );
      setAttendanceLogs(updated);
    } finally {
      setSavingAttendanceDate((curr) => (curr === date ? null : curr));
    }
  };

  const todayIso = toLocalIsoDate(new Date());
  const isTodayCompleted = useMemo(
    () => attendanceLogs.some((log) => log.date === todayIso),
    [attendanceLogs, todayIso],
  );

  const handleToggleTodayFromRoutine = async (day: RoutineDay) => {
    if (isTodayCompleted) {
      await handleUnmarkAttendance(todayIso);
    } else {
      await handleMarkAttendance(todayIso, {
        dayCode: day.dayCode,
        dayTitle: day.title,
        source: 'routine',
      });
    }
  };

  const handleTriggerPrint = () => {
    if (activeTab !== 'rutina') {
      setActiveTab('rutina');
    }
    setShowPdfPreview(true);
  };

  const activeRoutineDay = useMemo(
    () => routines.find((d) => d.dayCode === activeDayCode) || routines[0] || null,
    [routines, activeDayCode],
  );

  // Dedicated static Check-In kiosk screen (/checkin) for reception tablet / camera
  if (viewMode === 'checkin') {
    return (
      <CheckInKioskPage
        onBack={() => setViewMode(coachAuthed ? 'coach' : 'home')}
      />
    );
  }

  // Public studio landing page (default)
  if (viewMode === 'home') {
    return (
      <LandingPage
        onGoToStudentPlan={goToStudentPortal}
        onGoToCoach={goToCoach}
        onSubmitDni={(dni) => {
          void handleLookupDni(dni);
        }}
        dniLoading={loginLoading}
        dniError={loginError}
        onClearDniError={() => setLoginError(null)}
      />
    );
  }

  // Coach standalone screen (mutually exclusive from any student session)
  if (viewMode === 'coach') {
    return (
      <div
        className={`relative min-h-screen flex flex-col font-sans print:min-h-0 print:bg-white ${
          coachAuthed ? 'bg-[#F4F5F7] text-[#111315]' : 'bg-[#0A0A0C] text-white overflow-hidden'
        }`}
      >
        {!coachAuthed && (
          <>
            <img
              src="/src/assets/images/hero_reactive_studio_1798297617805.jpg"
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="no-print pointer-events-none absolute inset-0 w-full h-full object-cover object-center opacity-20"
            />
            <div
              aria-hidden="true"
              className="no-print pointer-events-none absolute inset-0 bg-gradient-to-br from-[#0A0A0C]/95 via-[#0A0A0C]/88 to-[#0A0A0C]/95"
            />
            <div
              aria-hidden="true"
              className="no-print pointer-events-none absolute -top-28 left-1/2 -translate-x-1/2 w-[520px] h-[360px] rounded-full bg-[#005cf8]/18 blur-3xl"
            />
          </>
        )}

        <header
          className={`no-print relative z-20 pt-safe border-b ${
            coachAuthed
              ? 'bg-[#0A0A0C] border-white/10'
              : 'bg-[#0A0A0C]/75 backdrop-blur-md border-white/10'
          }`}
        >
          <div className="max-w-6xl mx-auto px-5 sm:px-6 h-[68px] flex items-center justify-between gap-6">
            <button
              type="button"
              onClick={() => setViewMode('home')}
              className="flex items-center gap-2.5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005cf8] rounded-lg"
              aria-label="REACTIVE Club de Entrenamiento - Inicio"
            >
              <img
                src="/assets/brand/reactive_logo_white.png"
                alt="REACTIVE Club de Entrenamiento"
                className="h-7 sm:h-8 w-auto object-contain"
              />
            </button>
            <div className="flex items-center gap-3 sm:gap-4 shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('home')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium text-neutral-300 hover:text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                Inicio
              </button>
              <button
                type="button"
                onClick={goToStudentPortal}
                className="px-3.5 py-2 rounded-xl bg-[#005cf8] hover:bg-[#004ad1] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                Portal Alumnos
              </button>
            </div>
          </div>
        </header>

        <main
          className={`relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 print:max-w-none print:m-0 print:p-0 ${
            coachAuthed
              ? 'py-6 sm:py-8 flex-1'
              : 'py-10 sm:py-16 flex-1 flex items-center justify-center'
          }`}
        >
          <CoachPanel
            onOpenClientByDni={(dni) => handleLookupDni(dni, false, false, false, true)}
            onCoachLoggedIn={() => clearStudentSession()}
            onAuthStateChange={setCoachAuthed}
            onOpenCheckIn={() => setViewMode('checkin')}
          />
        </main>
      </div>
    );
  }

  // Initial DNI entry portal (or restoring student session without flashing login)
  if (!client) {
    if (restoringSession) {
      return (
        <div className="min-h-screen bg-[#F6F7F8] flex items-center justify-center p-6">
          <div className="bg-white border border-neutral-200 px-8 py-6 text-center shadow-sm">
            <img
              src="/assets/brand/reactive_logo_dark.png"
              alt="REACTIVE"
              className="h-6 w-auto mx-auto mb-3 object-contain"
            />
            <p className="text-xs font-medium text-neutral-500">Cargando tu sesión...</p>
          </div>
        </div>
      );
    }
    return (
      <DniLogin
        loading={loginLoading}
        errorMessage={loginError}
        onSubmitDni={(dni) => handleLookupDni(dni)}
        onOpenCoach={goToCoach}
        onBackToHome={() => setViewMode('home')}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F7F8] flex flex-col pb-20 print:min-h-0 print:bg-white print:pb-0">
      {/* Top Floating Strip: Only Calentamiento (blue) + Routine Day Tabs */}
      {activeTab === 'rutina' && routines.length > 0 && (
        <header className="no-print sticky top-0 z-30 bg-[#0A0A0C]/95 backdrop-blur-md border-b border-white/10 shadow-md">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 flex items-center gap-1.5 sm:gap-2 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveDayCode('CARATULA')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-sheet italic text-xs sm:text-sm uppercase tracking-wider transition-all whitespace-nowrap shrink-0 min-h-[36px] ${
                activeDayCode === 'CARATULA'
                  ? 'bg-[#005cf8] text-white font-extrabold ring-2 ring-white/80 shadow-sm'
                  : 'bg-[#005cf8]/85 hover:bg-[#005cf8] text-white font-bold'
              }`}
            >
              <Flame className="w-3.5 h-3.5 shrink-0" />
              Calentamiento
            </button>

            {routines.map((day) => {
              const isActive = activeDayCode !== 'CARATULA' && day.dayCode === activeRoutineDay?.dayCode;
              return (
                <button
                  key={day.id}
                  type="button"
                  onClick={() => setActiveDayCode(day.dayCode)}
                  className={`px-3.5 py-1.5 rounded-lg font-sheet italic text-xs sm:text-sm uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 min-h-[36px] ${
                    isActive
                      ? 'bg-white text-[#111315] font-extrabold shadow-sm'
                      : 'bg-white/10 text-neutral-300 hover:bg-white/20 hover:text-white font-bold'
                  }`}
                >
                  {day.title}
                </button>
              );
            })}
          </div>
        </header>
      )}

      {/* Full-bleed Streak Calendar Header at very top (no top/side margins) on Casita Inicio */}
      {activeTab === 'inicio' && (
        <StudentHomeView
          attendanceLogs={attendanceLogs}
          savingDate={savingAttendanceDate}
          onMarkDate={handleMarkAttendance}
          onUnmarkDate={handleUnmarkAttendance}
        />
      )}

      {/* Main Content Workspace */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-5 print:max-w-none print:m-0 print:p-0 print:space-y-0">
        {previewingAsCoach && (
          <div className="no-print bg-[#0A0A0C] text-white border border-[#005cf8]/50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 text-xs text-neutral-200">
              <ShieldCheck className="w-4 h-4 text-[#6EA8FF] shrink-0" />
              Vista previa de la ficha de <strong className="text-white">{client.fullName}</strong> (solo visible desde sesión de Coach)
            </span>
            <button
              type="button"
              onClick={goToCoach}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#005cf8] text-white text-xs font-semibold hover:bg-[#004ad1] transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Volver al Panel Coach
            </button>
          </div>
        )}

        {/* Student Home ("Casita"): Due Alert (only 5d before / overdue) + Membership Card + Quick Menu Grid */}
        {activeTab === 'inicio' && (
          <div className="space-y-5">
            {client.active !== false &&
              (client.paymentStatus === 'por_vencer' || client.paymentStatus === 'vencido') && (() => {
                const daysLeft = daysUntilDate(client.nextDueDate);
                const isOverdue = client.paymentStatus === 'vencido';
                return (
                  <div
                    role="status"
                    className={`no-print rounded-[5px] border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
                      isOverdue
                        ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                        : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      {isOverdue ? (
                        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-[#DC2626]" />
                      ) : (
                        <Clock className="w-4 h-4 mt-0.5 shrink-0 text-[#D97706]" />
                      )}
                      <div className="text-xs leading-relaxed">
                        <strong className="font-bold">
                          {isOverdue ? 'Tu cuota está vencida' : 'Tu cuota está por vencer'}
                        </strong>
                        {' · '}
                        {isOverdue
                          ? daysLeft === 0
                            ? `Vence hoy (${formatDateEs(client.nextDueDate)}).`
                            : `Venció el ${formatDateEs(client.nextDueDate)}.`
                          : `Vence el ${formatDateEs(client.nextDueDate)} (en ${daysLeft} ${
                              daysLeft === 1 ? 'día' : 'días'
                            }).`}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('pagos')}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-[4px] whitespace-nowrap shrink-0 transition-colors ${
                        isOverdue
                          ? 'bg-[#DC2626] text-white hover:bg-[#B91C1C]'
                          : 'bg-[#D97706] text-white hover:bg-[#B45309]'
                      }`}
                    >
                      Ver pagos
                    </button>
                  </div>
                );
              })()}

            <MembershipCard
              client={client}
              avatarUrl={avatarUrl}
              onEditAvatar={() => setShowAvatarModal(true)}
            />

            <section aria-label="Accesos rápidos del socio" className="no-print space-y-2.5">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {(
                  [
                    {
                      id: 'rutina',
                      label: 'RUTINA',
                      subtitle: 'Planificación diaria',
                    },
                    {
                      id: 'progreso',
                      label: 'PROGRESOS',
                      subtitle: 'Cargas y récords',
                    },
                    {
                      id: 'composicion',
                      label: 'COMPOSICIÓN CORPORAL',
                      subtitle: 'Peso y antropometría',
                    },
                    {
                      id: 'pagos',
                      label: 'PAGOS',
                      subtitle: 'Cuotas y vencimientos',
                    },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className="group text-left bg-[#0A0A0C] hover:bg-[#12151B] text-white border border-white/10 hover:border-[#005cf8]/70 rounded-[5px] p-4 transition-colors shadow-sm flex items-center justify-between gap-2 min-h-[76px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005cf8]"
                  >
                    <div className="min-w-0">
                      <p className="font-sheet italic font-extrabold uppercase tracking-wider text-sm sm:text-base text-white leading-tight">
                        {item.label}
                      </p>
                      <p className="mt-0.5 text-[11px] text-neutral-400 leading-snug">
                        {item.subtitle}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-neutral-500 group-hover:text-white transition-colors shrink-0" />
                  </button>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* Active View: Rutina (with Progress Bar scoped only to Rutina) */}
        {activeTab === 'rutina' && (
          <div className="space-y-5">
            <PlanProgressBar
              routines={routines}
              weightLogs={weightLogs}
              activeDayCode={activeDayCode}
            />

            <RoutineSheet
              client={client}
              routines={routines}
              cover={clientCover}
              activeDayCode={activeDayCode}
              onSelectDay={setActiveDayCode}
              weightLogs={weightLogs}
              onSaveWeightRow={handleSaveWeightRow}
              onOpenExercise={(exercise, dayCode, accentHex) =>
                setSelectedExercise({ exercise, dayCode, accentHex })
              }
              printScope={printScope}
              onChangePrintScope={setPrintScope}
              onTriggerPrint={handleTriggerPrint}
              showPdfPreview={showPdfPreview}
              onClosePdfPreview={() => setShowPdfPreview(false)}
              savingKey={savingKey}
              lastSavedKey={lastSavedKey}
              todayCompleted={isTodayCompleted}
              savingTodayAttendance={savingAttendanceDate === todayIso}
              onToggleTodayAttendance={handleToggleTodayFromRoutine}
            />
          </div>
        )}

        {activeTab === 'pagos' && (
          <PaymentsView client={client} payments={payments} />
        )}

        {activeTab === 'progreso' && (
          <ProgressView routines={routines} weightLogs={weightLogs} />
        )}

        {activeTab === 'composicion' && (
          <BodyCompositionView
            client={client}
            cover={clientCover}
            onBackToHome={() => setActiveTab('inicio')}
          />
        )}

      </main>

      {/* Solid Black Bottom Navigation Bar with centered REACTIVE isotipo & Settings gear */}
      <nav
        aria-label="Navegación del socio"
        className="no-print fixed bottom-0 left-0 right-0 z-40 bg-black border-t border-white/20 pb-safe shadow-[0_-1px_0_rgba(255,255,255,0.12),0_-10px_28px_rgba(0,0,0,0.5)]"
      >
        <div
          aria-hidden="true"
          className="h-[1px] w-full bg-gradient-to-r from-[#005cf8]/75 via-white/35 to-[#C2184C]/65"
        />
        <div className="max-w-2xl mx-auto grid grid-cols-5 h-14 items-center">
          {/* Slot 1: Inicio */}
          <button
            type="button"
            onClick={() => setActiveTab('inicio')}
            className={`relative h-full flex flex-col items-center justify-center gap-0.5 text-[10px] sm:text-[11px] font-medium whitespace-nowrap transition-colors ${
              activeTab === 'inicio' ? 'text-white font-semibold' : 'text-neutral-400 hover:text-neutral-200'
            }`}
          >
            {activeTab === 'inicio' && (
              <span
                aria-hidden="true"
                className="absolute top-0 w-7 h-0.5 bg-[#005cf8] rounded-full"
              />
            )}
            <Home className={`w-4 h-4 ${activeTab === 'inicio' ? 'text-[#6EA8FF]' : ''}`} />
            <span>Inicio</span>
          </button>

          {/* Slot 2: Rutina */}
          <button
            type="button"
            onClick={() => setActiveTab('rutina')}
            className={`relative h-full flex flex-col items-center justify-center gap-0.5 text-[10px] sm:text-[11px] font-medium whitespace-nowrap transition-colors ${
              activeTab === 'rutina' ? 'text-white font-semibold' : 'text-neutral-400 hover:text-neutral-200'
            }`}
          >
            {activeTab === 'rutina' && (
              <span
                aria-hidden="true"
                className="absolute top-0 w-7 h-0.5 bg-[#005cf8] rounded-full"
              />
            )}
            <KettlebellIcon className={`w-4 h-4 ${activeTab === 'rutina' ? 'text-[#6EA8FF]' : ''}`} />
            <span>Rutina</span>
          </button>

          {/* Slot 3 (Center): REACTIVE Isotipo */}
          <button
            type="button"
            onClick={() => setActiveTab('inicio')}
            aria-label="REACTIVE Inicio"
            className="h-full flex items-center justify-center hover:opacity-90 active:scale-95 transition-all"
          >
            <img
              src="/assets/brand/reactive_isotipo_white.png"
              alt="REACTIVE"
              className="h-6 w-auto object-contain"
            />
          </button>

          {/* Slot 4: Pagos */}
          <button
            type="button"
            onClick={() => setActiveTab('pagos')}
            className={`relative h-full flex flex-col items-center justify-center gap-0.5 text-[10px] sm:text-[11px] font-medium whitespace-nowrap transition-colors ${
              activeTab === 'pagos' ? 'text-white font-semibold' : 'text-neutral-400 hover:text-neutral-200'
            }`}
          >
            {activeTab === 'pagos' && (
              <span
                aria-hidden="true"
                className="absolute top-0 w-7 h-0.5 bg-[#005cf8] rounded-full"
              />
            )}
            <CreditCard className={`w-4 h-4 ${activeTab === 'pagos' ? 'text-[#6EA8FF]' : ''}`} />
            <span>Pagos</span>
          </button>

          {/* Slot 5: Ruedita de configuración */}
          <button
            type="button"
            onClick={() => setShowSettingsMenu(true)}
            aria-label="Configuración y accesos rápidos"
            aria-expanded={showSettingsMenu}
            className={`relative h-full flex flex-col items-center justify-center gap-0.5 text-[10px] sm:text-[11px] font-medium whitespace-nowrap transition-colors ${
              showSettingsMenu ? 'text-white font-semibold' : 'text-neutral-400 hover:text-neutral-200'
            }`}
          >
            {showSettingsMenu && (
              <span
                aria-hidden="true"
                className="absolute top-0 w-7 h-0.5 bg-[#005cf8] rounded-full"
              />
            )}
            <Settings className={`w-4 h-4 ${showSettingsMenu ? 'text-[#6EA8FF]' : ''}`} />
            <span>Ajustes</span>
          </button>
        </div>
      </nav>

      {/* Settings, Profile Completion & Quick-Access Drawer */}
      {showSettingsMenu && (
        <StudentSettingsMenu
          client={client}
          avatarUrl={avatarUrl}
          activeTab={activeTab}
          previewingAsCoach={previewingAsCoach}
          onSelectTab={(tab) => setActiveTab(tab)}
          onSelectWarmup={() => {
            setActiveDayCode('CARATULA');
            setActiveTab('rutina');
          }}
          onTriggerPrint={handleTriggerPrint}
          onEditAvatar={() => setShowAvatarModal(true)}
          onProfileUpdated={(updated) => setClient(updated)}
          onLogout={handleLogout}
          onClose={() => setShowSettingsMenu(false)}
        />
      )}

      {/* Exercise Technique & Progress Slide-Over Drawer */}
      {selectedExercise && (
        <ExerciseModal
          exercise={selectedExercise.exercise}
          dayCode={selectedExercise.dayCode}
          accentHex={selectedExercise.accentHex}
          weightLogs={weightLogs}
          onClose={() => setSelectedExercise(null)}
        />
      )}

      {/* Circular Profile Photo Upload & Crop Modal */}
      {showAvatarModal && (
        <AvatarCropModal
          currentAvatar={avatarUrl}
          fullName={client.fullName}
          onSave={(url) => {
            setAvatarUrl(url);
            void saveClientAvatarToD1(client.dni, url).then((finalUrl) => {
              setAvatarUrl(finalUrl);
            });
          }}
          onClose={() => setShowAvatarModal(false)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
