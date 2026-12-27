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

interface SelectedExerciseState {
  exercise: ExerciseItem;
  dayCode: string;
  accentHex: string;
}

function AppContent() {
  const [activeTab, setActiveTab] = useState<AppTab>('rutina');
  const [client, setClient] = useState<ClientProfile | null>(null);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [routines, setRoutines] = useState<RoutineDay[]>([]);
  const [clientCover, setClientCover] = useState<PlanCoverSheet | null>(null);
  const [weightLogs, setWeightLogs] = useState<WeightLog[]>([]);
  const [sourceMode, setSourceMode] = useState<DataSourceMode>('demo');
  const [activeDayCode, setActiveDayCode] = useState<string>('C');
  const [printScope, setPrintScope] = useState<'day' | 'all'>('day');

  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'home' | 'portal' | 'coach'>('home');
  const [previewingAsCoach, setPreviewingAsCoach] = useState(false);

  const [selectedExercise, setSelectedExercise] = useState<SelectedExerciseState | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [lastSavedKey, setLastSavedKey] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [showAvatarModal, setShowAvatarModal] = useState(false);
  const [showPdfPreview, setShowPdfPreview] = useState(false);
  const [isotipoMenuOpen, setIsotipoMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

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
    setViewMode('coach');
  };

  const goToStudentPortal = () => {
    clearSessionCoach();
    setPreviewingAsCoach(false);
    setActiveTab('rutina');
    setViewMode('portal');
  };

  useEffect(() => {
    void checkCloudConnection();
    let cancelled = false;
    (async () => {
      const coachSession = await getSessionCoach();
      if (cancelled) return;
      if (coachSession) {
        // Keep coach and student sessions mutually exclusive on load
        localStorage.removeItem(LAST_DNI_KEY);
        return;
      }
      const savedDni = localStorage.getItem(LAST_DNI_KEY);
      if (savedDni) {
        // Preload saved student profile silently so clicking "Ir a mi plan de entrenamiento" opens instantly
        handleLookupDni(savedDni, true, true);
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
      } else if (!stayOnHome && !preserveTab) {
        // Normal student login clears any lingering coach session
        clearSessionCoach();
        setPreviewingAsCoach(false);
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
      if (!stayOnHome && !preserveTab) {
        setViewMode('portal');
      }

      // Default to DÍA "C" if present (matches the reference PDF!), otherwise first available day
      const preferred =
        bundle.routines.find((d) => d.dayCode === 'C') || bundle.routines[0];
      if (preferred && !preserveTab) {
        setActiveDayCode(preferred.dayCode);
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

  // Initial DNI entry portal
  if (!client) {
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
