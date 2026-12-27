import React from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { ClientProfile, RoutineDay, WeightLog } from '../types';
import { makeWeightLogId } from '../data/seedData';
import { formatDateEs, getPaymentStatusLabel } from '../lib/utils';

interface MembershipCardProps {
  client: ClientProfile;
  avatarUrl: string | null;
  onEditAvatar: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'RT';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const MembershipCard: React.FC<MembershipCardProps> = ({
  client,
  avatarUrl,
  onEditAvatar,
}) => {
  const statusStyles = {
    al_dia: {
      icon: CheckCircle2,
      text: 'text-emerald-400',
      border: 'border-emerald-500/40',
      bg: 'bg-emerald-500/10',
    },
    por_vencer: {
      icon: Clock,
      text: 'text-amber-300',
      border: 'border-amber-400/40',
      bg: 'bg-amber-400/10',
    },
    vencido: {
      icon: AlertCircle,
      text: 'text-red-400',
      border: 'border-red-500/40',
      bg: 'bg-red-500/10',
    },
  }[client.paymentStatus];

  const StatusIcon = statusStyles.icon;

  return (
    <section
      aria-label="Tarjeta de membresía del alumno"
      className="no-print relative overflow-hidden bg-[#0A0A0C] text-white border border-white/10 shadow-lg"
    >
      {/* Subtle architectural diagonal highlight + brand stripe */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-16 w-72 h-72 rounded-full bg-[#005cf8]/18 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="h-1 w-full bg-gradient-to-r from-[#005cf8] via-[#4E744B] to-[#C2184C]"
      />

      <div className="relative z-10 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        {/* Left: Circular Editable Avatar + Member Name & Plan */}
        <div className="flex items-center gap-4 sm:gap-5 min-w-0">
          <button
            type="button"
            onClick={onEditAvatar}
            aria-label="Subir o ajustar foto de perfil"
            title="Subir o ajustar foto de perfil"
            className="group relative w-16 h-16 sm:w-20 sm:h-20 rounded-full shrink-0 overflow-hidden bg-[#1A1D22] border-2 border-white/25 hover:border-[#005cf8] transition-colors flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005cf8]"
          >
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={client.fullName}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="font-sheet italic text-2xl sm:text-3xl font-extrabold text-white tracking-wider">
                {getInitials(client.fullName)}
              </span>
            )}
            <span className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity flex flex-col items-center justify-center text-[10px] font-medium text-white">
              <Camera className="w-4 h-4 mb-0.5" />
              Foto
            </span>
          </button>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <img
                src="/assets/brand/reactive_logo_white.png"
                alt="REACTIVE"
                className="h-3.5 w-auto object-contain opacity-90"
              />
              <span className="text-[11px] font-mono tracking-widest uppercase text-neutral-400">
                Credencial Socio
              </span>
            </div>

            <h1 className="mt-1.5 text-xl sm:text-2xl font-bold tracking-tight text-white truncate">
              {client.fullName}
            </h1>
            <p className="mt-0.5 text-xs sm:text-sm text-neutral-300 truncate">
              {client.planName}
            </p>
            <button
              type="button"
              onClick={onEditAvatar}
              className="mt-1.5 text-[11px] font-medium text-[#6EA8FF] hover:text-white transition-colors"
            >
              {avatarUrl ? 'Ajustar o cambiar foto' : 'Subir foto de perfil'}
            </button>
          </div>
        </div>

        {/* Right: Structured Membership Card Details (Vencimiento on left, Estado on other side) */}
        <div className="flex items-center justify-between sm:justify-end gap-8 sm:gap-10 pt-4 lg:pt-0 border-t lg:border-t-0 border-white/10 shrink-0">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-neutral-400">
              Vencimiento
            </p>
            <p className="mt-0.5 font-mono tabular-nums text-sm sm:text-base font-semibold text-white">
              {formatDateEs(client.nextDueDate)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] uppercase tracking-wider text-neutral-400">
              Estado
            </p>
            <p
              className={`mt-0.5 inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold border ${statusStyles.border} ${statusStyles.bg} ${statusStyles.text} whitespace-nowrap`}
            >
              <StatusIcon className="w-3.5 h-3.5 shrink-0" />
              {getPaymentStatusLabel(client.paymentStatus)}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};

interface PlanProgressBarProps {
  routines: RoutineDay[];
  weightLogs: WeightLog[];
  activeDayCode?: string;
}

export const PlanProgressBar: React.FC<PlanProgressBarProps> = ({
  routines,
  weightLogs,
  activeDayCode,
}) => {
  if (!routines || routines.length === 0) return null;

  const selectedDay =
    activeDayCode && activeDayCode !== 'CARATULA'
      ? routines.find((d) => d.dayCode === activeDayCode)
      : undefined;

  const scopedDays = selectedDay ? [selectedDay] : routines;

  const completedKeys = new Set<string>();
  for (const log of weightLogs) {
    if (log.completed) {
      completedKeys.add(log.id);
      completedKeys.add(makeWeightLogId(log.dayCode, log.exerciseKey, log.weekLabel));
    }
  }

  let totalRows = 0;
  let completedRows = 0;
  const weekTotals = new Map<string, { total: number; done: number }>();

  for (const day of scopedDays) {
    for (const block of day.blocks) {
      for (const ex of block.exercises) {
        for (const w of ex.weeks) {
          totalRows += 1;
          const id = makeWeightLogId(day.dayCode, ex.id, w.weekLabel);
          const isDone = completedKeys.has(id);
          if (isDone) completedRows += 1;

          const curr = weekTotals.get(w.weekLabel) || { total: 0, done: 0 };
          curr.total += 1;
          if (isDone) curr.done += 1;
          weekTotals.set(w.weekLabel, curr);
        }
      }
    }
  }

  if (totalRows === 0) return null;

  const pct = Math.min(100, Math.round((completedRows / totalRows) * 100));
  const weekEntries = Array.from(weekTotals.entries())
    .map(([label, stats]) => {
      const match = label.trim().match(/^(?:SEMANA|S)\s*([1-9]\d*)$/i);
      if (!match) return null;
      return {
        num: Number(match[1]),
        short: `S${match[1]}`,
        stats,
      };
    })
    .filter((item): item is { num: number; short: string; stats: { total: number; done: number } } => Boolean(item))
    .sort((a, b) => a.num - b.num);

  const cleanDayLabel = selectedDay
    ? (selectedDay.title || `DIA ${selectedDay.dayCode}`)
        .replace(/["'“”]/g, '')
        .replace(/DÍA/gi, 'DIA')
        .replace(/\s+/g, ' ')
        .trim()
    : '';

  return (
    <section
      aria-label="Progreso de la planificación"
      className="no-print bg-[#111315] text-white border border-neutral-800 px-3.5 py-3 sm:px-5 sm:py-3.5 shadow-sm space-y-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-sheet italic font-extrabold uppercase tracking-wider text-xs sm:text-sm text-white">
          {selectedDay ? `PROGRESO - ${cleanDayLabel}` : 'Progreso de la rutina'}
        </span>

        <div className="flex items-center gap-2 shrink-0">
          {weekEntries.length > 0 && (
            <div className="flex items-center gap-1 sm:gap-1.5">
              {weekEntries.map(({ short, stats }) => {
                const allDone = stats.total > 0 && stats.done === stats.total;
                const partial = stats.done > 0 && !allDone;
                return (
                  <span
                    key={short}
                    className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-mono font-bold border ${
                      allDone
                        ? 'bg-[#16A34A] border-[#16A34A] text-white'
                        : partial
                        ? 'bg-[#16A34A]/20 border-[#16A34A]/50 text-emerald-300'
                        : 'bg-white/5 border-white/10 text-neutral-400'
                    }`}
                  >
                    {short}
                    {allDone && <CheckCircle2 className="w-2.5 h-2.5" />}
                  </span>
                );
              })}
            </div>
          )}

          <span className="font-mono tabular-nums text-xs font-bold text-emerald-400">
            {pct}%
          </span>
        </div>
      </div>

      <div className="h-2 w-full bg-neutral-800 rounded-full overflow-hidden">
        <div
          className="h-full bg-[#005cf8] rounded-full transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
    </section>
  );
};

