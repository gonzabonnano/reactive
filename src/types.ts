export type PaymentStatus = 'al_dia' | 'por_vencer' | 'vencido';
export type PaymentRecordStatus = 'pagado' | 'pendiente' | 'vencido';

export type VisualTechniqueId =
  | 'hip_thrust'
  | 'split_iso_trx'
  | 'burpee_push'
  | 'lateral_throw_press'
  | 'front_raise_abs'
  | 'squat'
  | 'deadlift'
  | 'press'
  | 'row_pull'
  | 'plank_core';

export type BlockColorKey = 'B1' | 'B2' | 'B3' | 'B4';

export interface WeekPrescription {
  weekLabel: string; // e.g. "SEMANA 1" or "SEMANA 1-4"
  sets: string; // "3"
  reps: string; // "10"
  rest: string; // "1'"
  rirOrPct: string; // "2", "-", "80%"
}

export interface LinkedExerciseRef {
  id: string;
  name: string;
  dose?: string; // e.g. "3x10", "20\"", "30x30"
  youtubeVideoId?: string;
  youtubeTitle?: string;
  youtubeSearchQuery?: string;
  coachCue?: string;
  steps?: string[];
}

export interface ExerciseItem {
  id: string; // e.g. "ex_hip_thrust"
  code: string; // "01", "02", "03"
  categoryLabel: string; // "Fuerza base", "Complementario", "Auxiliar plyo"
  name: string;
  dose?: string; // Used in B3 / list mode, e.g. "3x10", "20\"", "30x30"
  coachCue?: string;
  metricHeader: 'RIR*' | '%' | 'INT.';
  visualId: VisualTechniqueId;
  youtubeVideoId?: string;
  youtubeTitle?: string;
  youtubeSearchQuery?: string;
  tempo?: string;
  targetMuscles: string[];
  steps: string[];
  commonMistakes: string[];
  weeks: WeekPrescription[];
  linkedExercises?: LinkedExerciseRef[];
}

export interface RoutineBlock {
  id: string;
  code: BlockColorKey;
  label: string; // "B1", "B2", "B3"
  colorHex: string; // "#C2184C", "#4E744B", "#356299"
  layoutMode?: 'table' | 'list';
  exercises: ExerciseItem[];
}

export interface RoutineDay {
  id: string;
  dni: string;
  dayCode: string; // "A", "B", "C"
  title: string; // 'DÍA "C"'
  focus: string;
  order: number;
  planLabel: string; // "PLANIFICACIÓN 6"
  blocks: RoutineBlock[];
  updatedAt?: string;
}

export interface ClientProfile {
  dni: string;
  fullName: string;
  planName: string;
  planNumber: number;
  cycleLabel: string; // "Diciembre 2026 - Enero 2027"
  objective: string;
  coachName: string;
  active: boolean;
  monthlyFee: number;
  currency: 'ARS' | 'USD';
  dueDay: number;
  nextDueDate: string; // YYYY-MM-DD
  paymentStatus: PaymentStatus;
  avatarUrl?: string | null;
  updatedAt?: string;
}

export interface ClientContact {
  dni: string;
  email?: string;
  phone?: string;
  emergencyContact?: string;
  notes?: string;
}

export interface PaymentRecord {
  id: string;
  dni: string;
  period: string; // "Diciembre 2026"
  amount: number;
  currency: 'ARS' | 'USD';
  dueDate: string; // YYYY-MM-DD
  paidDate?: string; // YYYY-MM-DD
  status: PaymentRecordStatus;
  method?: string; // "Transferencia", "Efectivo", "Mercado Pago"
  receiptNote?: string;
  updatedAt?: string;
}

export interface WeightLog {
  id: string; // `${dayCode}_${exerciseId}_${weekSlug}`
  dni: string;
  exerciseKey: string; // exercise.id
  exerciseName: string;
  dayCode: string;
  weekLabel: string;
  kg1: string;
  kg2: string;
  kg3: string;
  kg4: string;
  completed?: boolean;
  rpe?: string;
  notes?: string;
  recordedAt?: string; // YYYY-MM-DD
  updatedAt?: string;
}

export interface ExerciseHistoryPoint {
  dateLabel: string;
  isoDate: string;
  maxKg: number;
  avgKg: number;
  volumeKg: number;
  setsCompleted: number;
  sourceLabel: string;
}

export type AttendanceSource = 'manual' | 'routine' | 'qr' | 'dni';

export interface AttendanceRecord {
  id: string;
  dni: string;
  date: string; // YYYY-MM-DD (local date)
  dayCode?: string;
  dayTitle?: string;
  note?: string;
  source?: AttendanceSource;
  createdAt: string;
  updatedAt?: string;
}

export interface CheckInFeedItem {
  id: string;
  fullName: string;
  avatarUrl?: string | null;
  time: string; // HH:MM
  source: 'qr' | 'dni';
  paymentStatus: PaymentStatus;
}

export interface CheckInResult {
  ok: true;
  alreadyCheckedIn: boolean;
  member: {
    fullName: string;
    avatarUrl?: string | null;
    paymentStatus: PaymentStatus;
    nextDueDate: string;
    active: boolean;
  };
  checkIn: {
    date: string;
    time: string;
    source: 'qr' | 'dni';
  };
  stats: {
    weeklyStreak: number;
    routinesThisYear: number;
    totalRoutines: number;
  };
}

export type AppTab = 'inicio' | 'rutina' | 'pagos' | 'progreso' | 'composicion' | 'coach';

export interface CoachAccount {
  id: string;
  username: string;
  fullName: string;
  specialty: string;
  role: 'superadmin' | 'coach';
  passwordHash: string;
  active: boolean;
  createdAt: string;
}

export type ExerciseLevel = 'Inicial' | 'Intermedio' | 'Avanzado';

export interface CatalogExercise {
  id: string;
  name: string;
  englishName?: string;
  defaultCategory: string; // e.g. "Fuerza base", "Complementario", "Auxiliar plyo"
  level?: ExerciseLevel;
  visualId: VisualTechniqueId;
  youtubeVideoId?: string;
  youtubeTitle?: string;
  youtubeSearchQuery?: string;
  tempo?: string;
  defaultCoachCue?: string;
  targetMuscles: string[];
  steps: string[];
  commonMistakes: string[];
}

export interface PrepExerciseRef {
  label: string;
  catalogId?: string;
  youtubeVideoId?: string;
  youtubeSearchQuery?: string;
}

export interface PlanCoverSheet {
  dni: string;
  weightKg: string;
  musclePct: string;
  adiposePct: string;
  notes: string;
  stageLabel: string;
  frequencyText: string;
  programNumber: string;
  startDate: string;
  endDate: string;
  prepTitle: string;
  prepDescription: string;
  prepMobilityItems: string[];
  prepActivatorItems: string[];
  prepMobilityEntries?: PrepExerciseRef[];
  prepActivatorEntries?: PrepExerciseRef[];
  updatedAt?: string;
}

export interface SavedPlanRecord {
  id: string;
  dni: string;
  name: string;
  assignedDate: string; // YYYY-MM-DD
  status: 'en_progreso' | 'archivada';
  isCopy?: boolean;
  days: RoutineDay[];
  cover: PlanCoverSheet;
  updatedAt?: string;
}

export interface BaseTemplatePlan {
  id: string;
  name: string;
  monthLabel?: string;
  days: RoutineDay[];
  cover: PlanCoverSheet;
  updatedAt?: string;
}

export interface TemplateFolder {
  id: string;
  name: string;
  description: string;
  templates: BaseTemplatePlan[];
}

export type CashflowStatus = 'PAGO' | 'DEBE' | 'SUSPENDE' | 'PENDIENTE';

export interface MonthlyLedgerEntry {
  dni: string;
  clientName: string;
  phone?: string;
  dueDay: number;
  status: CashflowStatus;
  cashAmount: number;
  transferAmount: number;
  observations: string;
  modality?: string;
  reminderSent: boolean;
  manuallySet?: boolean;
}

export interface ExpenseItem {
  id: string;
  concept: string;
  amount: number;
  notes?: string;
}

export interface MonthlyLedger {
  monthKey: string; // YYYY-MM
  monthLabel: string; // "DICIEMBRE"
  entries: Record<string, MonthlyLedgerEntry>;
  expenses: ExpenseItem[];
  excludedDnis?: string[];
  updatedAt?: string;
}

export interface EvaluationRecord {
  id: string;
  dni: string;
  testName: string; // e.g. "Salto CMJ"
  unit: string; // e.g. "cm", "kg", "s", "idx"
  value: number;
  date: string; // YYYY-MM-DD
  notes?: string;
  createdAt?: string;
}


