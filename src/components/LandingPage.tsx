import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Mail,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
} from 'lucide-react';
import { PlatformMockupSection } from './PlatformMockupSection';

interface LandingPageProps {
  onGoToStudentPlan: () => void;
  onGoToCoach: () => void;
}

const STUDIO_IMAGES = {
  hero: '/src/assets/images/hero_reactive_studio_1798297617805.jpg',
  semipersonalizado: '/src/assets/images/service_semipersonalizado_1798297617968.jpg',
  evaluacion: '/src/assets/images/service_evaluacion_1798297618731.jpg',
  funcional: '/src/assets/images/service_funcional_grupal_1798297620171.jpg',
};

export const LandingPage: React.FC<LandingPageProps> = ({
  onGoToStudentPlan,
  onGoToCoach,
}) => {
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactInterest, setContactInterest] = useState('Entrenamiento semipersonalizado');
  const [contactSubmitted, setContactSubmitted] = useState(false);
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

  const handleInquiry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !contactPhone.trim()) return;
    setContactSubmitted(true);
  };

  return (
    <div className="min-h-screen bg-[#F7F5F2] text-[#141615] flex flex-col">
      {/* Black Floating Menu Bar with ONLY the white REACTIVE logo (blue preserved) + #005cf8 button */}
      <header className="sticky top-0 z-30 bg-[#0A0A0C]/95 backdrop-blur-md border-b border-white/10">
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
                    REACTIVE Club
                  </p>
                  <p className="text-xs font-semibold truncate mt-0.5">
                    Accesos rápidos
                  </p>
                </div>

                <div className="py-1 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setIsotipoMenuOpen(false);
                      onGoToStudentPlan();
                    }}
                    className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-white font-semibold bg-[#005cf8]/20 hover:bg-[#005cf8] transition-colors"
                  >
                    <ClipboardList className="w-3.5 h-3.5 text-[#6EA8FF]" />
                    Ir a mi plan de entrenamiento
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsotipoMenuOpen(false);
                      onGoToCoach();
                    }}
                    className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-neutral-200 hover:bg-white/10 hover:text-white"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#6EA8FF]" />
                    Panel de Coaches
                  </button>

                  <div className="my-1 border-t border-white/10" />

                  <a
                    href="#proceso"
                    onClick={() => setIsotipoMenuOpen(false)}
                    className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-neutral-300 hover:bg-white/10 hover:text-white"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Nuestro proceso
                  </a>
                  <a
                    href="#servicios"
                    onClick={() => setIsotipoMenuOpen(false)}
                    className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-neutral-300 hover:bg-white/10 hover:text-white"
                  >
                    <Users className="w-3.5 h-3.5" />
                    Nuestros servicios
                  </a>
                  <a
                    href="#plataforma"
                    onClick={() => setIsotipoMenuOpen(false)}
                    className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-neutral-300 hover:bg-white/10 hover:text-white"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    La plataforma
                  </a>
                  <a
                    href="#consulta"
                    onClick={() => setIsotipoMenuOpen(false)}
                    className="w-full px-3.5 py-2 text-left flex items-center gap-2.5 text-neutral-300 hover:bg-white/10 hover:text-white"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    Contacto
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <main id="inicio" className="flex-1">
        {/* Full-Width Background Image Hero */}
        <section className="relative w-full min-h-[520px] sm:min-h-[580px] lg:min-h-[650px] flex items-center overflow-hidden bg-[#141615]">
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

          <div className="relative z-10 w-full max-w-6xl mx-auto px-5 sm:px-6 py-20 lg:py-24">
            <div className="max-w-xl">
              <p className="text-xs sm:text-sm font-semibold tracking-wide text-neutral-200 mb-3">
                Entrenamiento semipersonalizado · Funcional grupal
              </p>

              <h1 className="font-sheet italic text-5xl sm:text-6xl lg:text-7xl font-extrabold uppercase leading-[0.94] tracking-tight text-white text-balance">
                Fuerza consciente, proceso real y seguimiento cercano.
              </h1>

              <p className="mt-5 text-[15px] sm:text-base text-neutral-200 leading-relaxed max-w-md">
                Evaluamos cómo te movés, diseñamos tu planificación por ciclos y te acompañamos
                sesión a sesión para entrenar mejor, sin dolor y con resultados medibles.
              </p>

              <div className="mt-8">
                <button
                  type="button"
                  onClick={onGoToStudentPlan}
                  className="inline-flex items-center gap-2 px-7 py-4 bg-[#005cf8] text-white text-sm font-semibold hover:bg-[#004ad1] transition-colors whitespace-nowrap shadow-lg"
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
          <div className="max-w-6xl mx-auto px-5 sm:px-6 space-y-12">
            {/* Top Header & Philosophy Intro */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
              <div className="lg:col-span-5">
                <p className="text-xs font-semibold text-[#6EA8FF] mb-2">Nuestro proceso</p>
                <h2 className="font-sheet italic text-4xl sm:text-5xl font-extrabold uppercase tracking-tight leading-[0.95] text-white text-balance">
                  “Move well first, then move strong.”
                </h2>
                <p className="mt-3 text-sm italic text-neutral-300">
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

            {/* Middle Row: 3-Tier Performance Pyramid + Training System */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center pt-10 border-t border-white/10">
              {/* Visual 3-Tier Pyramid Diagram */}
              <div className="lg:col-span-7 flex flex-col items-center">
                <div className="relative w-full max-w-lg py-6 px-3">
                  {/* Subtle triangle backdrop */}
                  <svg
                    viewBox="0 0 400 220"
                    className="absolute inset-0 w-full h-full pointer-events-none"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <polygon
                      points="200,4 396,216 4,216"
                      fill="rgba(255,255,255,0.06)"
                      stroke="rgba(255,255,255,0.14)"
                      strokeWidth="1.5"
                    />
                  </svg>

                  <div className="relative z-10 flex flex-col items-center gap-3.5">
                    {/* Top Tier: Habilidades */}
                    <div className="w-[54%] sm:w-[46%] bg-[#B03A2E] text-white px-3 py-3 text-center shadow-lg">
                      <p className="font-sheet italic text-sm sm:text-base font-extrabold uppercase tracking-wider leading-tight">
                        Habilidades
                      </p>
                      <p className="text-[10px] sm:text-[11px] text-white/90 mt-0.5 leading-snug">
                        (específicas del deporte: técnica - táctica)
                      </p>
                    </div>

                    {/* Middle Tier: Capacidades del movimiento */}
                    <div className="w-[78%] sm:w-[72%] bg-[#3E8E41] text-white px-4 py-3 text-center shadow-lg">
                      <p className="font-sheet italic text-sm sm:text-base font-extrabold uppercase tracking-wider leading-tight">
                        Capacidades del movimiento
                      </p>
                      <p className="text-[10px] sm:text-[11px] text-white/90 mt-0.5 leading-snug">
                        (fuerza, agilidad, potencia, resistencia, flexibilidad)
                      </p>
                    </div>

                    {/* Base Tier: Fundamentos del movimiento */}
                    <div className="w-full bg-[#005cf8] text-white px-4 py-3.5 text-center shadow-lg">
                      <p className="font-sheet italic text-sm sm:text-base font-extrabold uppercase tracking-wider leading-tight">
                        Fundamentos del movimiento
                      </p>
                      <p className="text-[10px] sm:text-[11px] text-white/90 mt-0.5 leading-snug">
                        (movilidad, estabilidad, simetría, control motor)
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Sistema de Entrenamiento Summary */}
              <div className="lg:col-span-5 space-y-4">
                <h3 className="font-sheet italic text-2xl sm:text-3xl font-extrabold uppercase tracking-wide text-white">
                  Sistema de entrenamiento
                </h3>
                <p className="text-sm text-neutral-300 leading-relaxed">
                  Primero aprendemos a controlar el cuerpo y desarrollar patrones de movimiento
                  eficientes; luego progresamos hacia mayores niveles de fuerza y rendimiento.
                </p>
                <p className="text-sm text-neutral-300 leading-relaxed">
                  Aunque los alumnos comparten una estructura general clara y funcional, cada
                  programa se adapta individualmente según:
                </p>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs sm:text-sm text-white">
                  {[
                    'Experiencia previa',
                    'Nivel de fuerza actual',
                    'Capacidad de movimiento',
                    'Objetivos personales',
                  ].map((item) => (
                    <li
                      key={item}
                      className="flex items-center gap-2 px-3 py-2 bg-white/[0.04] border border-white/10"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#005cf8] shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Services Section — Inspired by nicolaprida.com & activartebcn.com */}
        <section id="servicios" className="bg-white border-y border-[#E3DFD8] py-16 lg:py-24">
          <div className="max-w-6xl mx-auto px-5 sm:px-6">
            <div className="max-w-2xl mb-12">
              <p className="text-xs font-semibold text-[#6B665D] mb-2">Nuestros servicios</p>
              <h2 className="font-sheet italic text-4xl sm:text-5xl font-extrabold uppercase tracking-tight leading-none text-[#141615] text-balance">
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
                    <h3 className="mt-2 font-sheet italic text-3xl font-extrabold uppercase tracking-tight text-[#141615]">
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
                      <h3 className="mt-2 font-sheet italic text-2xl font-extrabold uppercase tracking-tight text-[#141615]">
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
                      <h3 className="mt-2 font-sheet italic text-2xl font-extrabold uppercase tracking-tight text-[#141615]">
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
                <div className="flex items-center gap-1.5 mb-5" aria-hidden="true">
                  <span className="h-1 w-9 bg-[#C2184C]" />
                  <span className="h-1 w-9 bg-[#4E744B]" />
                  <span className="h-1 w-9 bg-[#356299]" />
                </div>
                <h2 className="font-sheet italic text-4xl sm:text-5xl font-extrabold uppercase tracking-tight leading-[0.95] text-white text-balance">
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
      <footer className="bg-[#0A0A0C] border-t border-white/10 py-8">
        <div className="max-w-6xl mx-auto px-5 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-neutral-400">
          <img
            src="/assets/brand/reactive_logo_white.png"
            alt="REACTIVE Club de Entrenamiento"
            className="h-5 sm:h-6 w-auto object-contain"
          />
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
        className="fixed bottom-5 right-5 z-40 w-14 h-14 rounded-full bg-[#25D366] text-white shadow-xl hover:bg-[#1FB858] hover:scale-105 transition-all flex items-center justify-center focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#25D366]/40"
      >
        <svg
          viewBox="0 0 32 32"
          className="w-7 h-7 fill-current"
          aria-hidden="true"
        >
          <path d="M16.002 3C9.373 3 4 8.373 4 15.002c0 2.118.553 4.184 1.604 6.004L4 29l8.203-1.564a11.96 11.96 0 0 0 3.799.616C22.627 28.052 28 22.679 28 16.05 28 9.421 22.627 3 16.002 3zm0 22.878a9.89 9.89 0 0 1-3.35-.582l-.24-.086-4.869.928.943-4.745-.156-.248A9.856 9.856 0 0 1 6.13 15.002c0-5.442 4.43-9.872 9.872-9.872 5.441 0 9.87 4.43 9.87 9.872 0 5.441-4.429 10.876-9.87 10.876zm5.417-7.38c-.297-.149-1.758-.868-2.03-.967-.273-.099-.471-.149-.67.149-.198.297-.767.967-.94 1.165-.174.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.884-.788-1.48-1.761-1.653-2.059-.174-.297-.018-.458.13-.606.134-.133.298-.347.446-.521.149-.173.198-.297.298-.495.099-.198.05-.372-.025-.521-.074-.148-.669-1.612-.917-2.207-.242-.579-.487-.5-.67-.51l-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.174-1.413-.075-.124-.273-.198-.57-.347z" />
        </svg>
      </a>
    </div>
  );
};
