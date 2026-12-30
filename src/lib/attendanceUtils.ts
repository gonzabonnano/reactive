import { AttendanceRecord } from '../types';

export const MONTH_NAMES_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

export const WEEKDAY_LETTERS_MON_SUN = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

export const WEEKDAY_FULL_ES = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
];

export function toLocalIsoDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatLocalTimeHHMM(date: Date = new Date()): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function parseMemberQrPayload(raw: string): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed || trimmed.length > 120) return null;
  const qrMatch = trimmed.match(/^REACTIVE:([0-9.\s-]+)$/i);
  if (qrMatch) {
    const digits = qrMatch[1].replace(/\D/g, '').slice(0, 12);
    return digits.length >= 6 ? digits : null;
  }
  if (!/^[0-9.\s-]+$/.test(trimmed)) return null;
  const digits = trimmed.replace(/\D/g, '').slice(0, 12);
  return digits.length >= 6 ? digits : null;
}

export function parseLocalDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map((n) => Number(n));
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function addDaysLocal(date: Date, days: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12, 0, 0, 0);
  return next;
}

/** Returns Monday (YYYY-MM-DD) of the Monday-Sunday calendar week containing `date`. */
export function getMondayOfWeekKey(date: Date): string {
  const day = date.getDay(); // 0 = Sun, 1 = Mon, ... 6 = Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  return toLocalIsoDate(addDaysLocal(date, diffToMonday));
}

export function formatLongDateEs(isoDate: string, todayIso: string): string {
  const d = parseLocalDate(isoDate);
  const weekday = WEEKDAY_FULL_ES[d.getDay()];
  const dayNum = d.getDate();
  const monthName = MONTH_NAMES_ES[d.getMonth()].toLowerCase();
  if (isoDate === todayIso) {
    return `Hoy · ${weekday} ${dayNum} de ${monthName}`;
  }
  return `${weekday} ${dayNum} de ${monthName}, ${d.getFullYear()}`;
}

/**
 * Counts consecutive calendar weeks (Monday–Sunday) with at least 1 marked training day.
 * Whether the member trained 1 day, 3 days, or more in that week, it counts as 1 consecutive week.
 */
export function calculateWeeklyStreak(
  records: AttendanceRecord[],
  referenceDate: Date = new Date(),
): number {
  const todayIso = toLocalIsoDate(referenceDate);
  const trainedWeeks = new Set<string>();

  for (const r of records) {
    if (!r.date || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) continue;
    if (r.date > todayIso) continue;
    trainedWeeks.add(getMondayOfWeekKey(parseLocalDate(r.date)));
  }

  if (trainedWeeks.size === 0) return 0;

  const currentWeekMonday = getMondayOfWeekKey(referenceDate);
  const prevWeekMonday = toLocalIsoDate(addDaysLocal(parseLocalDate(currentWeekMonday), -7));

  let cursorKey: string | null = null;
  if (trainedWeeks.has(currentWeekMonday)) {
    cursorKey = currentWeekMonday;
  } else if (trainedWeeks.has(prevWeekMonday)) {
    cursorKey = prevWeekMonday;
  }

  if (!cursorKey) return 0;

  let streak = 0;
  let cursorDate = parseLocalDate(cursorKey);
  while (trainedWeeks.has(toLocalIsoDate(cursorDate))) {
    streak += 1;
    cursorDate = addDaysLocal(cursorDate, -7);
    if (streak > 520) break;
  }
  return streak;
}

export function countRoutinesInYear(records: AttendanceRecord[], year: number): number {
  const prefix = `${year}-`;
  const uniqueDates = new Set<string>();
  for (const r of records) {
    if (r.date && r.date.startsWith(prefix)) {
      uniqueDates.add(r.date);
    }
  }
  return uniqueDates.size;
}

export interface WeekStripDay {
  isoDate: string;
  label: string;
  dayNumber: number;
  isToday: boolean;
  isCompleted: boolean;
  isFuture: boolean;
  isWeekend: boolean;
}

/** Builds a 7-day strip (Mon–Sun of the current week) matching the top streak calendar strip. */
export function buildCurrentWeekStrip(
  records: AttendanceRecord[],
  referenceDate: Date = new Date(),
): WeekStripDay[] {
  const todayIso = toLocalIsoDate(referenceDate);
  const monday = parseLocalDate(getMondayOfWeekKey(referenceDate));
  const completedSet = new Set(records.map((r) => r.date));

  return Array.from({ length: 7 }, (_, i) => {
    const d = addDaysLocal(monday, i);
    const isoDate = toLocalIsoDate(d);
    const isToday = isoDate === todayIso;
    const dow = d.getDay();
    return {
      isoDate,
      label: isToday ? 'Hoy' : WEEKDAY_LETTERS_MON_SUN[i],
      dayNumber: d.getDate(),
      isToday,
      isCompleted: completedSet.has(isoDate),
      isFuture: isoDate > todayIso,
      isWeekend: dow === 0 || dow === 6,
    };
  });
}

export interface MonthCalendarCell {
  isoDate: string;
  dayNumber: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  isFuture: boolean;
  isWeekend: boolean;
  record?: AttendanceRecord;
}

/** Builds a 35 or 42 cell Monday-first calendar grid for `(year, monthIndex 0..11)`. */
export function buildMonthCalendarGrid(
  year: number,
  monthIndex: number,
  records: AttendanceRecord[],
  referenceDate: Date = new Date(),
): MonthCalendarCell[] {
  const todayIso = toLocalIsoDate(referenceDate);
  const recordByDate = new Map<string, AttendanceRecord>();
  for (const r of records) {
    recordByDate.set(r.date, r);
  }

  const firstOfMonth = new Date(year, monthIndex, 1, 12, 0, 0, 0);
  const daysInMonth = new Date(year, monthIndex + 1, 0, 12, 0, 0, 0).getDate();
  // Convert JS Sun=0..Sat=6 to Mon=0..Sun=6
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;

  return Array.from({ length: totalCells }, (_, idx) => {
    const dayOffset = idx - startOffset;
    const cellDate = new Date(year, monthIndex, 1 + dayOffset, 12, 0, 0, 0);
    const isoDate = toLocalIsoDate(cellDate);
    const dow = cellDate.getDay();
    return {
      isoDate,
      dayNumber: cellDate.getDate(),
      inCurrentMonth: cellDate.getMonth() === monthIndex,
      isToday: isoDate === todayIso,
      isFuture: isoDate > todayIso,
      isWeekend: dow === 0 || dow === 6,
      record: recordByDate.get(isoDate),
    };
  });
}
