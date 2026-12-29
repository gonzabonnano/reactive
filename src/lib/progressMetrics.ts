import { ExerciseHistoryPoint, ExerciseItem, RoutineDay, WeightLog } from '../types';
import { estimate1RM, formatDateEs, parseNumericWeight } from './utils';

export type ProgressMetricGroupId =
  | 'peso_muerto'
  | 'sentadilla'
  | 'press_banca_plano'
  | 'press_banca_mancuerna'
  | 'press_banca_inclinado'
  | 'dominadas'
  | 'empuje_vertical_bilateral'
  | 'hip_thrust'
  | 'zancada_lateral';

export interface ProgressMetricGroup {
  id: ProgressMetricGroupId;
  label: string;
  shortLabel: string;
  subtitle: string;
  accentHex: string;
}

export const PROGRESS_METRIC_GROUPS: ProgressMetricGroup[] = [
  {
    id: 'peso_muerto',
    label: 'Peso muerto (bilateral)',
    shortLabel: 'Peso muerto',
    subtitle: 'Unifica peso muerto y sus variantes bilaterales (convencional, sumo, rumano, hexagonal)',
    accentHex: '#C2184C',
  },
  {
    id: 'sentadilla',
    label: 'Sentadilla (bilateral)',
    shortLabel: 'Sentadilla',
    subtitle: 'Unifica sentadilla y sus variantes bilaterales en un mismo gráfico (trasera, frontal, goblet, sumo)',
    accentHex: '#005cf8',
  },
  {
    id: 'press_banca_plano',
    label: 'Press de banco plano',
    shortLabel: 'Banco plano',
    subtitle: 'Press de banco plano con barra o multipower',
    accentHex: '#111315',
  },
  {
    id: 'press_banca_mancuerna',
    label: 'Press de banco plano con mancuerna',
    shortLabel: 'Banco plano mancuerna',
    subtitle: 'Press de banco plano con mancuernas',
    accentHex: '#356299',
  },
  {
    id: 'press_banca_inclinado',
    label: 'Press de banco inclinado',
    shortLabel: 'Banco inclinado',
    subtitle: 'Press de banco inclinado (barra o mancuernas)',
    accentHex: '#4E744B',
  },
  {
    id: 'dominadas',
    label: 'Dominadas',
    shortLabel: 'Dominadas',
    subtitle: 'Dominadas estrictas (pronas, supinas, neutras o lastradas)',
    accentHex: '#B45309',
  },
  {
    id: 'empuje_vertical_bilateral',
    label: 'Empuje vertical bilateral',
    shortLabel: 'Empuje vertical',
    subtitle: 'Press militar y empujes verticales bilaterales (barra o mancuernas simultáneo)',
    accentHex: '#0F766E',
  },
  {
    id: 'hip_thrust',
    label: 'Hip thrust / Puente desde el piso',
    shortLabel: 'Hip thrust',
    subtitle: 'Unifica hip thrust y su variante desde el piso (puente de glúteos)',
    accentHex: '#9333EA',
  },
  {
    id: 'zancada_lateral',
    label: 'Zancada lateral',
    shortLabel: 'Zancada lateral',
    subtitle: 'Zancada / estocada lateral',
    accentHex: '#B91C1C',
  },
];

function normalizeName(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const UNILATERAL_RE =
  /\b(unilateral|1\s*pierna|una\s*pierna|a\s*1\s*brazo|1\s*brazo|un\s*brazo|single\s*leg|single\s*arm|monopodal|b[\s-]*stance|alternad[oa]|alternando|cruzad[oa]|half[\s-]*kneeling|medio\s*arrodillado|en\s*estocada|bulgara|split)\b/;

export function classifyExerciseProgressGroup(
  exerciseName: string,
): ProgressMetricGroupId | null {
  const n = normalizeName(exerciseName);
  if (!n) return null;

  const isUnilateral = UNILATERAL_RE.test(n);

  // 1. Zancada lateral (check before squat exclusions)
  if (
    /\b(zancada\s*lateral|estocada\s*lateral|desplante\s*lateral|lateral\s*lunge)\b/.test(n) &&
    !/\b(movilidad|estiramiento|enhebrar)\b/.test(n)
  ) {
    return 'zancada_lateral';
  }

  // 2. Peso muerto y variantes bilaterales
  if (
    /\b(peso\s*muerto|rdl|deadlift|trap\s*bar|barra\s*hexagonal)\b/.test(n) &&
    !isUnilateral
  ) {
    return 'peso_muerto';
  }

  // 3. Sentadilla y variantes bilaterales (excluye unilaterales, cossack, movilidad)
  if (
    /\b(sentadilla|squat)\b/.test(n) &&
    !isUnilateral &&
    !/\b(pistol|skater|cossack|lateral|movilidad|estiramiento|extension\s*cadera|enhebrar)\b/.test(n)
  ) {
    return 'sentadilla';
  }

  // 4. Hip thrust y variante desde el piso (puente de gluteos bilateral)
  if (
    /\b(hip\s*thrust|puente\s*(de\s*)?gluteo|puente\s*(de\s*)?gluteos|puente\s*desde\s*el\s*piso|puente\s*en\s*(el\s*)?piso|puente\s*de\s*cadera|glute\s*bridge)\b/.test(
      n,
    ) &&
    !isUnilateral &&
    !/\b(con\s*alcance|alcance|lanzamiento|movilidad|press)\b/.test(n)
  ) {
    return 'hip_thrust';
  }

  // 5. Dominadas (excluye circuitos auxiliares / modificadas en plancha / australianas)
  if (
    /\b(dominada|dominadas|pull[\s-]*up|pull[\s-]*ups|chin[\s-]*up|chin[\s-]*ups)\b/.test(n) &&
    !/\b(modificada|plancha|vuelos|abs|australiana|australianas|invertid[oa]|remo|trx|circuito)\b/.test(n)
  ) {
    return 'dominadas';
  }

  // 6. Press de banco inclinado (check before flat bench presses)
  if (
    /\b(press|bench)\b/.test(n) &&
    /\binclinad[oa]\b/.test(n) &&
    !isUnilateral &&
    !/\b(declinad[oa]|lanzamiento|puente)\b/.test(n)
  ) {
    return 'press_banca_inclinado';
  }

  // 7. Press de banco plano con mancuerna
  const isBenchContext = /\b(banca|banco|pecho|plano|bench)\b/.test(n);
  const isDumbbell = /\b(mancuerna|mancuernas|db|dumbbell|dumbbells)\b/.test(n);
  if (
    /\b(press|bench)\b/.test(n) &&
    isBenchContext &&
    isDumbbell &&
    !/\b(inclinad[oa]|declinad[oa]|lanzamiento|puente)\b/.test(n) &&
    !isUnilateral
  ) {
    return 'press_banca_mancuerna';
  }

  // 8. Press de banco plano (barra / plano estándar)
  if (
    /\b(press|bench)\b/.test(n) &&
    isBenchContext &&
    !isDumbbell &&
    !/\b(inclinad[oa]|declinad[oa]|lanzamiento|puente|militar|hombro|hombros|vertical)\b/.test(n) &&
    !isUnilateral
  ) {
    return 'press_banca_plano';
  }

  // 9. Empuje vertical bilateral
  if (
    /\b(empuje\s*vertical|press\s*militar|press\s*de\s*hombros|press\s*hombros|overhead\s*press|shoulder\s*press|push\s*press|press\s*estricto|press\s*arnold)\b/.test(
      n,
    ) &&
    !isUnilateral &&
    !/\b(landmine|burpee|lanzamiento|puente)\b/.test(n)
  ) {
    return 'empuje_vertical_bilateral';
  }

  return null;
}

export interface UnifiedMetricHistory {
  points: (ExerciseHistoryPoint & { variantName: string })[];
  personalRecord: number;
  bestEstimated1RM: number;
  latestMax: number;
  deltaKg: number;
  variantsUsed: string[];
}

export function buildUnifiedMetricHistory(
  logs: WeightLog[],
  routines: RoutineDay[],
  groupId: ProgressMetricGroupId,
): UnifiedMetricHistory {
  // Build lookup from exerciseKey in current routines to canonical name & reps
  const routineExMap = new Map<string, ExerciseItem>();
  for (const day of routines) {
    for (const block of day.blocks) {
      for (const ex of block.exercises) {
        routineExMap.set(ex.id, ex);
      }
    }
  }

  const rawPoints = logs
    .map((log) => {
      const routineMatch = routineExMap.get(log.exerciseKey);
      const effectiveName = log.exerciseName || routineMatch?.name || '';
      const matchedGroup = classifyExerciseProgressGroup(effectiveName);
      if (matchedGroup !== groupId) return null;

      const weights = [log.kg1, log.kg2, log.kg3, log.kg4]
        .map(parseNumericWeight)
        .filter((w) => w > 0);
      if (weights.length === 0) return null;

      const defaultReps = routineMatch?.weeks[0]?.reps || '8';
      const repsMatch = defaultReps.match(/\d+/);
      const reps = repsMatch ? parseInt(repsMatch[0], 10) : 8;

      const maxKg = Math.max(...weights);
      const avgKg = Math.round((weights.reduce((a, b) => a + b, 0) / weights.length) * 10) / 10;
      const volumeKg = Math.round(weights.reduce((a, b) => a + b * reps, 0));
      const isoDate = log.recordedAt || log.updatedAt?.split('T')[0] || '2026-12-01';
      const weekShort = log.weekLabel.replace('SEMANA ', 'Sem ');

      return {
        weekShort,
        dateLabel: weekShort,
        isoDate,
        maxKg,
        avgKg,
        volumeKg,
        setsCompleted: weights.length,
        variantName: effectiveName,
        defaultReps,
        sourceLabel: `${effectiveName} · ${log.weekLabel} (${formatDateEs(isoDate)})`,
      };
    })
    .filter((p): p is NonNullable<typeof p> => p !== null)
    .sort((a, b) => a.isoDate.localeCompare(b.isoDate) || a.weekShort.localeCompare(b.weekShort));

  if (rawPoints.length === 0) {
    return {
      points: [],
      personalRecord: 0,
      bestEstimated1RM: 0,
      latestMax: 0,
      deltaKg: 0,
      variantsUsed: [],
    };
  }

  // Disambiguate X-axis labels if multiple cycles/variants share the same week label
  const labelCounts = new Map<string, number>();
  for (const pt of rawPoints) {
    labelCounts.set(pt.weekShort, (labelCounts.get(pt.weekShort) || 0) + 1);
  }
  const hasDuplicateWeekLabels = Array.from(labelCounts.values()).some((c) => c > 1);

  const points = rawPoints.map((pt) => ({
    dateLabel: hasDuplicateWeekLabels
      ? `${pt.weekShort} (${formatDateEs(pt.isoDate).slice(0, 5)})`
      : pt.weekShort,
    isoDate: pt.isoDate,
    maxKg: pt.maxKg,
    avgKg: pt.avgKg,
    volumeKg: pt.volumeKg,
    setsCompleted: pt.setsCompleted,
    sourceLabel: pt.sourceLabel,
    variantName: pt.variantName,
  }));

  const personalRecord = Math.max(...rawPoints.map((p) => p.maxKg));
  const bestPoint = rawPoints.find((p) => p.maxKg === personalRecord) || rawPoints[0];
  const bestEstimated1RM = estimate1RM(personalRecord, bestPoint.defaultReps);
  const latestMax = rawPoints[rawPoints.length - 1].maxKg;
  const firstMax = rawPoints[0].maxKg;
  const deltaKg = Math.round((latestMax - firstMax) * 10) / 10;

  const variantsUsed = Array.from(new Set(rawPoints.map((p) => p.variantName)));

  return {
    points,
    personalRecord,
    bestEstimated1RM,
    latestMax,
    deltaKg,
    variantsUsed,
  };
}
