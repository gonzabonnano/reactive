import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Loader2, ShieldCheck } from 'lucide-react';
import { cleanDni } from '../lib/utils';

interface DniLoginProps {
  loading: boolean;
  errorMessage: string | null;
  onSubmitDni: (dni: string) => void;
  onOpenCoach: () => void;
  onBackToHome?: () => void;
}

const HERO_BG = '/src/assets/images/hero_reactive_studio_1798297617805.jpg';

export const DniLogin: React.FC<DniLoginProps> = ({
  loading,
  errorMessage,
  onSubmitDni,
  onOpenCoach,
  onBackToHome,
}) => {
  const [dniInput, setDniInput] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = cleanDni(dniInput);
    if (cleaned.length >= 6) {
      onSubmitDni(cleaned);
    }
  };

  return (
    <div className="relative min-h-screen bg-[#0A0A0C] text-white flex flex-col font-sans overflow-hidden">
      {/* Ambient studio background with deep scrim */}
      <img
        src={HERO_BG}
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center opacity-25"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#0A0A0C]/95 via-[#0A0A0C]/85 to-[#0A0A0C]/95"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 right-0 w-[460px] h-[460px] rounded-full bg-[#005cf8]/18 blur-3xl"
      />

      {/* Top Navigation */}
      <header className="relative z-10 w-full bg-[#0A0A0C]/75 backdrop-blur-md border-b border-white/10 pt-safe">
        <div className="max-w-6xl mx-auto px-5 sm:px-6 h-[68px] flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={onBackToHome}
            className="flex items-center gap-2.5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005cf8] rounded-lg"
            aria-label="REACTIVE Club de Entrenamiento - Inicio"
          >
            <img
              src="/assets/brand/reactive_logo_white.png"
              alt="REACTIVE Club de Entrenamiento"
              className="h-7 sm:h-8 w-auto object-contain"
            />
          </button>

          <div className="flex items-center gap-3 shrink-0">
            {onBackToHome && (
              <button
                type="button"
                onClick={onBackToHome}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium text-neutral-300 hover:text-white hover:bg-white/10 transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="w-4 h-4" />
                Inicio
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Centered Split Layout */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-5 sm:px-6 py-10 sm:py-16">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left Editorial Identity */}
          <div className="lg:col-span-7 space-y-5">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#6EA8FF]">
              Portal de alumnos
            </p>
            <h1 className="font-sans not-italic text-[34px] sm:text-[48px] lg:text-[52px] font-extrabold uppercase tracking-[-0.04em] leading-[0.96] text-white text-balance">
              Tu rutina, tus pesos y tus pagos en un solo lugar.
            </h1>

            <p className="text-sm sm:text-base text-neutral-300 max-w-xl leading-relaxed">
              Ingresá con tu DNI para abrir tu planificación mensual, registrar las cargas
              semana a semana, ver el video técnico de cada ejercicio y consultar el vencimiento
              de tu cuota.
            </p>
          </div>

          {/* Right Elevated Glass Card */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl bg-[#0E1014]/92 backdrop-blur-xl border border-white/12 shadow-[0_24px_64px_rgba(0,0,0,0.65)] overflow-hidden">
              <div
                aria-hidden="true"
                className="h-[2px] w-full bg-gradient-to-r from-[#005cf8] via-white/30 to-[#C2184C]"
              />

              <div className="p-6 sm:p-8">
                <div className="flex items-center justify-between gap-3 mb-6">
                  <img
                    src="/assets/brand/reactive_logo_white.png"
                    alt="REACTIVE"
                    className="h-6 sm:h-7 w-auto object-contain"
                  />
                  <img
                    src="/assets/brand/reactive_isotipo_white.png"
                    alt=""
                    className="h-5 w-auto object-contain opacity-80"
                  />
                </div>

                <h2 className="text-xl font-bold tracking-[-0.02em] text-white">
                  Ingresar a mi perfil
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-neutral-400">
                  Escribí tu DNI sin puntos ni espacios.
                </p>

                <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                  <div>
                    <label
                      htmlFor="dni-input"
                      className="block text-xs font-medium text-neutral-300 mb-1.5"
                    >
                      Número de DNI
                    </label>
                    <input
                      id="dni-input"
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder="Ej: 40123456"
                      value={dniInput}
                      onChange={(e) => setDniInput(cleanDni(e.target.value))}
                      className="w-full h-12 px-4 rounded-xl bg-[#0A0A0C] border border-white/15 focus:border-[#005cf8] focus:ring-2 focus:ring-[#005cf8]/25 focus:outline-none text-base font-medium tabular-nums tracking-wide text-white placeholder:text-neutral-500 transition-colors"
                    />
                  </div>

                  {errorMessage && (
                    <p
                      className="rounded-xl bg-red-500/10 border border-red-500/35 px-3.5 py-2.5 text-xs font-medium text-[#FCA5A5]"
                      role="alert"
                    >
                      {errorMessage}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading || cleanDni(dniInput).length < 6}
                    className="w-full h-12 px-5 rounded-xl bg-[#005cf8] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#004ad1] disabled:bg-white/10 disabled:text-neutral-500 transition-colors"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Buscando perfil...
                      </>
                    ) : (
                      <>
                        Entrar con mi DNI
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </form>

                <div className="mt-6 pt-5 border-t border-white/10 flex items-center justify-between gap-3">
                  <span className="text-xs text-neutral-400">¿Sos entrenador?</span>
                  <button
                    type="button"
                    onClick={onOpenCoach}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#6EA8FF] hover:text-white hover:bg-white/10 transition-colors"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Panel de Coaches
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
