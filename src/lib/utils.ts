import { ExerciseHistoryPoint, PaymentStatus, WeightLog } from '../types';

export function cleanDni(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 15);
}

export function formatCurrency(amount: number, currency: 'ARS' | 'USD' = 'ARS'): string {
  if (currency === 'USD') {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0,
    }).format(amount);
  }
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDateEs(isoDate?: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('T')[0].split('-');
  if (parts.length !== 3) return isoDate;
  const [y, m, d] = parts;
  return `${d}/${m}/${y}`;
}

export function daysUntilDate(isoDate: string): number {
  const target = new Date(`${isoDate.split('T')[0]}T12:00:00`);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
  const diffMs = target.getTime() - today.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export function getPaymentStatusLabel(status: PaymentStatus): string {
  switch (status) {
    case 'al_dia':
      return 'Al día';
    case 'por_vencer':
      return 'Está por vencer';
    case 'vencido':
      return 'Vencido';
  }
}

export function parseNumericWeight(val: string | undefined): number {
  if (!val) return 0;
  const normalized = val.replace(',', '.').replace(/[^0-9.]/g, '');
  const n = parseFloat(normalized);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function estimate1RM(weight: number, repsStr: string): number {
  if (weight <= 0) return 0;
  const repsMatch = repsStr.match(/\d+/);
  const reps = repsMatch ? parseInt(repsMatch[0], 10) : 10;
  if (reps <= 1) return Math.round(weight);
  // Epley formula
  return Math.round(weight * (1 + Math.min(reps, 20) / 30));
}

export function buildExerciseHistory(
  logs: WeightLog[],
  exerciseKey: string,
  defaultReps = '10',
): {
  points: ExerciseHistoryPoint[];
  personalRecord: number;
  bestEstimated1RM: number;
  latestMax: number;
  deltaKg: number;
} {
  const matching = logs
    .filter((l) => l.exerciseKey === exerciseKey)
    .map((l) => {
      const weights = [l.kg1, l.kg2, l.kg3, l.kg4]
        .map(parseNumericWeight)
        .filter((w) => w > 0);
      if (weights.length === 0) return null;
      const maxKg = Math.max(...weights);
      const avgKg = Math.round((weights.reduce((a, b) => a + b, 0) / weights.length) * 10) / 10;
      const repsMatch = defaultReps.match(/\d+/);
      const reps = repsMatch ? parseInt(repsMatch[0], 10) : 8;
      const volumeKg = Math.round(weights.reduce((a, b) => a + b * reps, 0));
      const isoDate = l.recordedAt || l.updatedAt?.split('T')[0] || '2026-12-01';
      return {
        dateLabel: l.weekLabel.replace('SEMANA ', 'Sem '),
        isoDate,
        maxKg,
        avgKg,
        volumeKg,
        setsCompleted: weights.length,
        sourceLabel: `${l.weekLabel} (${formatDateEs(isoDate)})`,
      };
    })
    .filter((p): p is ExerciseHistoryPoint => p !== null)
    .sort((a, b) => a.isoDate.localeCompare(b.isoDate) || a.dateLabel.localeCompare(b.dateLabel));

  if (matching.length === 0) {
    return {
      points: [],
      personalRecord: 0,
      bestEstimated1RM: 0,
      latestMax: 0,
      deltaKg: 0,
    };
  }

  const personalRecord = Math.max(...matching.map((p) => p.maxKg));
  const bestEstimated1RM = estimate1RM(personalRecord, defaultReps);
  const latestMax = matching[matching.length - 1].maxKg;
  const firstMax = matching[0].maxKg;
  const deltaKg = Math.round((latestMax - firstMax) * 10) / 10;

  return {
    points: matching,
    personalRecord,
    bestEstimated1RM,
    latestMax,
    deltaKg,
  };
}
