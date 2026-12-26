import React, { useMemo, useState } from 'react';
import { TrendingUp } from 'lucide-react';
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
import { ExerciseItem, RoutineDay, WeightLog } from '../types';
import { buildExerciseHistory, formatDateEs } from '../lib/utils';
import { ExerciseMediaPanel } from './ExerciseMediaPanel';

interface ProgressViewProps {
  routines: RoutineDay[];
  weightLogs: WeightLog[];
}

interface IndexedExercise {
  exercise: ExerciseItem;
  dayCode: string;
  blockLabel: string;
  accentHex: string;
}

export const ProgressView: React.FC<ProgressViewProps> = ({ routines, weightLogs }) => {
  const allExercises = useMemo<IndexedExercise[]>(() => {
    const items: IndexedExercise[] = [];
    for (const day of routines) {
      for (const block of day.blocks) {
        for (const exercise of block.exercises) {
          items.push({
            exercise,
            dayCode: day.dayCode,
            blockLabel: block.label,
            accentHex: block.colorHex,
          });
        }
      }
    }
    return items;
  }, [routines]);

  const defaultId = useMemo(() => {
    const withLogs = allExercises.find((entry) =>
      weightLogs.some((l) => l.exerciseKey === entry.exercise.id),
    );
    return withLogs?.exercise.id || allExercises[0]?.exercise.id || '';
  }, [allExercises, weightLogs]);

  const [selectedId, setSelectedId] = useState(defaultId);
  const selected = allExercises.find((e) => e.exercise.id === selectedId) || allExercises[0];

  const stats = useMemo(() => {
    if (!selected) {
      return { points: [], personalRecord: 0, bestEstimated1RM: 0, latestMax: 0, deltaKg: 0 };
    }
    return buildExerciseHistory(
      weightLogs,
      selected.exercise.id,
      selected.exercise.weeks[0]?.reps || '10',
    );
  }, [selected, weightLogs]);

  const totalSessionsLogged = weightLogs.filter(
    (l) => l.kg1 || l.kg2 || l.kg3 || l.kg4,
  ).length;

  const prRows = useMemo(() => {
    return allExercises
      .map((entry) => {
        const h = buildExerciseHistory(
          weightLogs,
          entry.exercise.id,
          entry.exercise.weeks[0]?.reps || '10',
        );
        return {
          ...entry,
          personalRecord: h.personalRecord,
          estimated1RM: h.bestEstimated1RM,
          deltaKg: h.deltaKg,
          sessionsCount: h.points.length,
        };
      })
      .sort((a, b) => b.personalRecord - a.personalRecord);
  }, [allExercises, weightLogs]);

  if (!selected) {
    return (
      <div className="bg-white border border-neutral-200 p-10 text-center text-sm text-neutral-500">
        No hay ejercicios asignados en la rutina actual.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Exercise Selector + Global summary */}
      <section className="bg-white border border-neutral-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-sheet italic text-2xl font-extrabold uppercase tracking-wide text-[#111315]">
            Historial de progreso y cargas
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            {totalSessionsLogged} registros semanales guardados en este perfil
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <label htmlFor="exercise-select" className="text-xs font-medium text-neutral-600">
            Ejercicio:
          </label>
          <select
            id="exercise-select"
            value={selected.exercise.id}
            onChange={(e) => setSelectedId(e.target.value)}
            className="h-10 px-3 bg-[#F8F9FA] border border-neutral-300 text-sm text-[#111315] font-medium focus:outline-none focus:border-[#111315] max-w-md"
          >
            {allExercises.map((entry) => (
              <option key={entry.exercise.id} value={entry.exercise.id}>
                Día {entry.dayCode} · {entry.blockLabel} · {entry.exercise.name}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Main Split: Selected Exercise Chart + Technique Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-8 bg-white border border-neutral-200 p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-neutral-200">
              <div>
                <p className="text-xs font-medium text-neutral-500">
                  Día {selected.dayCode} · Bloque {selected.blockLabel} · {selected.exercise.categoryLabel}
                </p>
                <h3 className="mt-1 text-lg font-bold text-[#111315]">
                  {selected.exercise.name}
                </h3>
              </div>
              {stats.points.length > 0 && (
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
                <p className="text-xs font-semibold text-neutral-600 mb-2">Carga máxima por semana (kg)</p>
                <div className="h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={stats.points} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                      <XAxis dataKey="dateLabel" tick={{ fontSize: 11, fill: '#6B7280' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#6B7280' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{ border: '1px solid #E5E7EB', borderRadius: 0, fontSize: 12 }}
                        formatter={(v: unknown) => [`${v} kg`, 'Máximo']}
                      />
                      <Line
                        type="monotone"
                        dataKey="maxKg"
                        stroke={selected.accentHex}
                        strokeWidth={2.5}
                        dot={{ r: 4, fill: selected.accentHex }}
                        activeDot={{ r: 6, fill: '#111315' }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-neutral-600 mb-2">Volumen total estimado (kg)</p>
                <div className="h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.points} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                      <XAxis dataKey="dateLabel" tick={{ fontSize: 11, fill: '#6B7280' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#6B7280' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{ border: '1px solid #E5E7EB', borderRadius: 0, fontSize: 12 }}
                        formatter={(v: unknown) => [`${v} kg`, 'Volumen']}
                      />
                      <Bar dataKey="volumeKg" fill={selected.accentHex} radius={[2, 2, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-[#F8F9FA] border border-neutral-200 p-8 text-center text-sm text-neutral-500">
              Aún no hay pesos cargados para este ejercicio. Completá la planilla en la pestaña{' '}
              <strong className="text-[#111315]">Rutina</strong> para graficar tu evolución.
            </div>
          )}
        </section>

        {/* YouTube Video & Visual Technique Reference Card */}
        <section className="lg:col-span-4 bg-white border border-neutral-200 p-5 flex flex-col justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-3">
              Técnica y video
            </p>
            <ExerciseMediaPanel
              key={selected.exercise.id}
              exercise={selected.exercise}
              accentHex={selected.accentHex}
            />
            {selected.exercise.coachCue && (
              <p className="mt-3 text-xs italic text-neutral-600 bg-[#F8F9FA] border border-neutral-200 px-3 py-2">
                “{selected.exercise.coachCue}”
              </p>
            )}
          </div>

          <div className="mt-4 pt-4 border-t border-neutral-200 text-xs text-neutral-600 space-y-1">
            <p>
              <strong className="text-[#111315]">Músculos:</strong>{' '}
              {selected.exercise.targetMuscles.join(', ')}
            </p>
            {selected.exercise.tempo && (
              <p>
                <strong className="text-[#111315]">Tempo sugerido:</strong>{' '}
                <span className="font-mono">{selected.exercise.tempo}</span>
              </p>
            )}
          </div>
        </section>
      </div>

      {/* Personal Records Matrix */}
      <section className="bg-white border border-neutral-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-200">
          <h3 className="font-sheet italic text-xl font-extrabold uppercase tracking-wide text-[#111315]">
            Resumen de récords personales por ejercicio
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[620px]">
            <thead>
              <tr className="bg-[#111315] text-white font-sheet italic text-sm uppercase tracking-wider">
                <th className="py-2.5 px-4">Día</th>
                <th className="py-2.5 px-4">Ejercicio</th>
                <th className="py-2.5 px-4 text-center">Semanas</th>
                <th className="py-2.5 px-4 text-right">PR (kg)</th>
                <th className="py-2.5 px-4 text-right">1RM est.</th>
                <th className="py-2.5 px-4 text-right">Progreso</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 text-sm">
              {prRows.map((row) => (
                <tr
                  key={row.exercise.id}
                  onClick={() => setSelectedId(row.exercise.id)}
                  className={`cursor-pointer transition-colors ${
                    row.exercise.id === selected.exercise.id ? 'bg-[#F4F5F6]' : 'hover:bg-[#FAFAFA]'
                  }`}
                >
                  <td className="py-3 px-4 font-mono text-xs text-neutral-600 whitespace-nowrap">
                    Día {row.dayCode} · {row.blockLabel}
                  </td>
                  <td className="py-3 px-4 font-medium text-[#111315]">
                    {row.exercise.name}
                  </td>
                  <td className="py-3 px-4 text-center font-mono tabular-nums text-neutral-600">
                    {row.sessionsCount}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#111315]">
                    {row.personalRecord > 0 ? `${row.personalRecord} kg` : '—'}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-neutral-600">
                    {row.estimated1RM > 0 ? `${row.estimated1RM} kg` : '—'}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-medium text-neutral-700">
                    {row.sessionsCount >= 2
                      ? `${row.deltaKg >= 0 ? '+' : ''}${row.deltaKg} kg`
                      : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Chronological latest logs */}
      {weightLogs.length > 0 && (
        <section className="bg-white border border-neutral-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-200">
            <h3 className="font-sheet italic text-xl font-extrabold uppercase tracking-wide text-[#111315]">
              Últimas cargas registradas
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs min-w-[600px]">
              <thead>
                <tr className="bg-[#F8F9FA] border-b border-neutral-200 text-neutral-600">
                  <th className="py-2.5 px-4 font-semibold">Fecha</th>
                  <th className="py-2.5 px-4 font-semibold">Ejercicio</th>
                  <th className="py-2.5 px-3 font-semibold">Semana</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Cargas (Kg 1–4)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {[...weightLogs]
                  .filter((l) => l.kg1 || l.kg2 || l.kg3 || l.kg4)
                  .sort((a, b) => (b.recordedAt || b.updatedAt || '').localeCompare(a.recordedAt || a.updatedAt || ''))
                  .slice(0, 10)
                  .map((log) => (
                    <tr key={log.id}>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-neutral-500 whitespace-nowrap">
                        {formatDateEs(log.recordedAt || log.updatedAt)}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-[#111315]">
                        {log.exerciseName}
                      </td>
                      <td className="py-2.5 px-3 text-neutral-600 whitespace-nowrap">
                        Día {log.dayCode} · {log.weekLabel}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-[#111315] whitespace-nowrap">
                        {[log.kg1, log.kg2, log.kg3, log.kg4].filter(Boolean).join(' · ')} kg
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
