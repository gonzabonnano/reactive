import React, { useState } from 'react';
import { ArrowRight, ShieldCheck } from 'lucide-react';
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
    <div className="min-h-screen bg-[#F6F7F8] flex flex-col">
      {/* Black header matching brand navbar */}
      <header className="w-full bg-[#0A0A0C] border-b border-white/10">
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
            <button
              type="button"
              onClick={onOpenCoach}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-neutral-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="w-4 h-4" />
              Acceso Coach
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 pt-10 pb-16">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          {/* Left Editorial Identity */}
          <div className="lg:col-span-7 flex flex-col justify-center">
            {/* Signature color stripe reflecting B1, B2, B3 blocks */}
            <div className="flex items-center gap-1.5 mb-6" aria-hidden="true">
              <span className="h-1.5 w-12 bg-[#C2184C]" />
              <span className="h-1.5 w-12 bg-[#4E744B]" />
              <span className="h-1.5 w-12 bg-[#356299]" />
            </div>

            <h1 className="font-sheet italic text-5xl sm:text-6xl font-extrabold uppercase tracking-tight leading-[0.95] text-[#111315] text-balance">
              Tu rutina, tus pesos y tus pagos en un solo lugar.
            </h1>

            <p className="mt-5 text-base text-neutral-600 max-w-xl leading-relaxed">
              Ingresá con tu número de DNI para abrir tu planificación mensual en formato ficha,
              registrar los kilos semana a semana, consultar la técnica de cada ejercicio y revisar
              el vencimiento de tu cuota.
            </p>

            {/* Quick preview profiles for immediate testing */}
            <div className="mt-10 pt-6 border-t border-neutral-200">
              <p className="text-xs font-semibold text-neutral-500 mb-3">
                Perfiles de demostración disponibles
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {SEED_CLIENTS.map((c) => (
                  <button
                    key={c.dni}
                    type="button"
                    disabled={loading}
                    onClick={() => onSubmitDni(c.dni)}
                    className="text-left p-3.5 bg-white border border-neutral-200 hover:border-[#111315] transition-colors group"
                  >
                    <div className="font-semibold text-sm text-[#111315] truncate group-hover:underline">
                      {c.fullName}
                    </div>
                    <div className="mt-1 text-xs font-mono tabular-nums text-neutral-500">
                      DNI {c.dni}
                    </div>
                    <div className="mt-1.5 text-xs text-neutral-600">
                      Plan {c.planNumber} · {getPaymentStatusLabel(c.paymentStatus)}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right Entry Form Sheet */}
          <div className="lg:col-span-5 flex flex-col justify-center">
            <div className="bg-white border border-neutral-200 p-7 sm:p-9">
              <div className="inline-block bg-[#111315] px-3 py-1 mb-5">
                <span className="font-sheet italic text-lg font-extrabold uppercase tracking-wider text-white">
                  Portal Alumnos
                </span>
              </div>

              <h2 className="text-xl font-semibold text-[#111315]">
                Ingresar a mi perfil
              </h2>
              <p className="mt-1.5 text-sm text-neutral-600">
                Escribí tu DNI sin puntos ni espacios.
              </p>

              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="dni-input"
                    className="block text-xs font-semibold text-neutral-700 mb-1.5"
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
                    className="w-full h-12 px-4 bg-[#F8F9FA] border border-neutral-300 focus:border-[#111315] focus:bg-white focus:outline-none text-lg font-mono tabular-nums tracking-wider text-[#111315] transition-colors"
                  />
                </div>

                {errorMessage && (
                  <p className="text-xs font-medium text-[#B91C1C]" role="alert">
                    {errorMessage}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loading || cleanDni(dniInput).length < 6}
                  className="w-full h-12 px-5 bg-[#111315] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-neutral-800 disabled:bg-neutral-300 disabled:text-neutral-500 transition-colors"
                >
                  {loading ? 'Buscando perfil...' : 'Entrar con mi DNI'}
                  {!loading && <ArrowRight className="w-4 h-4" />}
                </button>
              </form>

              <div className="mt-6 pt-5 border-t border-neutral-200 flex items-center justify-between text-xs text-neutral-500">
                <span>¿Sos el entrenador?</span>
                <button
                  type="button"
                  onClick={onOpenCoach}
                  className="font-semibold text-[#111315] hover:underline"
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
