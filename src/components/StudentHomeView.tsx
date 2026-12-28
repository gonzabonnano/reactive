import React, { useMemo, useState } from 'react';
import { CalendarDays, Check, ChevronRight, Flame } from 'lucide-react';
import { AttendanceRecord, RoutineDay } from '../types';
import {
  buildCurrentWeekStrip,
  calculateWeeklyStreak,
  countRoutinesInYear,
  toLocalIsoDate,
} from '../lib/attendanceUtils';
import { StreakCalendarModal } from './StreakCalendarModal';

interface StudentHomeViewProps {
  attendanceLogs: AttendanceRecord[];
  routines: RoutineDay[];
  activeDayCode?: string;
  savingDate: string | null;
  onMarkDate: (
    date: string,
    options?: { dayCode?: string; dayTitle?: string; source?: 'manual' | 'routine' },
  ) => Promise<void>;
  onUnmarkDate: (date: string) => Promise<void>;
}

export const StudentHomeView: React.FC<StudentHomeViewProps> = ({
  attendanceLogs,
  routines,
  activeDayCode,
  savingDate,
  onMarkDate,
  onUnmarkDate,
}) => {
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calendarInitialDate, setCalendarInitialDate] = useState<string | undefined>(undefined);

  const todayIso = useMemo(() => toLocalIsoDate(new Date()), []);
  const currentYear = useMemo(() => new Date().getFullYear(), []);
  const weeklyStreak = useMemo(
    () => calculateWeeklyStreak(attendanceLogs),
    [attendanceLogs],
  );
  const routinesThisYear = useMemo(
    () => countRoutinesInYear(attendanceLogs, currentYear),
    [attendanceLogs, currentYear],
  );
  const weekStrip = useMemo(
    () => buildCurrentWeekStrip(attendanceLogs),
    [attendanceLogs],
  );

  const todayRecord = useMemo(
    () => attendanceLogs.find((r) => r.date === todayIso),
    [attendanceLogs, todayIso],
  );

  const activeRoutine = useMemo(
    () => routines.find((d) => d.dayCode === activeDayCode) || routines[0],
    [routines, activeDayCode],
  );

  const openCalendar = (focusDate?: string) => {
    setCalendarInitialDate(focusDate || todayIso);
    setCalendarOpen(true);
  };

  const handleToggleToday = async () => {
    if (todayRecord) {
      await onUnmarkDate(todayIso);
    } else {
      await onMarkDate(todayIso, {
        dayCode: activeRoutine?.dayCode,
        dayTitle: activeRoutine?.title,
        source: 'manual',
      });
    }
  };

  const isSavingToday = savingDate === todayIso;

  return (
    <>
      <section
        aria-label="Racha semanal y calendario"
        className="no-print w-full relative overflow-hidden bg-[#0A0A0C] text-white border-b border-white/15 pt-safe shadow-lg"
      >
        {/* Subtle Cobalt Blue top ambient glow matching REACTIVE aesthetic */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-16 w-72 h-56 rounded-full bg-[#005cf8]/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-0 w-64 h-48 rounded-full bg-[#005cf8]/15 blur-3xl"
        />

        <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 pt-3.5 pb-4 sm:py-5 space-y-4">
          {/* Top Brand + Quick Calendar & Today Check-in Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <img
              src="/assets/brand/reactive_logo_white.png"
              alt="REACTIVE Club de Entrenamiento"
              className="h-5 sm:h-6 w-auto object-contain"
            />

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                disabled={isSavingToday}
                onClick={() => void handleToggleToday()}
                className={`min-h-[38px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  todayRecord
                    ? 'bg-emerald-500/15 border border-emerald-500/45 text-emerald-300 hover:bg-emerald-500/25'
                    : 'bg-[#005cf8] hover:bg-[#004ad1] text-white shadow-sm'
                }`}
              >
                <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                {isSavingToday
                  ? 'Guardando...'
                  : todayRecord
                  ? 'Hoy cumplido'
                  : 'Marcar hoy'}
              </button>

              <button
                type="button"
                onClick={() => openCalendar(todayIso)}
                className="min-h-[38px] inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-neutral-200 hover:text-white transition-colors whitespace-nowrap"
              >
                <CalendarDays className="w-3.5 h-3.5 text-[#6EA8FF]" />
                <span>Calendario</span>
                <ChevronRight className="w-3.5 h-3.5 text-neutral-400" />
              </button>
            </div>
          </div>

          {/* Streak Counter + Unboxed 7-Day Row flowing right alongside it */}
          <div className="flex items-center justify-between gap-3 sm:gap-8">
            <button
              type="button"
              onClick={() => openCalendar(todayIso)}
              className="group text-left flex items-center gap-2 sm:gap-3 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005cf8] rounded-xl p-1 -m-1"
            >
              <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-[#005cf8]/15 border border-[#005cf8]/40 flex items-center justify-center shrink-0 group-hover:border-[#005cf8] transition-colors">
                <Flame className="w-4 h-4 sm:w-5 sm:h-5 text-[#6EA8FF]" />
              </div>
              <div>
                <div className="flex items-baseline gap-1 sm:gap-1.5">
                  <span className="font-sheet italic font-extrabold text-2xl sm:text-4xl leading-none text-white tabular-nums">
                    {weeklyStreak}
                  </span>
                  <span className="font-sheet italic font-bold uppercase tracking-wider text-xs sm:text-base text-neutral-200">
                    {weeklyStreak === 1 ? 'Semana' : 'Semanas'}
                  </span>
                </div>
                <p className="mt-0.5 text-[10px] sm:text-xs text-neutral-400 font-mono tabular-nums whitespace-nowrap">
                  {routinesThisYear} {routinesThisYear === 1 ? 'rutina' : 'rutinas'}
                </p>
              </div>
            </button>

            {/* Unboxed 7-day numbers flowing right from the streak; Sat/Sun darker */}
            <div
              role="group"
              aria-label="Semana actual"
              className="flex items-start justify-end gap-2 sm:gap-4 shrink-0"
            >
              {weekStrip.map((day) => {
                const isClosedWeekend = day.isWeekend && !day.isToday && !day.isCompleted;
                return (
                  <button
                    key={day.isoDate}
                    type="button"
                    onClick={() => openCalendar(day.isoDate)}
                    title={
                      day.isWeekend
                        ? `${day.isoDate} (Cerrado sábados y domingos)`
                        : `${day.isoDate} · Tocá para ver en el calendario`
                    }
                    className="min-w-[26px] sm:min-w-[34px] min-h-[44px] flex flex-col items-center justify-start gap-1 py-1 px-0.5 rounded-md hover:bg-white/5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005cf8]"
                  >
                    <span
                      className={`text-[10px] sm:text-xs leading-none ${
                        day.isToday
                          ? 'font-bold text-[#6EA8FF]'
                          : isClosedWeekend
                          ? 'font-medium text-neutral-600'
                          : 'font-medium text-neutral-300'
                      }`}
                    >
                      {day.label}
                    </span>
                    <span
                      className={`font-mono tabular-nums text-xs sm:text-sm font-bold leading-none ${
                        day.isToday
                          ? 'text-white'
                          : day.isCompleted
                          ? 'text-white'
                          : isClosedWeekend
                          ? 'text-neutral-600'
                          : 'text-neutral-200'
                      }`}
                    >
                      {day.dayNumber}
                    </span>
                    <span className="h-3 flex items-center justify-center">
                      {day.isCompleted ? (
                        <Check className="w-3 h-3 text-[#22C55E]" strokeWidth={3} />
                      ) : day.isToday ? (
                        <span className="w-3.5 h-0.5 rounded-full bg-[#005cf8]" />
                      ) : null}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {calendarOpen && (
        <StreakCalendarModal
          attendanceLogs={attendanceLogs}
          routines={routines}
          initialSelectedDate={calendarInitialDate}
          savingDate={savingDate}
          onMarkDate={onMarkDate}
          onUnmarkDate={onUnmarkDate}
          onClose={() => setCalendarOpen(false)}
        />
      )}
    </>
  );
};
