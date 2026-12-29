import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Loader2,
  Mail,
  MapPin,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { cleanDni } from '../lib/utils';
import { PlatformMockupSection } from './PlatformMockupSection';
import { PWAInstallModal } from './PWAInstallModal';

interface LandingPageProps {
  onGoToStudentPlan: () => void;
  onGoToCoach: () => void;
  onSubmitDni: (dni: string) => void;
  dniLoading?: boolean;
  dniError?: string | null;
  onClearDniError?: () => void;
}

const WHATSAPP_URL =
  'https://wa.me/5492235056461?text=Hola%20REACTIVE!%20Quiero%20consultar%20por%20los%20entrenamientos.';

const STUDIO_IMAGES = {
  hero: '/src/assets/images/hero_reactive_studio_1798297617805.jpg',
  semipersonalizado: '/src/assets/images/service_semipersonalizado_1798297617968.jpg',
  evaluacion: '/src/assets/images/service_evaluacion_1798297618731.jpg',
  funcional: '/src/assets/images/service_funcional_grupal_1798297620171.jpg',
};

export const LandingPage: React.FC<LandingPageProps> = ({
  onGoToStudentPlan,
  onGoToCoach,
  onSubmitDni,
  dniLoading = false,
  dniError = null,
  onClearDniError,
}) => {
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactInterest, setContactInterest] = useState('Entrenamiento semipersonalizado');
  const [contactSubmitted, setContactSubmitted] = useState(false);
  const [isotipoMenuOpen, setIsotipoMenuOpen] = useState(false);
  const [quickDni, setQuickDni] = useState('');
  const [showInstallModal, setShowInstallModal] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { isInstalled, isIOS, isInIframe, install } = usePWAInstall();

  const handleDownloadApp = async () => {
    setIsotipoMenuOpen(false);
    const result = await install();
    if (result === 'unavailable') {
      setShowInstallModal(true);
    }
  };

  const handleQuickDniSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = cleanDni(quickDni);
    if (cleaned.length < 6 || dniLoading) return;
    onSubmitDni(cleaned);
  };

  useEffect(() => {
    const updateHeaderState = () => {
      setScrolled(window.scrollY > 20);
    };
    updateHeaderState();
    window.addEventListener('scroll', updateHeaderState, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateHeaderState);
    };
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

  const handleInquiry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !contactPhone.trim()) return;
    setContactSubmitted(true);
  };

  return (
    <div className="min-h-screen bg-[#0A0A0C] text-[#141615] flex flex-col">
      {/* Floating Menu Bar: transparent at top, dark blurred as soon as user scrolls */}
      <header
        className={`fixed top-0 left-0 right-0 z-30 pt-safe transition-colors duration-300 border-b ${
          scrolled
            ? 'bg-[#0A0A0C]/95 backdrop-blur-md border-white/10'
            : 'bg-transparent border-transparent'
        }`}
      >
        <div className="max-w-6xl mx-auto px-5 sm:px-6 h-[68px] flex items-center justify-between gap-8">
          <a
            href="#inicio"
            className="flex items-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005cf8]"
            aria-label="Reactive Club de Entrenamiento - Inicio"
          >
            <img
              src="/assets/brand/reactive_logo_white.png"
              alt="REACTIVE Club de Entrenamiento"
              className="h-7 sm:h-8 w-auto object-contain shrink-0"
            />
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-neutral-300">
            <a href="#proceso" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Proceso
            </a>
            <a href="#servicios" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Servicios
            </a>
            <a href="#consulta" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Contacto
            </a>
            <button
              type="button"
              onClick={onGoToCoach}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Coach
            </button>
          </nav>

          <div className="relative flex items-center shrink-0" ref={menuRef}>
            <button
              type="button"
              onClick={() => {
                setIsotipoMenuOpen((v) => {
                  const next = !v;
                  if (next) onClearDniError?.();
                  return next;
                });
              }}
              aria-label="Menú de acceso rápido"
              aria-expanded={isotipoMenuOpen}
              className={`flex items-center justify-center w-10 h-10 rounded-full border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005cf8] shrink-0 ${
                isotipoMenuOpen
                  ? 'bg-white/15 border-white/25 scale-95'
                  : 'bg-transparent border-transparent hover:bg-white/10'
              }`}
            >
              <img
                src="/assets/brand/reactive_isotipo_white.png"
                alt="REACTIVE"
                className="h-5 w-auto object-contain"
              />
            </button>

            {isotipoMenuOpen && (
              <div
                role="dialog"
                aria-label="Acceso rápido REACTIVE"
                className="fixed sm:absolute right-4 sm:right-0 top-[76px] sm:top-13 z-50 w-[min(320px,calc(100vw-2rem))] rounded-2xl bg-[#0E1014]/95 backdrop-blur-xl text-white border border-white/12 shadow-[0_24px_64px_rgba(0,0,0,0.65)] overflow-hidden font-sans"
              >
                <div
                  aria-hidden="true"
                  className="h-[2px] w-full bg-gradient-to-r from-[#005cf8] via-white/30 to-[#C2184C]"
                />

                <div className="p-4 space-y-4">
                  {/* Top row */}
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src="/assets/brand/reactive_isotipo_white.png"
                        alt=""
                        className="h-4 w-auto object-contain opacity-90 shrink-0"
                      />
                      <p className="text-sm font-semibold text-white truncate">
                        Acceso rápido
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsotipoMenuOpen(false)}
                      aria-label="Cerrar menú"
                      className="w-8 h-8 -mr-1.5 rounded-full flex items-center justify-center text-neutral-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Quick DNI login */}
                  <form
                    onSubmit={handleQuickDniSubmit}
                    className="rounded-xl bg-white/[0.04] border border-white/10 p-3 space-y-2.5"
                  >
                    <label
                      htmlFor="quick-dni-input"
                      className="block text-xs font-medium text-neutral-300"
                    >
                      Ingresar con DNI
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id="quick-dni-input"
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder="Ej: 40123456"
                        value={quickDni}
                        onChange={(e) => {
                          setQuickDni(cleanDni(e.target.value));
                          if (dniError) onClearDniError?.();
                        }}
                        className="min-w-0 flex-1 h-10 px-3 rounded-lg bg-[#0A0A0C] border border-white/15 focus:border-[#005cf8] focus:ring-2 focus:ring-[#005cf8]/25 focus:outline-none text-sm tabular-nums text-white placeholder:text-neutral-500 transition-colors"
                      />
                      <button
                        type="submit"
                        disabled={dniLoading || cleanDni(quickDni).length < 6}
                        className="h-10 px-3.5 rounded-lg bg-[#005cf8] hover:bg-[#004ad1] disabled:bg-white/10 disabled:text-neutral-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors shrink-0"
                      >
                        {dniLoading ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <>
                            Entrar
                            <ArrowRight className="w-3.5 h-3.5" />
                          </>
                        )}
                      </button>
                    </div>
                    {dniError && (
                      <p className="text-[11px] font-medium text-[#F87171] leading-snug" role="alert">
                        {dniError}
                      </p>
                    )}
                  </form>

                  {/* Actions */}
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setIsotipoMenuOpen(false);
                        onGoToCoach();
                      }}
                      className="w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left hover:bg-white/[0.07] transition-colors group"
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-[#005cf8]/15 text-[#6EA8FF] flex items-center justify-center shrink-0">
                          <ShieldCheck className="w-4 h-4" />
                        </span>
                        <span className="text-sm font-medium text-neutral-100 group-hover:text-white truncate">
                          Panel de Coaches
                        </span>
                      </span>
                      <ArrowRight className="w-4 h-4 text-neutral-500 group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0" />
                    </button>

                    <a
                      href={WHATSAPP_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setIsotipoMenuOpen(false)}
                      className="w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left hover:bg-white/[0.07] transition-colors group"
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-[#25D366]/15 text-[#25D366] flex items-center justify-center shrink-0">
                          <svg
                            viewBox="0 0 32 32"
                            className="w-4 h-4 fill-current"
                            aria-hidden="true"
                          >
                            <path d="M16.002 3C9.373 3 4 8.373 4 15.002c0 2.118.553 4.184 1.604 6.004L4 29l8.203-1.564a11.96 11.96 0 0 0 3.799.616C22.627 28.052 28 22.679 28 16.05 28 9.421 22.627 3 16.002 3zm0 22.878a9.89 9.89 0 0 1-3.35-.582l-.24-.086-4.869.928.943-4.745-.156-.248A9.856 9.856 0 0 1 6.13 15.002c0-5.442 4.43-9.872 9.872-9.872 5.441 0 9.87 4.43 9.87 9.872 0 5.441-4.429 10.876-9.87 10.876zm5.417-7.38c-.297-.149-1.758-.868-2.03-.967-.273-.099-.471-.149-.67.149-.198.297-.767.967-.94 1.165-.174.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.884-.788-1.48-1.761-1.653-2.059-.174-.297-.018-.458.13-.606.134-.133.298-.347.446-.521.149-.173.198-.297.298-.495.099-.198.05-.372-.025-.521-.074-.148-.669-1.612-.917-2.207-.242-.579-.487-.5-.67-.51l-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.174-1.413-.075-.124-.273-.198-.57-.347z" />
                          </svg>
                        </span>
                        <span className="text-sm font-medium text-neutral-100 group-hover:text-white truncate">
                          Contacto por WhatsApp
                        </span>
                      </span>
                      <ArrowUpRight className="w-4 h-4 text-neutral-500 group-hover:text-[#25D366] transition-colors shrink-0" />
                    </a>

                    {!isInstalled && (
                      <button
                        type="button"
                        onClick={() => void handleDownloadApp()}
                        className="w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left hover:bg-white/[0.07] transition-colors group"
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <span className="w-8 h-8 rounded-lg bg-white/10 text-neutral-200 flex items-center justify-center shrink-0">
                            <Download className="w-4 h-4" />
                          </span>
                          <span className="text-sm font-medium text-neutral-100 group-hover:text-white truncate">
                            Descargar como app
                          </span>
                        </span>
                        <ArrowRight className="w-4 h-4 text-neutral-500 group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <main id="inicio" className="flex-1">
        {/* Full-Width Background Image Hero */}
        <section className="relative w-full min-h-[580px] sm:min-h-[640px] lg:min-h-[710px] flex items-end overflow-hidden bg-[#141615]">
          <img
            src={STUDIO_IMAGES.hero}
            alt="Entrenamiento semipersonalizado guiado en estudio luminoso de REACTIVE"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
          {/* Measured contrast scrim so white typography & blue button pop cleanly */}
          <div
            className="absolute inset-0 bg-gradient-to-r from-[#0A0A0C]/90 via-[#0A0A0C]/68 to-[#0A0A0C]/25"
            aria-hidden="true"
          />

          <div className="relative z-10 w-full max-w-6xl mx-auto px-5 sm:px-6 pt-32 pb-10 sm:pb-12 lg:pt-36 lg:pb-[58px]">
            <div className="max-w-[760px]">
              <h1
                className="font-sans not-italic text-[36px] sm:text-[52px] lg:text-[58px] xl:text-[64px] font-extrabold uppercase leading-[0.94] tracking-[-0.04em] text-white text-balance"
                style={{ wordSpacing: '-0.03em' }}
              >
                Construyendo las bases del movimiento
              </h1>

              <p className="mt-6 text-[15px] sm:text-base text-neutral-200 leading-relaxed max-w-lg">
                Evaluamos cómo te movés, diseñamos tu planificación por ciclos y te acompañamos
                sesión a sesión para entrenar mejor, sin dolor y con resultados medibles.
              </p>

              <div className="mt-8">
                <button
                  type="button"
                  onClick={onGoToStudentPlan}
                  className="inline-flex items-center gap-2 px-7 py-4 bg-transparent border border-[#005cf8] text-white text-sm font-semibold hover:bg-[#005cf8]/15 transition-colors whitespace-nowrap"
                >
                  Ir a mi plan de entrenamiento
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Process & Philosophy Section — Black background inspired by REACTIVE Training Club document */}
        <section id="proceso" className="bg-[#0A0A0C] text-[#F7F5F2] border-y border-white/10 py-16 lg:py-24">
          <div className="max-w-6xl mx-auto px-5 sm:px-6">
            {/* Top Header & Philosophy Intro */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
              <div className="lg:col-span-5">
                <p className="text-xs font-semibold text-[#6EA8FF] mb-2">Nuestro proceso</p>
                <h2 className="font-sans not-italic text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-[-0.03em] leading-[1.08] text-white text-balance">
                  “Move well first, then move strong.”
                </h2>
                <p className="mt-3 text-sm font-medium text-neutral-400">
                  (Moverse bien primero, volverse fuerte después.)
                </p>
              </div>

              <div className="lg:col-span-7 space-y-4 text-sm sm:text-[15px] text-neutral-300 leading-relaxed">
                <p>
                  Creamos un entorno donde el movimiento, la fuerza y el desarrollo físico se
                  trabajan de manera organizada, progresiva y adaptada a cada persona: desde
                  quienes recién empiezan hasta deportistas que buscan mejorar su rendimiento.
                </p>
                <p>
                  Cuando se respetan los principios del movimiento, la progresión y la técnica,
                  el entrenamiento es <strong className="text-white">simple, efectivo y seguro</strong>.
                  Antes de aumentar la intensidad o la carga, construimos una base sólida.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Services Section — Inspired by nicolaprida.com & activartebcn.com */}
        <section id="servicios" className="relative bg-white border-b border-[#E3DFD8] py-16 lg:py-24">
          <div
            aria-hidden="true"
            className="absolute top-0 left-0 right-0 h-1 w-full bg-gradient-to-r from-[#005cf8] via-[#4E744B] to-[#C2184C]"
          />
          <div className="max-w-6xl mx-auto px-5 sm:px-6">
            <div className="max-w-2xl mb-12">
              <p className="text-xs font-semibold text-[#6B665D] mb-2">Nuestros servicios</p>
              <h2 className="font-sans not-italic text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-[-0.03em] leading-[1.08] text-[#141615] text-balance">
                Dos modalidades diseñadas alrededor de tu proceso.
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              {/* Primary featured service: Entrenamiento Semipersonalizado */}
              <article className="lg:col-span-7 flex flex-col border border-[#E3DFD8] bg-[#FAF9F7]">
                <div className="aspect-[16/10] bg-[#E8E3DC] overflow-hidden">
                  <img
                    src={STUDIO_IMAGES.semipersonalizado}
                    alt="Coach corrigiendo postura de hip thrust con barra en entrenamiento semipersonalizado"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between">
                  <div>
                    <p className="text-xs font-medium text-[#C2184C]">
                      Modalidad principal · Cupos reducidos
                    </p>
                    <h3 className="mt-2 font-sans not-italic text-2xl sm:text-[26px] font-bold tracking-[-0.025em] leading-tight text-[#141615]">
                      Entrenamiento Semipersonalizado
                    </h3>
                    <p className="mt-3 text-sm sm:text-[15px] text-[#4A4741] leading-relaxed">
                      Cada alumno trabaja su propio plan individual dentro de un grupo reducido,
                      supervisado de cerca por un entrenador. Ideal si buscás ganar fuerza, cuidar
                      articulaciones, rehabilitar molestias o progresar con un método estructurado.
                    </p>
                    <ul className="mt-5 space-y-2 text-sm text-[#383631]">
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#C2184C] shrink-0" />
                        Ficha digital e imprimible con bloques B1, B2 y B3
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#C2184C] shrink-0" />
                        Control de cargas semana a semana e historial de récords
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#C2184C] shrink-0" />
                        Corrección técnica presencial y video de cada ejercicio
                      </li>
                    </ul>
                  </div>

                  <div className="mt-7 pt-5 border-t border-[#E3DFD8]">
                    <a
                      href="#consulta"
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#141615] hover:underline"
                    >
                      Consultar horarios semipersonalizados
                      <ArrowRight className="w-4 h-4" />
                    </a>
                  </div>
                </div>
              </article>

              {/* Secondary services stack */}
              <div className="lg:col-span-5 flex flex-col gap-8">
                <article className="flex-1 flex flex-col border border-[#E3DFD8] bg-[#FAF9F7]">
                  <div className="aspect-[16/10] bg-[#E8E3DC] overflow-hidden">
                    <img
                      src={STUDIO_IMAGES.funcional}
                      alt="Clase dinámica de entrenamiento funcional grupal con kettlebells y medicine balls"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-6 flex-1 flex flex-col justify-between">
                    <div>
                      <p className="text-xs font-medium text-[#4E744B] inline-flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5" />
                        Energía en grupo · Todos los niveles
                      </p>
                      <h3 className="mt-2 font-sans not-italic text-xl sm:text-2xl font-bold tracking-[-0.025em] leading-tight text-[#141615]">
                        Funcional Grupal
                      </h3>
                      <p className="mt-2 text-sm text-[#4A4741] leading-relaxed">
                        Sesiones dinámicas de fuerza útil, potencia, coordinación y capacidad
                        aeróbica en comunidad, con variantes adaptadas a tu nivel actual.
                      </p>
                    </div>
                  </div>
                </article>

                <article className="flex-1 flex flex-col border border-[#E3DFD8] bg-[#FAF9F7]">
                  <div className="aspect-[16/10] bg-[#E8E3DC] overflow-hidden">
                    <img
                      src={STUDIO_IMAGES.evaluacion}
                      alt="Evaluación inicial de movilidad y patrones de movimiento con coach"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-6 flex-1 flex flex-col justify-between">
                    <div>
                      <p className="text-xs font-medium text-[#356299] inline-flex items-center gap-1.5">
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        Diagnóstico y seguimiento
                      </p>
                      <h3 className="mt-2 font-sans not-italic text-xl sm:text-2xl font-bold tracking-[-0.025em] leading-tight text-[#141615]">
                        Evaluación y Proceso
                      </h3>
                      <p className="mt-2 text-sm text-[#4A4741] leading-relaxed">
                        Test de patrones motores, movilidad y fuerza base para armar un camino
                        progresivo, prevenir lesiones y revisar avances mes a mes.
                      </p>
                    </div>
                  </div>
                </article>
              </div>
            </div>
          </div>
        </section>

        {/* Interactive Phone Mockup Showcase — Perfil, Planificación, Progresos */}
        <PlatformMockupSection />

        {/* Student Portal Bridge + Inquiry Section */}
        <section id="consulta" className="bg-[#141615] text-[#F7F5F2] py-16 lg:py-20">
          <div className="max-w-6xl mx-auto px-5 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            {/* Existing student portal CTA */}
            <div className="lg:col-span-6 flex flex-col justify-between">
              <div>
                <h2 className="font-sans not-italic text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-[-0.03em] leading-[1.08] text-white text-balance">
                  ¿Ya entrenás en Reactive Training Club?
                </h2>
                <p className="mt-4 text-sm sm:text-base text-[#C8C3BA] leading-relaxed max-w-lg">
                  Entrá con tu DNI para ver tu rutina en formato ficha, cargar tus pesos semana a
                  semana, mirar los videos técnicos de cada ejercicio, revisar tu progreso e
                  imprimir tu plan en PDF.
                </p>
                <button
                  type="button"
                  onClick={onGoToStudentPlan}
                  className="mt-7 inline-flex items-center gap-2 px-6 py-3.5 bg-[#005cf8] text-white text-sm font-semibold hover:bg-[#004ad1] transition-colors whitespace-nowrap"
                >
                  Ir a mi plan de entrenamiento
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* New prospect inquiry form */}
            <div className="lg:col-span-6 bg-[#1E211F] border border-[#2F3330] p-6 sm:p-8">
              <h3 className="text-lg font-semibold text-white">
                Quiero empezar o agendar evaluación
              </h3>
              <p className="mt-1 text-xs text-[#B6B1A8]">
                Dejanos tus datos y te contactamos para coordinar tu primera clase o evaluación inicial.
              </p>

              {contactSubmitted ? (
                <div className="mt-6 p-5 bg-[#262B28] border border-[#3E4741]">
                  <p className="text-sm font-semibold text-white">
                    ¡Gracias, {contactName}!
                  </p>
                  <p className="mt-1 text-xs text-[#C8C3BA] leading-relaxed">
                    Registramos tu consulta por <strong className="text-white">{contactInterest}</strong>.
                    En breve nos comunicamos al {contactPhone} para coordinar tu evaluación.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setContactSubmitted(false);
                      setContactName('');
                      setContactPhone('');
                    }}
                    className="mt-4 text-xs font-medium text-[#F7F5F2] underline"
                  >
                    Enviar otra consulta
                  </button>
                </div>
              ) : (
                <form onSubmit={handleInquiry} className="mt-5 space-y-4">
                  <div>
                    <label htmlFor="lead-name" className="block text-xs text-[#C8C3BA] mb-1">
                      Nombre y apellido
                    </label>
                    <input
                      id="lead-name"
                      type="text"
                      required
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="Ej: Sofía Gómez"
                      className="w-full h-11 px-3.5 bg-[#141615] border border-[#383C39] text-sm text-white placeholder:text-[#6B6E6C] focus:outline-none focus:border-[#F7F5F2]"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="lead-phone" className="block text-xs text-[#C8C3BA] mb-1">
                        WhatsApp / Teléfono
                      </label>
                      <input
                        id="lead-phone"
                        type="tel"
                        required
                        value={contactPhone}
                        onChange={(e) => setContactPhone(e.target.value)}
                        placeholder="+54 9 11..."
                        className="w-full h-11 px-3.5 bg-[#141615] border border-[#383C39] text-sm text-white placeholder:text-[#6B6E6C] focus:outline-none focus:border-[#F7F5F2]"
                      />
                    </div>
                    <div>
                      <label htmlFor="lead-interest" className="block text-xs text-[#C8C3BA] mb-1">
                        Me interesa
                      </label>
                      <select
                        id="lead-interest"
                        value={contactInterest}
                        onChange={(e) => setContactInterest(e.target.value)}
                        className="w-full h-11 px-3 bg-[#141615] border border-[#383C39] text-sm text-white focus:outline-none focus:border-[#F7F5F2]"
                      >
                        <option>Entrenamiento semipersonalizado</option>
                        <option>Funcional grupal</option>
                        <option>Evaluación inicial + plan</option>
                      </select>
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="w-full h-11 bg-[#C2184C] text-white text-sm font-semibold hover:bg-[#A31340] transition-colors"
                  >
                    Solicitar información
                  </button>
                </form>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Black Footer matching Navbar brand */}
      <footer className="bg-[#0A0A0C] border-t border-white/10 py-8 pb-safe">
        <div className="max-w-6xl mx-auto px-5 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-neutral-400">
          <div className="flex flex-col sm:flex-row items-center gap-3 sm:gap-5">
            <img
              src="/assets/brand/reactive_logo_white.png"
              alt="REACTIVE Club de Entrenamiento"
              className="h-5 sm:h-6 w-auto object-contain"
            />
            <span className="inline-flex items-center gap-1.5 text-neutral-200 font-medium">
              <MapPin className="w-3.5 h-3.5 text-[#FF3B1F] shrink-0" />
              Dean Funes 12, Mar del Plata
            </span>
          </div>
          <div className="flex items-center gap-6">
            <a href="#proceso" className="hover:text-white transition-colors">Proceso</a>
            <a href="#servicios" className="hover:text-white transition-colors">Servicios</a>
            <button type="button" onClick={onGoToStudentPlan} className="hover:text-white font-medium text-neutral-200 transition-colors">
              Portal Alumnos
            </button>
            <button type="button" onClick={onGoToCoach} className="hover:text-white transition-colors">
              Coach
            </button>
          </div>
          <span>© 2026 REACTIVE Club de Entrenamiento</span>
        </div>
      </footer>

      {/* Floating WhatsApp Button (bottom-right corner) */}
      <a
        href="https://wa.me/5492235056461?text=Hola%20REACTIVE!%20Quiero%20consultar%20por%20los%20entrenamientos."
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Escribir por WhatsApp al +54 223 5056461"
        title="Consultanos por WhatsApp"
        className="fixed bottom-5 right-5 z-40 w-11 h-11 rounded-full bg-white text-[#25D366] border border-neutral-200 shadow-lg hover:bg-neutral-50 hover:scale-105 transition-all flex items-center justify-center focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#25D366]/40"
      >
        <svg
          viewBox="0 0 32 32"
          className="w-6 h-6 fill-current"
          aria-hidden="true"
        >
          <path d="M16.002 3C9.373 3 4 8.373 4 15.002c0 2.118.553 4.184 1.604 6.004L4 29l8.203-1.564a11.96 11.96 0 0 0 3.799.616C22.627 28.052 28 22.679 28 16.05 28 9.421 22.627 3 16.002 3zm0 22.878a9.89 9.89 0 0 1-3.35-.582l-.24-.086-4.869.928.943-4.745-.156-.248A9.856 9.856 0 0 1 6.13 15.002c0-5.442 4.43-9.872 9.872-9.872 5.441 0 9.87 4.43 9.87 9.872 0 5.441-4.429 10.876-9.87 10.876zm5.417-7.38c-.297-.149-1.758-.868-2.03-.967-.273-.099-.471-.149-.67.149-.198.297-.767.967-.94 1.165-.174.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.884-.788-1.48-1.761-1.653-2.059-.174-.297-.018-.458.13-.606.134-.133.298-.347.446-.521.149-.173.198-.297.298-.495.099-.198.05-.372-.025-.521-.074-.148-.669-1.612-.917-2.207-.242-.579-.487-.5-.67-.51l-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.174-1.413-.075-.124-.273-.198-.57-.347z" />
        </svg>
      </a>

      <PWAInstallModal
        isOpen={showInstallModal}
        isIOS={isIOS}
        isInIframe={isInIframe}
        onClose={() => setShowInstallModal(false)}
      />
    </div>
  );
};
