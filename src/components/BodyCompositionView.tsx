import React, { useMemo } from 'react';
import { Activity, ArrowLeft, Award, Scale, ShieldCheck } from 'lucide-react';
import { buildDefaultCover, loadClientEvaluations } from '../lib/adminStore';
import { formatDateEs } from '../lib/utils';
import { ClientProfile, PlanCoverSheet } from '../types';

interface BodyCompositionViewProps {
  client: ClientProfile;
  cover?: PlanCoverSheet | null;
  onBackToHome: () => void;
}

export const BodyCompositionView: React.FC<BodyCompositionViewProps> = ({
  client,
  cover: coverProp,
  onBackToHome,
}) => {
  const cover = useMemo(
    () =>
      coverProp
        ? { ...buildDefaultCover(client), ...coverProp, dni: client.dni }
        : buildDefaultCover(client),
    [client, coverProp],
  );

  const evaluations = useMemo(() => loadClientEvaluations(client.dni), [client.dni]);

  const weightVal = cover.weightKg?.trim();
  const muscleVal = cover.musclePct?.trim();
  const adiposeVal = cover.adiposePct?.trim();

  const muscleNum = Number(String(muscleVal || '').replace(',', '.')) || 0;
  const adiposeNum = Number(String(adiposeVal || '').replace(',', '.')) || 0;
  const hasPercentages = muscleNum > 0 || adiposeNum > 0;

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="bg-[#0A0A0C] text-white border border-white/10 rounded-[5px] p-5 sm:p-6 shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <button
              type="button"
              onClick={onBackToHome}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6EA8FF] hover:text-white transition-colors mb-2"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Volver a Inicio
            </button>
            <h2 className="font-sheet italic text-2xl sm:text-3xl font-extrabold uppercase tracking-wider text-white">
              Composición corporal
            </h2>
            <p className="text-xs text-neutral-400 mt-0.5">
              {client.fullName} · {cover.stageLabel || client.planName}
            </p>
          </div>

          {(cover.startDate || cover.endDate) && (
            <div className="text-left sm:text-right font-mono tabular-nums text-xs text-neutral-400">
              <p className="uppercase text-[10px] tracking-wider text-neutral-500">
                Ciclo vigente
              </p>
              <p className="text-white font-semibold mt-0.5">
                {cover.startDate || '—'} → {cover.endDate || '—'}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* 3 Anthropometry KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-neutral-200 rounded-[5px] p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
              Peso corporal
            </span>
            <Scale className="w-4 h-4 text-[#005cf8]" />
          </div>
          <p className="mt-3 font-mono tabular-nums text-3xl font-bold text-[#111315]">
            {weightVal ? `${weightVal} kg` : 'Sin cargar'}
          </p>
          <p className="mt-1 text-xs text-neutral-500">
            Registro antropométrico actual
          </p>
        </div>

        <div className="bg-white border border-neutral-200 rounded-[5px] p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
              Masa muscular
            </span>
            <Activity className="w-4 h-4 text-[#16A34A]" />
          </div>
          <p className="mt-3 font-mono tabular-nums text-3xl font-bold text-[#111315]">
            {muscleVal ? `${muscleVal}%` : 'Sin cargar'}
          </p>
          <p className="mt-1 text-xs text-neutral-500">
            Porcentaje estimado de masa magra
          </p>
        </div>

        <div className="bg-white border border-neutral-200 rounded-[5px] p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
              Tejido adiposo
            </span>
            <ShieldCheck className="w-4 h-4 text-[#C2184C]" />
          </div>
          <p className="mt-3 font-mono tabular-nums text-3xl font-bold text-[#111315]">
            {adiposeVal ? `${adiposeVal}%` : 'Sin cargar'}
          </p>
          <p className="mt-1 text-xs text-neutral-500">
            Porcentaje estimado de masa grasa
          </p>
        </div>
      </section>

      {/* Distribution bar when measurements are present */}
      {hasPercentages && (
        <section className="bg-white border border-neutral-200 rounded-[5px] p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between text-xs font-semibold text-[#111315]">
            <span>Distribución porcentual registrada</span>
            <span className="font-mono tabular-nums text-neutral-500">
              Músculo {muscleNum}% · Adiposo {adiposeNum}%
            </span>
          </div>
          <div className="h-3 w-full bg-neutral-100 rounded-full overflow-hidden flex">
            {muscleNum > 0 && (
              <div
                className="h-full bg-[#005cf8]"
                style={{ width: `${Math.min(100, muscleNum)}%` }}
                title={`Masa muscular: ${muscleNum}%`}
              />
            )}
            {adiposeNum > 0 && (
              <div
                className="h-full bg-[#C2184C]"
                style={{ width: `${Math.min(100 - Math.min(100, muscleNum), adiposeNum)}%` }}
                title={`Tejido adiposo: ${adiposeNum}%`}
              />
            )}
          </div>
        </section>
      )}

      {/* Coach Observations */}
      <section className="bg-white border border-neutral-200 rounded-[5px] p-5 shadow-xs space-y-2">
        <h3 className="font-sheet italic text-lg font-extrabold uppercase tracking-wide text-[#111315]">
          Observaciones del entrenador
        </h3>
        <p className="text-sm text-neutral-700 leading-relaxed">
          {cover.notes?.trim()
            ? cover.notes
            : 'Tu coach todavía no cargó notas antropométricas específicas en esta planificación.'}
        </p>
      </section>

      {/* Physical Evaluations if available */}
      {evaluations.length > 0 && (
        <section className="bg-white border border-neutral-200 rounded-[5px] overflow-hidden shadow-xs">
          <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
            <h3 className="font-sheet italic text-lg font-extrabold uppercase tracking-wide text-[#111315] flex items-center gap-2">
              <Award className="w-4 h-4 text-[#005cf8]" />
              Evaluaciones físicas registradas
            </h3>
          </div>
          <div className="divide-y divide-neutral-100">
            {[...evaluations]
              .sort((a, b) => b.date.localeCompare(a.date))
              .slice(0, 8)
              .map((ev) => (
                <div
                  key={ev.id}
                  className="px-5 py-3 flex items-center justify-between gap-4 text-sm"
                >
                  <div>
                    <p className="font-semibold text-[#111315]">{ev.testName}</p>
                    <p className="text-xs text-neutral-500">
                      {formatDateEs(ev.date)}
                      {ev.notes ? ` · ${ev.notes}` : ''}
                    </p>
                  </div>
                  <span className="font-mono tabular-nums font-bold text-[#005cf8] whitespace-nowrap">
                    {ev.value} {ev.unit}
                  </span>
                </div>
              ))}
          </div>
        </section>
      )}
    </div>
  );
};
