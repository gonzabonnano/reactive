import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Flame,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { AttendanceRecord, RoutineDay } from '../types';
import {
  buildMonthCalendarGrid,
  calculateWeeklyStreak,
  countRoutinesInYear,
  formatLongDateEs,
  MONTH_NAMES_ES,
  parseLocalDate,
  toLocalIsoDate,
  WEEKDAY_LETTERS_MON_SUN,
} from '../lib/attendanceUtils';

interface StreakCalendarModalProps {
  attendanceLogs: AttendanceRecord[];
  routines: RoutineDay[];
  initialSelectedDate?: string;
  savingDate: string | null;
  onMarkDate: (
    date: string,
    options?: { dayCode?: string; dayTitle?: string; source?: 'manual' | 'routine' },
  ) => Promise<void>;
  onUnmarkDate: (date: string) => Promise<void>;
  onClose: () => void;
}

export const StreakCalendarModal: React.FC<StreakCalendarModalProps> = ({
  attendanceLogs,
  routines,
  initialSelectedDate,
  savingDate,
  onMarkDate,
  onUnmarkDate,
  onClose,
}) => {
  const todayIso = useMemo(() => toLocalIsoDate(new Date()), []);
  const initialDate = initialSelectedDate || todayIso;
  const parsedInitial = useMemo(() => parseLocalDate(initialDate), [initialDate]);

  const [viewYear, setViewYear] = useState(parsedInitial.getFullYear());
  const [viewMonth, setViewMonth] = useState(parsedInitial.getMonth());
  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [selectedDayCode, setSelectedDayCode] = useState<string>(
    routines[0]?.dayCode || '',
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const weeklyStreak = useMemo(
    () => calculateWeeklyStreak(attendanceLogs),
    [attendanceLogs],
  );
  const routinesInYear = useMemo(
    () => countRoutinesInYear(attendanceLogs, viewYear),
    [attendanceLogs, viewYear],
  );
  const totalRoutines = attendanceLogs.length;

  const calendarCells = useMemo(
    () => buildMonthCalendarGrid(viewYear, viewMonth, attendanceLogs),
    [viewYear, viewMonth, attendanceLogs],
  );

  const selectedRecord = useMemo(
    () => attendanceLogs.find((r) => r.date === selectedDate),
    [attendanceLogs, selectedDate],
  );

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSelectCell = (isoDate: string, cellMonthInCurrent: boolean) => {
    setSelectedDate(isoDate);
    if (!cellMonthInCurrent) {
      const d = parseLocalDate(isoDate);
      setViewYear(d.getFullYear());
      setViewMonth(d.getMonth());
    }
  };

  const handleRegisterSelected = async () => {
    const matchedRoutine = routines.find((r) => r.dayCode === selectedDayCode);
    await onMarkDate(selectedDate, {
      dayCode: matchedRoutine?.dayCode || undefined,
      dayTitle: matchedRoutine?.title || undefined,
      source: 'manual',
    });
  };

  const isBusy = savingDate === selectedDate;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Calendario de asistencia y racha"
      className="no-print fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full h-full sm:h-auto sm:max-h-[92vh] sm:max-w-lg bg-[#0A0A0C] text-white sm:border sm:border-white/15 sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top REACTIVE architectural stripe & subtle Cobalt aura */}
        <div
          aria-hidden="true"
          className="h-1 w-full bg-gradient-to-r from-[#005cf8] via-[#4E744B] to-[#C2184C] shrink-0"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-80 h-40 rounded-full bg-[#005cf8]/20 blur-3xl"
        />

        {/* Header */}
        <header className="relative z-10 flex items-center justify-between px-4 py-3 border-b border-white/10 shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Volver"
            className="min-w-[44px] min-h-[44px] -ml-2 inline-flex items-center justify-center text-neutral-300 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2">
            <img
              src="/assets/brand/reactive_isotipo_white.png"
              alt=""
              className="h-4 w-auto object-contain"
            />
            <h2 className="font-sheet italic font-extrabold uppercase tracking-wider text-xl text-white">
              Calendario
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar calendario"
            className="min-w-[44px] min-h-[44px] -mr-2 inline-flex items-center justify-center text-neutral-400 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Scrollable body */}
        <div className="relative z-10 flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-5">
          {/* Two REACTIVE Stat Cards */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-[#12151B] border border-white/10 rounded-xl p-3.5 sm:p-4 text-center">
              <div className="inline-flex items-center justify-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-[#005cf8]/15 border border-[#005cf8]/40 flex items-center justify-center">
                  <Flame className="w-4 h-4 text-[#6EA8FF]" />
                </span>
                <span className="font-sheet italic font-extrabold text-3xl leading-none text-white tabular-nums">
                  {weeklyStreak}
                </span>
              </div>
              <p className="mt-2 text-xs font-medium text-neutral-300">
                Semanas seguidas
              </p>
              <p className="mt-0.5 text-[11px] text-neutral-500">
                Mín. 1 día por semana
              </p>
            </div>

            <div className="bg-[#12151B] border border-white/10 rounded-xl p-3.5 sm:p-4 text-center">
              <div className="inline-flex items-center justify-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center">
                  <Dumbbell className="w-4 h-4 text-emerald-400" />
                </span>
                <span className="font-sheet italic font-extrabold text-3xl leading-none text-white tabular-nums">
                  {routinesInYear}
                </span>
              </div>
              <p className="mt-2 text-xs font-medium text-neutral-300">
                Rutinas en {viewYear}
              </p>
              <p className="mt-0.5 text-[11px] text-neutral-500 font-mono tabular-nums">
                {totalRoutines} {totalRoutines === 1 ? 'total' : 'totales'}
              </p>
            </div>
          </div>

          {/* Month Navigator */}
          <div className="flex items-center justify-between px-1">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Mes anterior"
              className="min-w-[44px] min-h-[44px] rounded-lg border border-white/10 bg-[#12151B] hover:border-white/25 inline-flex items-center justify-center text-neutral-300 hover:text-white transition-colors"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <h3 className="font-sheet italic font-extrabold uppercase tracking-wider text-xl text-white">
              {MONTH_NAMES_ES[viewMonth]}, {viewYear}
            </h3>

            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Mes siguiente"
              className="min-w-[44px] min-h-[44px] rounded-lg border border-white/10 bg-[#12151B] hover:border-white/25 inline-flex items-center justify-center text-neutral-300 hover:text-white transition-colors"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          {/* Monthly Calendar Grid (L M M J V S D) */}
          <div className="bg-[#12151B] border border-white/10 rounded-xl p-3 sm:p-4">
            <div className="grid grid-cols-7 gap-1 pb-2 border-b border-white/10">
              {WEEKDAY_LETTERS_MON_SUN.map((letter, idx) => (
                <div
                  key={`${letter}_${idx}`}
                  className={`text-center text-[11px] font-semibold uppercase tracking-wider py-1 ${
                    idx >= 5 ? 'text-neutral-600' : 'text-neutral-400'
                  }`}
                >
                  {letter}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 pt-2">
              {calendarCells.map((cell) => {
                const isSelected = cell.isoDate === selectedDate;
                const isDone = Boolean(cell.record);
                const formattedDay = String(cell.dayNumber).padStart(2, '0');
                const isClosedWeekend = cell.isWeekend && !cell.isToday && !isDone;

                return (
                  <button
                    key={cell.isoDate}
                    type="button"
                    onClick={() => handleSelectCell(cell.isoDate, cell.inCurrentMonth)}
                    aria-label={`${cell.isoDate}${isDone ? ', completado' : cell.isWeekend ? ', cerrado' : ''}`}
                    className={`min-h-[52px] rounded-lg flex flex-col items-center justify-center gap-1 py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005cf8] ${
                      cell.isToday
                        ? isSelected
                          ? 'bg-[#005cf8] text-white ring-2 ring-white/90 shadow-md'
                          : 'bg-[#005cf8]/85 text-white hover:bg-[#005cf8]'
                        : isSelected
                        ? 'bg-white/15 text-white ring-2 ring-white/75'
                        : isClosedWeekend
                        ? 'bg-black/55 text-neutral-600 hover:bg-black/70'
                        : cell.inCurrentMonth
                        ? 'text-neutral-200 hover:bg-white/8'
                        : 'text-neutral-600 hover:bg-white/5'
                    }`}
                  >
                    <span
                      className={`text-xs font-mono tabular-nums leading-none ${
                        cell.isToday ? 'font-bold font-sans text-[11px] uppercase tracking-wide' : 'font-medium'
                      }`}
                    >
                      {cell.isToday ? 'Hoy' : formattedDay}
                    </span>

                    <span className="h-4 flex items-center justify-center">
                      {isDone ? (
                        <Check
                          className={`w-4 h-4 ${
                            cell.isToday ? 'text-white' : 'text-[#22C55E]'
                          }`}
                          strokeWidth={3}
                        />
                      ) : (
                        <span className="w-1 h-1 rounded-full bg-transparent" />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            <p className="mt-3 pt-2.5 border-t border-white/10 text-[11px] text-neutral-500 text-center">
              Sábados y domingos cerrado
            </p>
          </div>
        </div>

        {/* Selected Date Action Footer */}
        <footer className="relative z-10 border-t border-white/10 bg-[#12151B] px-4 sm:px-5 py-4 space-y-3 shrink-0 pb-safe">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-white">
                {formatLongDateEs(selectedDate, todayIso)}
              </p>
              <p className="text-xs text-neutral-400 mt-0.5">
                {selectedRecord
                  ? selectedRecord.dayTitle
                    ? `Rutina completada · ${selectedRecord.dayTitle}`
                    : 'Entrenamiento registrado en esta fecha'
                  : 'Ningún entrenamiento registrado en esta fecha'}
              </p>
            </div>

            {selectedRecord ? (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void onUnmarkDate(selectedDate)}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-white/20 text-xs font-semibold text-neutral-200 hover:border-red-400 hover:text-red-300 hover:bg-red-500/10 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {isBusy ? 'Quitando...' : 'Quitar marca'}
              </button>
            ) : (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleRegisterSelected()}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#005cf8] hover:bg-[#004ad1] text-white text-xs font-semibold disabled:opacity-50 transition-colors whitespace-nowrap shadow-sm"
              >
                <Plus className="w-4 h-4" />
                {isBusy ? 'Guardando...' : 'Registrar rutina'}
              </button>
            )}
          </div>

          {/* Optional day selector when marking an unrecorded date */}
          {!selectedRecord && routines.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pt-1">
              {routines.map((day) => {
                const active = selectedDayCode === day.dayCode;
                return (
                  <button
                    key={day.id}
                    type="button"
                    onClick={() => setSelectedDayCode(day.dayCode)}
                    className={`px-3 py-1.5 rounded-md text-[11px] font-sheet italic uppercase tracking-wider whitespace-nowrap shrink-0 transition-colors border ${
                      active
                        ? 'bg-white text-[#0A0A0C] border-white font-extrabold'
                        : 'bg-white/5 text-neutral-300 border-white/10 hover:border-white/30'
                    }`}
                  >
                    {day.title}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setSelectedDayCode('')}
                className={`px-3 py-1.5 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors border ${
                  selectedDayCode === ''
                    ? 'bg-white text-[#0A0A0C] border-white font-bold'
                    : 'bg-white/5 text-neutral-400 border-white/10 hover:border-white/30'
                }`}
              >
                Libre
              </button>
            </div>
          )}
        </footer>
      </div>
    </div>
  );
};
