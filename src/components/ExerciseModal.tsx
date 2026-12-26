import React, { useEffect } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ExerciseItem, WeightLog } from '../types';
import { buildExerciseHistory, formatDateEs } from '../lib/utils';
import { ExerciseMediaPanel } from './ExerciseMediaPanel';

interface ExerciseModalProps {
  exercise: ExerciseItem;
  dayCode: string;
  accentHex: string;
  weightLogs: WeightLog[];
  onClose: () => void;
}

export const ExerciseModal: React.FC<ExerciseModalProps> = ({
  exercise,
  dayCode,
  accentHex,
  weightLogs,
  onClose,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const defaultReps = exercise.weeks[0]?.reps || '10';
  const history = buildExerciseHistory(weightLogs, exercise.id, defaultReps);
  const matchingLogs = weightLogs
    .filter((l) => l.exerciseKey === exercise.id)
    .sort((a, b) => (a.recordedAt || '').localeCompare(b.recordedAt || ''));

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Técnica e historial de ${exercise.name}`}
    >
      <div
        className="w-full max-w-xl h-full bg-white shadow-2xl overflow-y-auto flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar with block accent stripe */}
        <div className="sticky top-0 z-10 bg-white border-b border-neutral-200 px-6 py-4 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-neutral-500">
              <span
                className="font-sheet italic font-bold text-sm uppercase tracking-wider"
                style={{ color: accentHex }}
              >
                Ejercicio {exercise.code}
              </span>
              <span aria-hidden="true">·</span>
              <span>{exercise.categoryLabel}</span>
              <span aria-hidden="true">·</span>
              <span>Día {dayCode}</span>
            </div>
            <h2 className="mt-1 text-lg sm:text-xl font-bold text-[#111315] leading-snug">
              {exercise.name}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar detalle"
            className="w-10 h-10 flex items-center justify-center text-neutral-500 hover:text-[#111315] hover:bg-neutral-100 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-7 flex-1">
          {/* YouTube Video Tutorial & Visual Biomechanical Diagram */}
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-2.5">
              Técnica del ejercicio
            </h3>
            <ExerciseMediaPanel
              exercise={exercise}
              accentHex={accentHex}
            />
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-600">
              {exercise.tempo && (
                <span>
                  <strong className="text-[#111315]">Tempo:</strong>{' '}
                  <span className="font-mono">{exercise.tempo}</span>
                </span>
              )}
              <span>
                <strong className="text-[#111315]">Músculos:</strong>{' '}
                {exercise.targetMuscles.join(', ')}
              </span>
            </div>
          </section>

          {/* Coach Note if present */}
          {exercise.coachCue && (
            <section className="bg-[#F8F9FA] border border-neutral-200 px-4 py-3">
              <p className="text-xs font-semibold text-neutral-500">Indicaciones del coach</p>
              <p className="mt-1 text-sm italic text-[#111315]">{exercise.coachCue}</p>
            </section>
          )}

          {/* Execution Cues & Common Mistakes */}
          <section className="grid grid-cols-1 gap-5">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-2.5">
                Pasos clave de ejecución
              </h3>
              <ol className="space-y-2">
                {exercise.steps.map((step, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-sm text-neutral-700 leading-relaxed">
                    <CheckCircle2
                      className="w-4 h-4 mt-0.5 shrink-0"
                      style={{ color: accentHex }}
                    />
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-2.5">
                Errores frecuentes a evitar
              </h3>
              <ul className="space-y-2">
                {exercise.commonMistakes.map((mistake, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-sm text-neutral-700 leading-relaxed">
                    <AlertTriangle className="w-4 h-4 mt-0.5 text-[#B45309] shrink-0" />
                    <span>{mistake}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Progress History & Chart */}
          <section className="pt-5 border-t border-neutral-200">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-500 inline-flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5" />
                Historial de progreso
              </h3>
              {history.points.length > 0 && (
                <span className="text-xs font-mono tabular-nums text-neutral-600">
                  {history.deltaKg >= 0 ? `+${history.deltaKg}` : history.deltaKg} kg en el ciclo
                </span>
              )}
            </div>

            {/* Clean unboxed KPI row */}
            <div className="grid grid-cols-3 gap-4 pb-4 mb-4 border-b border-neutral-200">
              <div>
                <p className="text-[11px] text-neutral-500">Máximo (PR)</p>
                <p className="mt-0.5 font-mono tabular-nums text-lg font-semibold text-[#111315]">
                  {history.personalRecord > 0 ? `${history.personalRecord} kg` : '—'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-neutral-500">1RM Estimado</p>
                <p className="mt-0.5 font-mono tabular-nums text-lg font-semibold text-[#111315]">
                  {history.bestEstimated1RM > 0 ? `${history.bestEstimated1RM} kg` : '—'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-neutral-500">Última carga</p>
                <p className="mt-0.5 font-mono tabular-nums text-lg font-semibold text-[#111315]">
                  {history.latestMax > 0 ? `${history.latestMax} kg` : '—'}
                </p>
              </div>
            </div>

            {history.points.length > 0 ? (
              <>
                <div className="h-[190px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={history.points} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                      <defs>
                        <linearGradient id={`grad-${exercise.id}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={accentHex} stopOpacity={0.22} />
                          <stop offset="95%" stopColor={accentHex} stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                      <XAxis
                        dataKey="dateLabel"
                        tick={{ fontSize: 11, fill: '#6B7280' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#6B7280' }}
                        axisLine={false}
                        tickLine={false}
                        unit="kg"
                      />
                      <Tooltip
                        contentStyle={{
                          border: '1px solid #E5E7EB',
                          borderRadius: 0,
                          fontSize: 12,
                          backgroundColor: '#FFFFFF',
                        }}
                        formatter={(value: unknown) => [`${value} kg`, 'Carga máxima']}
                      />
                      <Area
                        type="monotone"
                        dataKey="maxKg"
                        stroke={accentHex}
                        strokeWidth={2.5}
                        fillOpacity={1}
                        fill={`url(#grad-${exercise.id})`}
                        dot={{ r: 4, fill: accentHex, stroke: '#FFFFFF', strokeWidth: 1.5 }}
                        activeDot={{ r: 6, fill: '#111315' }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>

                {/* Compact log table */}
                <div className="mt-4 overflow-x-auto border border-neutral-200">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#F8F9FA] border-b border-neutral-200 text-neutral-600">
                        <th className="py-2 px-3 font-semibold">Semana</th>
                        <th className="py-2 px-2 font-semibold text-center">Kg 1</th>
                        <th className="py-2 px-2 font-semibold text-center">Kg 2</th>
                        <th className="py-2 px-2 font-semibold text-center">Kg 3</th>
                        <th className="py-2 px-2 font-semibold text-center">Kg 4</th>
                        <th className="py-2 px-3 font-semibold text-right">Fecha</th>
                      </tr>
                    </thead>
                    <tbody>
                      {matchingLogs.map((log) => (
                        <tr key={log.id} className="border-b border-neutral-100 last:border-b-0">
                          <td className="py-2 px-3 font-medium text-[#111315] whitespace-nowrap">
                            {log.weekLabel}
                          </td>
                          <td className="py-2 px-2 text-center font-mono tabular-nums text-neutral-700">
                            {log.kg1 || '—'}
                          </td>
                          <td className="py-2 px-2 text-center font-mono tabular-nums text-neutral-700">
                            {log.kg2 || '—'}
                          </td>
                          <td className="py-2 px-2 text-center font-mono tabular-nums text-neutral-700">
                            {log.kg3 || '—'}
                          </td>
                          <td className="py-2 px-2 text-center font-mono tabular-nums text-neutral-700">
                            {log.kg4 || '—'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums text-neutral-500 whitespace-nowrap">
                            {formatDateEs(log.recordedAt || log.updatedAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <div className="bg-[#F8F9FA] border border-neutral-200 p-6 text-center">
                <p className="text-sm font-medium text-neutral-700">
                  Sin pesos registrados todavía
                </p>
                <p className="mt-1 text-xs text-neutral-500">
                  Cargá tus kilos en la tabla del día para ver acá tu evolución semana a semana.
                </p>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
