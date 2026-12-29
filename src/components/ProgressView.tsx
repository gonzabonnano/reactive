import React, { useEffect, useMemo, useState } from 'react';
import { Layers, TrendingUp } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  buildUnifiedMetricHistory,
  classifyExerciseProgressGroup,
  PROGRESS_METRIC_GROUPS,
  ProgressMetricGroupId,
} from '../lib/progressMetrics';
import { formatDateEs } from '../lib/utils';
import { ExerciseItem, RoutineDay, WeightLog } from '../types';
import { ExerciseMediaPanel } from './ExerciseMediaPanel';

interface ProgressViewProps {
  routines: RoutineDay[];
  weightLogs: WeightLog[];
}

interface MatchedRoutineExercise {
  exercise: ExerciseItem;
  dayCode: string;
  blockLabel: string;
}

export const ProgressView: React.FC<ProgressViewProps> = ({ routines, weightLogs }) => {
  const routineMatchesByGroup = useMemo(() => {
    const map = new Map<ProgressMetricGroupId, MatchedRoutineExercise[]>();
    for (const group of PROGRESS_METRIC_GROUPS) {
      map.set(group.id, []);
    }
    for (const day of routines) {
      for (const block of day.blocks) {
        for (const exercise of block.exercises) {
          const groupId = classifyExerciseProgressGroup(exercise.name);
          if (!groupId) continue;
          map.get(groupId)?.push({
            exercise,
            dayCode: day.dayCode,
            blockLabel: block.label,
          });
        }
      }
    }
    return map;
  }, [routines]);

  const trackedLogs = useMemo(() => {
    return weightLogs.filter((l) => {
      const hasKg = Boolean(l.kg1 || l.kg2 || l.kg3 || l.kg4);
      if (!hasKg) return false;
      return classifyExerciseProgressGroup(l.exerciseName) !== null;
    });
  }, [weightLogs]);

  const groupSummaries = useMemo(() => {
    return PROGRESS_METRIC_GROUPS.map((group) => {
      const history = buildUnifiedMetricHistory(weightLogs, routines, group.id);
      const routineMatches = routineMatchesByGroup.get(group.id) || [];
      return {
        group,
        history,
        routineMatches,
      };
    });
  }, [weightLogs, routines, routineMatchesByGroup]);

  const defaultGroupId = useMemo<ProgressMetricGroupId>(() => {
    const withLogs = groupSummaries.find((g) => g.history.points.length > 0);
    if (withLogs) return withLogs.group.id;
    const inRoutine = groupSummaries.find((g) => g.routineMatches.length > 0);
    if (inRoutine) return inRoutine.group.id;
    return PROGRESS_METRIC_GROUPS[0].id;
  }, [groupSummaries]);

  const [selectedGroupId, setSelectedGroupId] = useState<ProgressMetricGroupId>(defaultGroupId);
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);

  useEffect(() => {
    setSelectedGroupId(defaultGroupId);
  }, [defaultGroupId]);

  useEffect(() => {
    setSelectedVariantIdx(0);
  }, [selectedGroupId]);

  const selectedSummary =
    groupSummaries.find((g) => g.group.id === selectedGroupId) || groupSummaries[0];

  const { group: selectedGroup, history: stats, routineMatches } = selectedSummary;
  const activeRoutineMatch = routineMatches[selectedVariantIdx] || routineMatches[0] || null;

  const variantsDisplay = useMemo(() => {
    const names = new Set<string>();
    for (const v of stats.variantsUsed) names.add(v);
    for (const m of routineMatches) names.add(m.exercise.name);
    return Array.from(names);
  }, [stats.variantsUsed, routineMatches]);

  const sortedMatrixRows = useMemo(() => {
    return [...groupSummaries].sort((a, b) => {
      if (b.history.personalRecord !== a.history.personalRecord) {
        return b.history.personalRecord - a.history.personalRecord;
      }
      if (b.routineMatches.length !== a.routineMatches.length) {
        return b.routineMatches.length - a.routineMatches.length;
      }
      return 0;
    });
  }, [groupSummaries]);

  return (
    <div className="space-y-6">
      {/* Metric Selector + Global Summary */}
      <section className="bg-white border border-neutral-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-sheet italic text-2xl font-extrabold uppercase tracking-wide text-[#111315]">
            Historial de progreso y cargas
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            {trackedLogs.length} registros semanales en los 9 movimientos principales evaluados
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <label htmlFor="exercise-select" className="text-xs font-medium text-neutral-600">
            Movimiento:
          </label>
          <select
            id="exercise-select"
            value={selectedGroup.id}
            onChange={(e) => setSelectedGroupId(e.target.value as ProgressMetricGroupId)}
            className="h-10 px-3 bg-[#F8F9FA] border border-neutral-300 text-sm text-[#111315] font-medium focus:outline-none focus:border-[#111315] max-w-md"
          >
            {groupSummaries.map(({ group, history, routineMatches: matches }) => {
              const statusTag =
                history.personalRecord > 0
                  ? `PR ${history.personalRecord} kg`
                  : matches.length > 0
                  ? 'En rutina'
                  : 'Sin registros';
              return (
                <option key={group.id} value={group.id}>
                  {group.label} · {statusTag}
                </option>
              );
            })}
          </select>
        </div>
      </section>

      {/* Main Split: Selected Metric Unified Chart + Technique Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-8 bg-white border border-neutral-200 p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-neutral-200">
              <div>
                <p className="text-xs font-medium text-neutral-500">
                  {routineMatches.length > 0
                    ? routineMatches
                        .map((m) => `Día ${m.dayCode} · Bloque ${m.blockLabel}`)
                        .join(' / ')
                    : 'Patrón principal evaluado'}
                </p>
                <h3 className="mt-1 text-lg font-bold text-[#111315]">
                  {selectedGroup.label}
                </h3>
                <p className="text-xs text-neutral-500 mt-0.5">{selectedGroup.subtitle}</p>
                {variantsDisplay.length > 0 && (
                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-[#005cf8]">
                    <Layers className="w-3.5 h-3.5 shrink-0" />
                    <span>Unificado: {variantsDisplay.join(' · ')}</span>
                  </p>
                )}
              </div>
              {stats.points.length >= 2 && (
                <span className="inline-flex items-center gap-1 text-xs font-mono tabular-nums font-semibold text-[#15803D]">
                  <TrendingUp className="w-3.5 h-3.5" />
                  {stats.deltaKg >= 0 ? `+${stats.deltaKg}` : stats.deltaKg} kg evolución
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-4 py-4">
              <div>
                <p className="text-xs text-neutral-500">Récord (PR)</p>
                <p className="mt-0.5 font-mono tabular-nums text-2xl font-semibold text-[#111315]">
                  {stats.personalRecord > 0 ? `${stats.personalRecord} kg` : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-neutral-500">1RM estimado</p>
                <p className="mt-0.5 font-mono tabular-nums text-2xl font-semibold text-[#111315]">
                  {stats.bestEstimated1RM > 0 ? `${stats.bestEstimated1RM} kg` : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-neutral-500">Última semana</p>
                <p className="mt-0.5 font-mono tabular-nums text-2xl font-semibold text-[#111315]">
                  {stats.latestMax > 0 ? `${stats.latestMax} kg` : '—'}
                </p>
              </div>
            </div>
          </div>

          {stats.points.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
              <div>
                <p className="text-xs font-semibold text-neutral-600 mb-2">
                  Carga máxima por semana (kg)
                </p>
                <div className="h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={stats.points} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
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
                      />
                      <Tooltip
                        contentStyle={{ border: '1px solid #E5E7EB', borderRadius: 0, fontSize: 12 }}
                        labelFormatter={(_label, payload) =>
                          payload?.[0]?.payload?.sourceLabel || String(_label)
                        }
                        formatter={(v: unknown) => [`${v} kg`, 'Máximo']}
                      />
                      <Line
                        type="monotone"
                        dataKey="maxKg"
                        stroke={selectedGroup.accentHex}
                        strokeWidth={2.5}
                        dot={{ r: 4, fill: selectedGroup.accentHex }}
                        activeDot={{ r: 6, fill: '#111315' }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-neutral-600 mb-2">
                  Volumen total estimado (kg)
                </p>
                <div className="h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.points} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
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
                      />
                      <Tooltip
                        contentStyle={{ border: '1px solid #E5E7EB', borderRadius: 0, fontSize: 12 }}
                        labelFormatter={(_label, payload) =>
                          payload?.[0]?.payload?.sourceLabel || String(_label)
                        }
                        formatter={(v: unknown) => [`${v} kg`, 'Volumen']}
                      />
                      <Bar dataKey="volumeKg" fill={selectedGroup.accentHex} radius={[2, 2, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-[#F8F9FA] border border-neutral-200 p-8 text-center text-sm text-neutral-500">
              Aún no hay pesos cargados para <strong className="text-[#111315]">{selectedGroup.label}</strong>.
              Completá la planilla en <strong className="text-[#111315]">Rutina</strong> cuando tengas
              alguna variante asignada para graficar tu evolución.
            </div>
          )}
        </section>

        {/* YouTube Video & Visual Technique Reference Card */}
        <section className="lg:col-span-4 bg-white border border-neutral-200 p-5 flex flex-col justify-between">
          {activeRoutineMatch ? (
            <>
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                    Técnica y video
                  </p>
                  {routineMatches.length > 1 && (
                    <select
                      aria-label="Variante en rutina"
                      value={selectedVariantIdx}
                      onChange={(e) => setSelectedVariantIdx(Number(e.target.value))}
                      className="text-[11px] border border-neutral-300 bg-white px-2 py-1 text-[#111315]"
                    >
                      {routineMatches.map((m, idx) => (
                        <option key={`${m.exercise.id}-${idx}`} value={idx}>
                          Día {m.dayCode} · {m.exercise.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <ExerciseMediaPanel
                  key={activeRoutineMatch.exercise.id}
                  exercise={activeRoutineMatch.exercise}
                  accentHex={selectedGroup.accentHex}
                />
                {activeRoutineMatch.exercise.coachCue && (
                  <p className="mt-3 text-xs italic text-neutral-600 bg-[#F8F9FA] border border-neutral-200 px-3 py-2">
                    “{activeRoutineMatch.exercise.coachCue}”
                  </p>
                )}
              </div>

              <div className="mt-4 pt-4 border-t border-neutral-200 text-xs text-neutral-600 space-y-1">
                <p>
                  <strong className="text-[#111315]">En tu rutina:</strong>{' '}
                  {activeRoutineMatch.exercise.name}
                </p>
                <p>
                  <strong className="text-[#111315]">Músculos:</strong>{' '}
                  {activeRoutineMatch.exercise.targetMuscles.join(', ')}
                </p>
                {activeRoutineMatch.exercise.tempo && (
                  <p>
                    <strong className="text-[#111315]">Tempo sugerido:</strong>{' '}
                    <span className="font-mono">{activeRoutineMatch.exercise.tempo}</span>
                  </p>
                )}
              </div>
            </>
          ) : (
            <div className="h-full flex flex-col justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-3">
                  Técnica y referencia
                </p>
                <div className="bg-[#F8F9FA] border border-neutral-200 p-5 text-xs text-neutral-600 space-y-2 leading-relaxed">
                  <p className="font-semibold text-[#111315]">{selectedGroup.label}</p>
                  <p>{selectedGroup.subtitle}.</p>
                  <p className="text-neutral-500">
                    Este patrón no está asignado en tu planificación activa actual. Cuando tu coach lo
                    incluya, verás aquí su video técnico y tus cargas se unificarán automáticamente en
                    este gráfico.
                  </p>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Personal Records Matrix (strictly the 9 tracked lifts) */}
      <section className="bg-white border border-neutral-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-200">
          <h3 className="font-sheet italic text-xl font-extrabold uppercase tracking-wide text-[#111315]">
            Resumen de récords personales (movimientos evaluados)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[620px]">
            <thead>
              <tr className="bg-[#111315] text-white font-sheet italic text-sm uppercase tracking-wider">
                <th className="py-2.5 px-4">Movimiento</th>
                <th className="py-2.5 px-4 text-center">Semanas</th>
                <th className="py-2.5 px-4 text-right">PR (kg)</th>
                <th className="py-2.5 px-4 text-right">1RM est.</th>
                <th className="py-2.5 px-4 text-right">Progreso</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 text-sm">
              {sortedMatrixRows.map(({ group, history, routineMatches: matches }) => {
                const variantNames = Array.from(
                  new Set([
                    ...history.variantsUsed,
                    ...matches.map((m) => m.exercise.name),
                  ]),
                );
                return (
                  <tr
                    key={group.id}
                    onClick={() => setSelectedGroupId(group.id)}
                    className={`cursor-pointer transition-colors ${
                      group.id === selectedGroup.id ? 'bg-[#EEF4FF]' : 'hover:bg-[#FAFAFA]'
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#111315] flex items-center gap-2">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: group.accentHex }}
                        />
                        <span>{group.label}</span>
                      </div>
                      {variantNames.length > 0 && (
                        <p className="text-[11px] text-neutral-500 pl-4 mt-0.5">
                          {variantNames.join(' · ')}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center font-mono tabular-nums text-neutral-600">
                      {history.points.length}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#111315]">
                      {history.personalRecord > 0 ? `${history.personalRecord} kg` : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-neutral-600">
                      {history.bestEstimated1RM > 0 ? `${history.bestEstimated1RM} kg` : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-medium text-neutral-700">
                      {history.points.length >= 2
                        ? `${history.deltaKg >= 0 ? '+' : ''}${history.deltaKg} kg`
                        : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Chronological latest logs (strictly filtered to tracked lifts) */}
      {trackedLogs.length > 0 && (
        <section className="bg-white border border-neutral-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-200">
            <h3 className="font-sheet italic text-xl font-extrabold uppercase tracking-wide text-[#111315]">
              Últimas cargas registradas en movimientos evaluados
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs min-w-[600px]">
              <thead>
                <tr className="bg-[#F8F9FA] border-b border-neutral-200 text-neutral-600">
                  <th className="py-2.5 px-4 font-semibold">Fecha</th>
                  <th className="py-2.5 px-4 font-semibold">Patrón / Variante</th>
                  <th className="py-2.5 px-3 font-semibold">Semana</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Cargas (Kg 1–4)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {[...trackedLogs]
                  .sort((a, b) =>
                    (b.recordedAt || b.updatedAt || '').localeCompare(
                      a.recordedAt || a.updatedAt || '',
                    ),
                  )
                  .slice(0, 12)
                  .map((log) => {
                    const groupId = classifyExerciseProgressGroup(log.exerciseName);
                    const groupMeta = PROGRESS_METRIC_GROUPS.find((g) => g.id === groupId);
                    return (
                      <tr key={log.id}>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-neutral-500 whitespace-nowrap">
                          {formatDateEs(log.recordedAt || log.updatedAt)}
                        </td>
                        <td className="py-2.5 px-4">
                          <span className="font-semibold text-[#111315]">{log.exerciseName}</span>
                          {groupMeta && (
                            <span className="ml-2 text-[10px] font-mono uppercase tracking-wider text-[#005cf8]">
                              · {groupMeta.shortLabel}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-neutral-600 whitespace-nowrap">
                          Día {log.dayCode} · {log.weekLabel}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-[#111315] whitespace-nowrap">
                          {[log.kg1, log.kg2, log.kg3, log.kg4].filter(Boolean).join(' · ')} kg
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
