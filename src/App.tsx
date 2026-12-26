import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ClipboardList,
  CreditCard,
  Home,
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
import { loadClientAvatar, saveClientAvatar } from './lib/adminStore';
import { testConnection } from './lib/firebase';
import {
  DataSourceMode,
  lookupClientByDni,
  saveWeightLog,
} from './lib/gymService';
import {
  AppTab,
  ClientProfile,
  ExerciseItem,
  PaymentRecord,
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
  const [weightLogs, setWeightLogs] = useState<WeightLog[]>([]);
  const [sourceMode, setSourceMode] = useState<DataSourceMode>('demo');
  const [activeDayCode, setActiveDayCode] = useState<string>('C');
  const [printScope, setPrintScope] = useState<'day' | 'all'>('day');

  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'home' | 'portal' | 'coach'>('home');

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

  useEffect(() => {
    testConnection();
    const savedDni = localStorage.getItem(LAST_DNI_KEY);
    if (savedDni) {
      // Preload saved student profile silently so clicking "Ir a mi plan de entrenamiento" opens instantly
      handleLookupDni(savedDni, true, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLookupDni = async (
    dni: string,
    silent = false,
    stayOnHome = false,
    preserveTab = false,
  ) => {
    setLoginLoading(true);
    setLoginError(null);
    try {
      const bundle = await lookupClientByDni(dni);
      if (!bundle) {
        if (!silent) {
          setLoginError(
            'No encontramos un perfil con ese DNI. Probá con 40123456, 38456789 o 42891034.',
          );
        } else {
          localStorage.removeItem(LAST_DNI_KEY);
        }
        return;
      }

      setClient(bundle.client);
      setPayments(bundle.payments);
      setRoutines(bundle.routines);
      setWeightLogs(bundle.weightLogs);
      setSourceMode(bundle.mode);
      setAvatarUrl(loadClientAvatar(bundle.client.dni));
      if (!stayOnHome && !preserveTab) {
        setViewMode('portal');
      }

      // Default to DÍA "C" if present (matches the reference PDF!), otherwise first available day
      const preferred =
        bundle.routines.find((d) => d.dayCode === 'C') || bundle.routines[0];
      if (preferred && !preserveTab) {
        setActiveDayCode(preferred.dayCode);
      }

      localStorage.setItem(LAST_DNI_KEY, bundle.client.dni);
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
    localStorage.removeItem(LAST_DNI_KEY);
    setClient(null);
    setPayments([]);
    setRoutines([]);
    setWeightLogs([]);
    setSelectedExercise(null);
    setAvatarUrl(null);
    setShowAvatarModal(false);
    setShowPdfPreview(false);
    setViewMode('portal');
    setLoginError(null);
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
        onGoToStudentPlan={() => setViewMode('portal')}
        onGoToCoach={() => setViewMode('coach')}
      />
    );
  }

  // Coach standalone screen
  if (viewMode === 'coach' && !client) {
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
                onClick={() => setViewMode('portal')}
                className="px-3.5 py-2 bg-[#005cf8] text-white text-xs font-semibold hover:bg-[#004ad1] transition-colors whitespace-nowrap shrink-0"
              >
                Ir a mi plan
              </button>
            </div>
          </div>
        </header>
        <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
          <CoachPanel onOpenClientByDni={(dni) => handleLookupDni(dni)} />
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
        onOpenCoach={() => setViewMode('coach')}
        onBackToHome={() => setViewMode('home')}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F7F8] flex flex-col pb-20 md:pb-10">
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

          {/* Zone 2: Clean single-line navigation links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {(
              [
                { id: 'rutina', label: 'Rutina' },
                { id: 'pagos', label: 'Pagos' },
                { id: 'progreso', label: 'Progreso' },
                { id: 'coach', label: 'Coach' },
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
                    {activeTab === 'coach' ? 'Perfil Coach' : 'Perfil Alumno'}
                  </p>
                  <p className="text-xs font-semibold truncate mt-0.5">
                    {activeTab === 'coach' ? 'Gestión REACTIVE' : client.fullName}
                  </p>
                </div>

                {activeTab === 'coach' ? (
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
                      Ver ficha del alumno
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setViewMode('home');
                        setIsotipoMenuOpen(false);
                      }}
                      className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-neutral-200 hover:bg-white/10 hover:text-white"
                    >
                      <Home className="w-3.5 h-3.5 text-[#6EA8FF]" />
                      Ir al inicio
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
                      Salir de la ficha actual
                    </button>
                  </div>
                ) : (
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
                        setActiveTab('coach');
                        setIsotipoMenuOpen(false);
                      }}
                      className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-neutral-300 hover:bg-white/10 hover:text-white"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Panel de Coaches
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsotipoMenuOpen(false);
                        handleLogout();
                      }}
                      className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-neutral-300 hover:bg-white/10 hover:text-white"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Cambiar DNI
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Workspace */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-5">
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

        {activeTab === 'coach' && (
          <CoachPanel
            onOpenClientByDni={(dni) => handleLookupDni(dni)}
            onClientDataChanged={(dni) => {
              if (client.dni === dni) handleLookupDni(dni, true, false, true);
            }}
          />
        )}
      </main>

      {/* Mobile Bottom Thumb-Zone Navigation (< 15% viewport height) */}
      <nav
        aria-label="Navegación móvil"
        className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-neutral-200 pb-safe"
      >
        <div className="grid grid-cols-4 h-14">
          {(
            [
              { id: 'rutina', label: 'Rutina', icon: ClipboardList },
              { id: 'pagos', label: 'Pagos', icon: CreditCard },
              { id: 'progreso', label: 'Progreso', icon: TrendingUp },
              { id: 'coach', label: 'Coach', icon: ShieldCheck },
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
            saveClientAvatar(client.dni, url);
            setAvatarUrl(url);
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
