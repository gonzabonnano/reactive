import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  ClipboardList,
  CreditCard,
  LogOut,
  Printer,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import { AvatarCropModal } from './components/AvatarCropModal';
import { CoachPanel } from './components/CoachPanel';
import { DniLogin } from './components/DniLogin';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExerciseModal } from './components/ExerciseModal';
import { LandingPage } from './components/LandingPage';
import { MembershipCard } from './components/MembershipCard';
import { PaymentsView } from './components/PaymentsView';
import { ProgressView } from './components/ProgressView';
import { RoutineSheet } from './components/RoutineSheet';
import {
  clearSessionCoach,
  fetchClientAvatarFromD1,
  getSessionCoach,
  loadClientAvatar,
  saveClientAvatarToD1,
} from './lib/adminStore';
import {
  checkCloudConnection,
  DataSourceMode,
  lookupClientByDni,
  saveWeightLog,
} from './lib/gymService';
import {
  AppTab,
  ClientProfile,
  ExerciseItem,
  PaymentRecord,
  PlanCoverSheet,
  RoutineDay,
  WeightLog,
} from './types';

const LAST_DNI_KEY = 'rtc_last_dni';
const NAV_STATE_KEY = 'rtc_nav_state_v1';

type ViewMode = 'home' | 'portal' | 'coach';

interface PersistedNavState {
  viewMode: ViewMode;
  activeTab: AppTab;
  activeDayCode: string;
  previewingAsCoach: boolean;
  previewDni: string | null;
}

function isValidAppTab(val: string | null | undefined): val is AppTab {
  return val === 'rutina' || val === 'pagos' || val === 'progreso';
}

function loadInitialNavState(): PersistedNavState {
  const defaults: PersistedNavState = {
    viewMode: 'home',
    activeTab: 'rutina',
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
    if (path.startsWith('/coach')) pathMode = 'coach';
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
    stored.viewMode === 'coach' || stored.viewMode === 'portal' || stored.viewMode === 'home'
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
    if (state.viewMode === 'coach') {
      targetUrl = '/coach';
    } else if (state.viewMode === 'portal') {
      const params = new URLSearchParams();
      if (state.activeTab !== 'rutina') params.set('tab', state.activeTab);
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
  const [sourceMode, setSourceMode] = useState<DataSourceMode>('demo');
  const [activeDayCode, setActiveDayCode] = useState<string>(initialNav.activeDayCode);
  const [printScope, setPrintScope] = useState<'day' | 'all'>('day');

  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>(initialNav.viewMode);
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
  const [isotipoMenuOpen, setIsotipoMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    if (!isotipoMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsotipoMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsotipoMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [isotipoMenuOpen]);

  const clearStudentSession = () => {
    localStorage.removeItem(LAST_DNI_KEY);
    setClient(null);
    setPayments([]);
    setRoutines([]);
    setClientCover(null);
    setWeightLogs([]);
    setPreviewDni(null);
    setSelectedExercise(null);
    setAvatarUrl(null);
    setShowAvatarModal(false);
    setShowPdfPreview(false);
    setIsotipoMenuOpen(false);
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
    setActiveTab('rutina');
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
        setActiveTab('rutina');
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
    } finally {
      setSavingKey((curr) => (curr === log.id ? null : curr));
    }
  };

  const handleTriggerPrint = () => {
    if (activeTab !== 'rutina') {
      setActiveTab('rutina');
    }
    setShowPdfPreview(true);
  };

  // Public studio landing page (default)
  if (viewMode === 'home') {
    return (
      <LandingPage
        onGoToStudentPlan={goToStudentPortal}
        onGoToCoach={goToCoach}
      />
    );
  }

  // Coach standalone screen (mutually exclusive from any student session)
  if (viewMode === 'coach') {
    return (
      <div className="min-h-screen bg-[#F6F7F8]">
        <header className="no-print bg-[#0A0A0C] border-b border-white/10 px-6 py-3.5">
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-8">
            <button
              type="button"
              onClick={() => setViewMode('home')}
              className="flex items-center gap-2.5 shrink-0"
              aria-label="REACTIVE Club de Entrenamiento - Inicio"
            >
              <img src="/assets/brand/reactive_logo_white.png" alt="REACTIVE Club de Entrenamiento" className="h-7 sm:h-8 w-auto object-contain" />
            </button>
            <div className="flex items-center gap-6 shrink-0">
              <button
                type="button"
                onClick={() => setViewMode('home')}
                className="text-sm font-medium text-neutral-300 hover:text-white whitespace-nowrap shrink-0"
              >
                Inicio
              </button>
              <button
                type="button"
                onClick={goToStudentPortal}
                className="px-3.5 py-2 bg-[#005cf8] text-white text-xs font-semibold hover:bg-[#004ad1] transition-colors whitespace-nowrap shrink-0"
              >
                Portal Alumnos
              </button>
            </div>
          </div>
        </header>
        <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
          <CoachPanel
            onOpenClientByDni={(dni) => handleLookupDni(dni, false, false, false, true)}
            onCoachLoggedIn={() => clearStudentSession()}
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
    <div className="min-h-screen bg-[#F6F7F8] flex flex-col pb-20 md:pb-10 print:min-h-0 print:bg-white print:pb-0">
      {/* Top Bar Contract: Black floating menu with white logo + isotipo and #005cf8 primary action */}
      <header className="no-print sticky top-0 z-30 bg-[#0A0A0C]/95 backdrop-blur-md border-b border-white/10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-[68px] flex items-center justify-between gap-8">
          {/* Zone 1: Official brand isotipo + white logo (returns to landing page) */}
          <button
            type="button"
            onClick={() => setViewMode('home')}
            className="flex items-center gap-2.5 shrink-0"
            aria-label="REACTIVE Club de Entrenamiento - Inicio"
          >
            <img src="/assets/brand/reactive_logo_white.png" alt="REACTIVE Club de Entrenamiento" className="h-7 sm:h-8 w-auto object-contain" />
          </button>

          {/* Zone 2: Clean single-line student navigation links (no coach controls visible) */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {(
              [
                { id: 'rutina', label: 'Rutina' },
                { id: 'pagos', label: 'Pagos' },
                { id: 'progreso', label: 'Progreso' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                  activeTab === item.id
                    ? 'border-[#005cf8] text-white font-semibold'
                    : 'border-transparent text-neutral-400 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Isotipo Quick Menu Dropdown (options adapt to Coach vs Student profile) */}
          <div className="relative flex items-center shrink-0" ref={menuRef}>
            <button
              type="button"
              onClick={() => setIsotipoMenuOpen((v) => !v)}
              aria-label="Menú de opciones"
              aria-expanded={isotipoMenuOpen}
              className="flex items-center justify-center w-10 h-10 bg-white/10 hover:bg-[#005cf8] border border-white/15 transition-colors rounded-sm shrink-0"
            >
              <img
                src="/assets/brand/reactive_isotipo_white.png"
                alt="REACTIVE"
                className="h-5 w-auto object-contain"
              />
            </button>

            {isotipoMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-12 z-50 w-60 bg-[#0A0A0C] text-white border border-white/15 shadow-2xl py-1.5"
              >
                <div className="px-3.5 py-2 border-b border-white/10">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-[#6EA8FF]">
                    Perfil Alumno
                  </p>
                  <p className="text-xs font-semibold truncate mt-0.5">
                    {client.fullName}
                  </p>
                </div>

                <div className="py-1 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('rutina');
                      setIsotipoMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-neutral-200 hover:bg-white/10 hover:text-white"
                  >
                    <ClipboardList className="w-3.5 h-3.5 text-[#6EA8FF]" />
                    Mi rutina
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('pagos');
                      setIsotipoMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-neutral-200 hover:bg-white/10 hover:text-white"
                  >
                    <CreditCard className="w-3.5 h-3.5 text-[#6EA8FF]" />
                    Pagos y vencimientos
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('progreso');
                      setIsotipoMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-neutral-200 hover:bg-white/10 hover:text-white"
                  >
                    <TrendingUp className="w-3.5 h-3.5 text-[#6EA8FF]" />
                    Mi progreso
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsotipoMenuOpen(false);
                      handleTriggerPrint();
                    }}
                    className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-neutral-200 hover:bg-white/10 hover:text-white"
                  >
                    <Printer className="w-3.5 h-3.5 text-[#6EA8FF]" />
                    Imprimir / Descargar PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsotipoMenuOpen(false);
                      setShowAvatarModal(true);
                    }}
                    className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-neutral-200 hover:bg-white/10 hover:text-white"
                  >
                    <Camera className="w-3.5 h-3.5 text-[#6EA8FF]" />
                    Foto de perfil
                  </button>
                  <div className="my-1 border-t border-white/10" />
                  <button
                    type="button"
                    onClick={() => {
                      setIsotipoMenuOpen(false);
                      handleLogout();
                    }}
                    className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-neutral-300 hover:bg-white/10 hover:text-white"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    {previewingAsCoach ? 'Volver al Panel Coach' : 'Cerrar sesión'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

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

        {/* Student Membership Card with Circular Editable Photo */}
        <MembershipCard
          client={client}
          avatarUrl={avatarUrl}
          onEditAvatar={() => setShowAvatarModal(true)}
          onChangeDni={handleLogout}
        />

        {/* Active View */}
        {activeTab === 'rutina' && (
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
          />
        )}

        {activeTab === 'pagos' && (
          <PaymentsView client={client} payments={payments} />
        )}

        {activeTab === 'progreso' && (
          <ProgressView routines={routines} weightLogs={weightLogs} />
        )}

      </main>

      {/* Mobile Bottom Thumb-Zone Navigation (< 15% viewport height, student-only tabs) */}
      <nav
        aria-label="Navegación móvil"
        className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-neutral-200 pb-safe"
      >
        <div className="grid grid-cols-3 h-14">
          {(
            [
              { id: 'rutina', label: 'Rutina', icon: ClipboardList },
              { id: 'pagos', label: 'Pagos', icon: CreditCard },
              { id: 'progreso', label: 'Progreso', icon: TrendingUp },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                  active ? 'text-[#111315] font-semibold' : 'text-neutral-500'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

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
