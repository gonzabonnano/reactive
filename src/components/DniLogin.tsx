import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { SEED_CLIENTS } from '../data/seedData';
import { cleanDni, getPaymentStatusLabel } from '../lib/utils';

interface DniLoginProps {
  loading: boolean;
  errorMessage: string | null;
  onSubmitDni: (dni: string) => void;
  onOpenCoach: () => void;
  onBackToHome?: () => void;
}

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
    <div className="min-h-screen bg-[#0A0A0C] text-[#F7F5F2] flex flex-col">
      {/* Black header matching brand navbar */}
      <header className="w-full bg-[#0A0A0C]/95 backdrop-blur-md border-b border-white/10">
        <div className="max-w-6xl mx-auto px-5 sm:px-6 h-[68px] flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={onBackToHome}
            className="flex items-center gap-2.5 shrink-0"
            aria-label="REACTIVE Club de Entrenamiento - Inicio"
          >
            <img src="/assets/brand/reactive_logo_white.png" alt="REACTIVE Club de Entrenamiento" className="h-7 sm:h-8 w-auto object-contain" />
          </button>
          <div className="flex items-center gap-6 shrink-0">
            {onBackToHome && (
              <button
                type="button"
                onClick={onBackToHome}
                className="text-sm font-medium text-neutral-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Inicio
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 pt-10 pb-16">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          {/* Left Editorial Identity */}
          <div className="lg:col-span-7 flex flex-col justify-center">
            <h1 className="font-sheet italic text-5xl sm:text-6xl font-extrabold uppercase tracking-tight leading-[0.95] text-white text-balance">
              Tu rutina, tus pesos y tus pagos en un solo lugar.
            </h1>

            <p className="mt-5 text-base text-neutral-300 max-w-xl leading-relaxed">
              Ingresá con tu número de DNI para abrir tu planificación mensual,
              registrar los kilos semana a semana, consultar el video técnico de cada ejercicio y revisar
              el vencimiento de tu cuota.
            </p>

            {/* Quick preview profiles for immediate testing */}
            <div className="mt-10 pt-6 border-t border-white/10">
              <p className="text-xs font-semibold text-neutral-400 mb-3">
                Perfiles de demostración disponibles
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {SEED_CLIENTS.map((c) => (
                  <button
                    key={c.dni}
                    type="button"
                    disabled={loading}
                    onClick={() => onSubmitDni(c.dni)}
                    className="text-left p-3.5 bg-[#14171D] border border-white/10 hover:border-[#005cf8] transition-colors group"
                  >
                    <div className="font-semibold text-sm text-white truncate group-hover:text-[#6EA8FF] transition-colors">
                      {c.fullName}
                    </div>
                    <div className="mt-1 text-xs font-mono tabular-nums text-neutral-400">
                      DNI {c.dni}
                    </div>
                    <div className="mt-1.5 text-xs text-neutral-300">
                      Plan {c.planNumber} · {getPaymentStatusLabel(c.paymentStatus)}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right Entry Form Sheet */}
          <div className="lg:col-span-5 flex flex-col justify-center">
            <div className="bg-[#14171D] border border-white/10 p-7 sm:p-9 shadow-2xl">
              <div className="mb-6">
                <img
                  src="/assets/brand/reactive_logo_white.png"
                  alt="REACTIVE Club de Entrenamiento"
                  className="h-8 sm:h-9 w-auto object-contain"
                />
              </div>

              <h2 className="text-xl font-semibold text-white">
                Ingresar a mi perfil
              </h2>
              <p className="mt-1.5 text-sm text-neutral-400">
                Escribí tu DNI sin puntos ni espacios.
              </p>

              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="dni-input"
                    className="block text-xs font-semibold text-neutral-300 mb-1.5"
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
                    className="w-full h-12 px-4 bg-[#0A0A0C] border border-white/15 focus:border-[#005cf8] focus:ring-2 focus:ring-[#005cf8]/25 focus:outline-none text-lg font-mono tabular-nums tracking-wider text-white placeholder:text-neutral-500 transition-colors"
                  />
                </div>

                {errorMessage && (
                  <p className="text-xs font-medium text-[#F87171]" role="alert">
                    {errorMessage}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loading || cleanDni(dniInput).length < 6}
                  className="w-full h-12 px-5 bg-[#005cf8] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#004ad1] disabled:bg-white/10 disabled:text-neutral-500 transition-colors"
                >
                  {loading ? 'Buscando perfil...' : 'Entrar con mi DNI'}
                  {!loading && <ArrowRight className="w-4 h-4" />}
                </button>
              </form>

              <div className="mt-6 pt-5 border-t border-white/10 flex items-center justify-between text-xs text-neutral-400">
                <span>¿Sos el entrenador?</span>
                <button
                  type="button"
                  onClick={onOpenCoach}
                  className="font-semibold text-[#6EA8FF] hover:text-white hover:underline transition-colors"
                >
                  Abrir Panel Coach
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
