import { SEED_CLIENTS, SEED_CONTACTS, SEED_PAYMENTS, SEED_ROUTINES } from '../data/seedData';
import {
  BaseTemplatePlan,
  CashflowStatus,
  CatalogExercise,
  ClientProfile,
  CoachAccount,
  EvaluationRecord,
  MonthlyLedger,
  MonthlyLedgerEntry,
  PaymentRecord,
  PaymentStatus,
  PlanCoverSheet,
  PrepExerciseRef,
  RoutineDay,
  SavedPlanRecord,
  TemplateFolder,
} from '../types';

const COACHES_KEY = 'rtc_coaches_v1';
const CATALOG_KEY = 'rtc_exercise_catalog_v1';
const CUSTOM_CLIENTS_KEY = 'rtc_custom_clients_v1';
const CUSTOM_ROUTINES_KEY = 'rtc_custom_routines_v1';
const CUSTOM_PAYMENTS_KEY = 'rtc_custom_payments_v1';
const SESSION_COACH_KEY = 'rtc_active_coach_session_v1';
const AVATAR_PREFIX = 'rtc_avatar_';

const PASS_SALT = 'reactive_club_v1_salt_';

export async function hashPassword(plain: string): Promise<string> {
  const text = `${PASS_SALT}${plain}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic fallback for non-secure preview contexts
  let h = 5381;
  for (let i = 0; i < text.length; i += 1) {
    h = (h * 33) ^ text.charCodeAt(i);
  }
  return `fb_${(h >>> 0).toString(16)}`;
}

export function extractYouTubeId(input: string): string | undefined {
  const trimmed = input.trim();
  if (!trimmed) return undefined;
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/,
    /[?&]v=([a-zA-Z0-9_-]{11})/,
  ];
  for (const re of patterns) {
    const match = trimmed.match(re);
    if (match?.[1]) return match[1];
  }
  return undefined;
}

export async function loadCoaches(): Promise<CoachAccount[]> {
  try {
    const raw = localStorage.getItem(COACHES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed as CoachAccount[];
      }
    }
  } catch {
    // Fallback to initial seed below
  }

  const defaultHash = await hashPassword('admin');
  const initial: CoachAccount[] = [
    {
      id: 'coach_superadmin',
      username: 'admin',
      fullName: 'Superadmin REACTIVE',
      specialty: 'Dirección y planificación',
      role: 'superadmin',
      passwordHash: defaultHash,
      active: true,
      createdAt: new Date().toISOString().split('T')[0],
    },
  ];
  saveCoaches(initial);
  return initial;
}

export function saveCoaches(coaches: CoachAccount[]): void {
  try {
    localStorage.setItem(COACHES_KEY, JSON.stringify(coaches));
  } catch {
    // Ignore storage quota errors
  }
}

export async function authenticateCoach(
  username: string,
  password: string,
): Promise<CoachAccount | null> {
  const coaches = await loadCoaches();
  const normalizedUser = username.trim().toLowerCase();
  const hash = await hashPassword(password);
  const found = coaches.find(
    (c) =>
      c.active &&
      c.username.trim().toLowerCase() === normalizedUser &&
      c.passwordHash === hash,
  );
  if (found) {
    try {
      sessionStorage.setItem(SESSION_COACH_KEY, found.id);
    } catch {
      // Ignore
    }
  }
  return found || null;
}

export async function getSessionCoach(): Promise<CoachAccount | null> {
  try {
    const id = sessionStorage.getItem(SESSION_COACH_KEY);
    if (!id) return null;
    const coaches = await loadCoaches();
    return coaches.find((c) => c.id === id && c.active) || null;
  } catch {
    return null;
  }
}

export function clearSessionCoach(): void {
  try {
    sessionStorage.removeItem(SESSION_COACH_KEY);
  } catch {
    // Ignore
  }
}

// ---------- Exercise Catalog ----------

export const EXERCISE_CATEGORIES = [
  'Fuerza base',
  'Complementario',
  'Auxiliar plyo',
  'Movilidad',
  'Estabilidad',
  'Activadores',
  'Preparación para el movimiento',
  'Core / Zona media',
] as const;

const WARMUP_CATALOG_SEEDS: CatalogExercise[] = [
  {
    id: 'prep_dorsiflexion_tobillo',
    name: 'Dorsiflexión de tobillo en estocada',
    defaultCategory: 'Movilidad',
    visualId: 'split_iso_trx',
    youtubeSearchQuery: 'dorsiflexion de tobillo en estocada movilidad',
    defaultCoachCue: 'Talón apoyado firme, llevá la rodilla hacia adelante sin despegar el pie.',
    targetMuscles: ['Tobillo', 'Sóleo', 'Cadena anterior'],
    steps: ['Apoyar el pie delantero firme en el suelo.', 'Avanzar la rodilla sobre la punta del pie con control.'],
    commonMistakes: ['Despegar el talón del piso.'],
  },
  {
    id: 'prep_90_90_forward',
    name: 'Movilidad 90/90 + forward',
    defaultCategory: 'Movilidad',
    visualId: 'squat',
    youtubeSearchQuery: '90 90 hip mobility forward lean',
    defaultCoachCue: 'Columna larga al inclinar el pecho hacia la tibia delantera.',
    targetMuscles: ['Cadera', 'Glúteo medio', 'Rotadores'],
    steps: ['Sentarse con ambas piernas a 90°.', 'Inclinar el tronco al frente sin redondear lumbar.'],
    commonMistakes: ['Encorvar la espalda alta.'],
  },
  {
    id: 'prep_cat_cow_escapulas',
    name: 'Cat-Cow + junto/separo escápulas',
    defaultCategory: 'Movilidad',
    visualId: 'plank_core',
    youtubeSearchQuery: 'cat cow scapula protraction retraction',
    defaultCoachCue: 'Alterná flexión y extensión fluida, sumando protracción y retracción escapular.',
    targetMuscles: ['Columna torácica', 'Escápulas', 'Core'],
    steps: ['En cuadrupedia, redondear y extender columna.', 'Manteniendo codos firmes, juntar y separar escápulas.'],
    commonMistakes: ['Flexionar los codos al mover escápulas.'],
  },
  {
    id: 'prep_spiderman_rotacion',
    name: 'Spiderman con rotación torácica',
    defaultCategory: 'Movilidad',
    visualId: 'split_iso_trx',
    youtubeSearchQuery: 'worlds greatest stretch spiderman rotation',
    defaultCoachCue: 'Mantené la cadera baja y acompañá la mano con la mirada.',
    targetMuscles: ['Columna torácica', 'Cadera', 'Aductores'],
    steps: ['Paso largo al frente con mano interna apoyada.', 'Rotar el tronco abriendo el pecho hacia el techo.'],
    commonMistakes: ['Rotar solo el cuello sin mover el tórax.'],
  },
  {
    id: 'prep_antiflexion_fitball',
    name: 'Antiflexión fitball + hiperextensión fitball',
    defaultCategory: 'Estabilidad',
    visualId: 'plank_core',
    youtubeSearchQuery: 'stability ball stir the pot antiflexion',
    defaultCoachCue: 'Apretá glúteos y abdomen para proteger la zona lumbar.',
    targetMuscles: ['Core', 'Erectores espinales', 'Hombro'],
    steps: ['Sostener antebrazos sobre fitball sin arquear.', 'Controlar la extensión sin perder tensión abdominal.'],
    commonMistakes: ['Hundir la cadera hacia el piso.'],
  },
  {
    id: 'prep_puente_gluteo_alcance',
    name: 'Puente glúteo con alcance',
    defaultCategory: 'Activadores',
    visualId: 'hip_thrust',
    youtubeSearchQuery: 'glute bridge reach mobility activation',
    defaultCoachCue: 'Extendé cadera completa y alcanzá diagonal con el brazo contrario.',
    targetMuscles: ['Glúteos', 'Core', 'Columna torácica'],
    steps: ['Elevar cadera apoyando fuerte los talones.', 'Extender un brazo arriba y cruzar hacia el hombro opuesto.'],
    commonMistakes: ['Arquear la espalda baja en lugar de usar glúteos.'],
  },
  {
    id: 'prep_cossack_enhebrar',
    name: 'Cossack modificado + enhebrar agujas',
    defaultCategory: 'Preparación para el movimiento',
    visualId: 'squat',
    youtubeSearchQuery: 'cossack squat thread the needle warmup',
    defaultCoachCue: 'Desplazá el peso con control lateral y rotá la columna al centro.',
    targetMuscles: ['Aductores', 'Cadera', 'Tórax'],
    steps: ['Sentadilla lateral con talón firme.', 'Transicionar a cuadrupedia y enhebrar el brazo por debajo.'],
    commonMistakes: ['Levantar la planta del pie apoyado.'],
  },
  {
    id: 'prep_extension_cadera_sumo',
    name: 'Extensión cadera rodillas-rodillas desde squat sumo',
    defaultCategory: 'Activadores',
    visualId: 'squat',
    youtubeSearchQuery: 'sumo squat hamstring stretch mobility',
    defaultCoachCue: 'Tomate las puntas de los pies, extendé rodillas sintiendo el estiramiento posterior.',
    targetMuscles: ['Isquiotibiales', 'Cadera', 'Glúteos'],
    steps: ['Bajar a sentadilla sumo profunda.', 'Elevar cadera extendiendo rodillas sin soltar pies.'],
    commonMistakes: ['Perder la tensión de la espalda al bajar.'],
  },
];

function buildDefaultCatalog(): CatalogExercise[] {
  const seen = new Set<string>();
  const list: CatalogExercise[] = [];
  const days = SEED_ROUTINES['40123456'] || [];
  for (const day of days) {
    for (const block of day.blocks) {
      for (const ex of block.exercises) {
        if (seen.has(ex.id)) continue;
        seen.add(ex.id);
        list.push({
          id: ex.id,
          name: ex.name,
          defaultCategory: ex.categoryLabel,
          visualId: ex.visualId,
          youtubeVideoId: ex.youtubeVideoId,
          youtubeTitle: ex.youtubeTitle,
          youtubeSearchQuery: ex.youtubeSearchQuery,
          tempo: ex.tempo,
          defaultCoachCue: ex.coachCue,
          targetMuscles: [...ex.targetMuscles],
          steps: [...ex.steps],
          commonMistakes: [...ex.commonMistakes],
        });
      }
    }
  }
  for (const warm of WARMUP_CATALOG_SEEDS) {
    if (!seen.has(warm.id)) {
      seen.add(warm.id);
      list.push(warm);
    }
  }
  return list;
}

export function loadExerciseCatalog(): CatalogExercise[] {
  try {
    const raw = localStorage.getItem(CATALOG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const list = parsed as CatalogExercise[];
        const existingIds = new Set(list.map((c) => c.id));
        let added = false;
        for (const warm of WARMUP_CATALOG_SEEDS) {
          if (!existingIds.has(warm.id)) {
            list.push(warm);
            added = true;
          }
        }
        if (added) saveExerciseCatalog(list);
        return list;
      }
    }
  } catch {
    // Fallback to seed catalog
  }
  const defaults = buildDefaultCatalog();
  saveExerciseCatalog(defaults);
  return defaults;
}

export function saveExerciseCatalog(catalog: CatalogExercise[]): void {
  try {
    localStorage.setItem(CATALOG_KEY, JSON.stringify(catalog));
  } catch {
    // Ignore
  }
}

// ---------- Local Clients / Routines / Payments Overrides ----------

export function loadLocalClients(): ClientProfile[] {
  try {
    const raw = localStorage.getItem(CUSTOM_CLIENTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const mergedMap = new Map<string, ClientProfile>();
        for (const c of SEED_CLIENTS) mergedMap.set(c.dni, c);
        for (const c of parsed as ClientProfile[]) mergedMap.set(c.dni, c);
        return Array.from(mergedMap.values()).sort((a, b) =>
          a.fullName.localeCompare(b.fullName),
        );
      }
    }
  } catch {
    // Fallback
  }
  return [...SEED_CLIENTS].sort((a, b) => a.fullName.localeCompare(b.fullName));
}

export function saveLocalClient(client: ClientProfile): void {
  const existing = loadLocalClients();
  const idx = existing.findIndex((c) => c.dni === client.dni);
  if (idx >= 0) existing[idx] = client;
  else existing.push(client);
  try {
    localStorage.setItem(CUSTOM_CLIENTS_KEY, JSON.stringify(existing));
  } catch {
    // Ignore
  }
}

export function loadLocalRoutinesMap(): Record<string, RoutineDay[]> {
  try {
    const raw = localStorage.getItem(CUSTOM_ROUTINES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // Fallback
  }
  return {};
}

export function loadLocalRoutinesForClient(dni: string): RoutineDay[] | null {
  const map = loadLocalRoutinesMap();
  if (Array.isArray(map[dni]) && map[dni].length > 0) {
    return [...map[dni]].sort((a, b) => a.order - b.order);
  }
  return null;
}

export function saveLocalRoutinesForClient(dni: string, days: RoutineDay[]): void {
  const map = loadLocalRoutinesMap();
  map[dni] = days;
  try {
    localStorage.setItem(CUSTOM_ROUTINES_KEY, JSON.stringify(map));
  } catch {
    // Ignore
  }
}

export function loadLocalPaymentsForClient(dni: string): PaymentRecord[] {
  try {
    const raw = localStorage.getItem(CUSTOM_PAYMENTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && Array.isArray(parsed[dni])) {
        return parsed[dni] as PaymentRecord[];
      }
    }
  } catch {
    // Fallback
  }
  return [...(SEED_PAYMENTS[dni] || [])];
}

export function saveLocalPaymentForClient(dni: string, payment: PaymentRecord): void {
  let map: Record<string, PaymentRecord[]> = {};
  try {
    const raw = localStorage.getItem(CUSTOM_PAYMENTS_KEY);
    if (raw) map = JSON.parse(raw) || {};
  } catch {
    map = {};
  }
  const current = map[dni] || [...(SEED_PAYMENTS[dni] || [])];
  const idx = current.findIndex((p) => p.id === payment.id);
  if (idx >= 0) current[idx] = payment;
  else current.unshift(payment);
  map[dni] = current;
  try {
    localStorage.setItem(CUSTOM_PAYMENTS_KEY, JSON.stringify(map));
  } catch {
    // Ignore
  }
}

// ---------- Client Profile Photo Avatar ----------

export function loadClientAvatar(dni: string): string | null {
  try {
    return localStorage.getItem(`${AVATAR_PREFIX}${dni}`);
  } catch {
    return null;
  }
}

export function saveClientAvatar(dni: string, dataUrl: string | null): void {
  try {
    if (!dataUrl) {
      localStorage.removeItem(`${AVATAR_PREFIX}${dni}`);
    } else {
      localStorage.setItem(`${AVATAR_PREFIX}${dni}`, dataUrl);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchClientAvatarFromD1(dni: string): Promise<string | null> {
  const clean = dni.replace(/\D/g, '');
  const local = loadClientAvatar(clean);
  if (clean.length < 6) return local;
  try {
    const endpoint = `/api/avatars/${encodeURIComponent(clean)}?format=json`;
    const res = await fetch(endpoint, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    const contentType = res.headers.get('Content-Type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const data = (await res.json()) as { dataUrl?: string | null };
      const remoteUrl = typeof data.dataUrl === 'string' ? data.dataUrl : null;
      saveClientAvatar(clean, remoteUrl);
      return remoteUrl;
    }
    if (res.status === 404 && contentType.includes('application/json')) {
      saveClientAvatar(clean, null);
      return null;
    }
    return local;
  } catch {
    return local;
  }
}

export async function saveClientAvatarToD1(
  dni: string,
  dataUrl: string | null,
): Promise<string | null> {
  const clean = dni.replace(/\D/g, '');
  saveClientAvatar(clean, dataUrl);
  if (clean.length < 6) return dataUrl;

  const endpoint = `/api/avatars/${encodeURIComponent(clean)}`;
  try {
    if (!dataUrl) {
      await fetch(endpoint, { method: 'DELETE' });
      return null;
    }

    const res = await fetch(endpoint, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataUrl }),
    });
    const contentType = res.headers.get('Content-Type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const data = (await res.json()) as { dataUrl?: string | null };
      if (typeof data.dataUrl === 'string') {
        saveClientAvatar(clean, data.dataUrl);
        return data.dataUrl;
      }
    }
  } catch {
    // Local cache remains intact when running outside Cloudflare Workers
  }
  return dataUrl;
}

// ---------- Plan Cover Sheet (Carátula + Preparación para el movimiento) ----------

const COVERS_KEY = 'rtc_plan_covers_v1';
const SESSION_CHECKS_PREFIX = 'rtc_session_checks_';

export const DEFAULT_MOBILITY_ITEMS = [
  '1- dorsiflexión de tobillo en estocada',
  '3- 90/90 + forward',
  '5- Cat-Cow + Junto/separo escápulas',
  '8- Spiderman rotación',
];

export const DEFAULT_ACTIVATOR_ITEMS = [
  '2- Antiflexion fitball + hiperextension fitball',
  '4- Puente glúteo con alcance',
  '6- Cossack modificado + enhebrar agujas',
  '9- Extensión cadera rodillas-rodillas desde squat sumo',
];

export function buildDefaultCover(client: ClientProfile): PlanCoverSheet {
  return {
    dni: client.dni,
    weightKg: '',
    musclePct: '',
    adiposePct: '',
    notes: '',
    stageLabel: 'BASES DEL MOVIMIENTO – CONSTRUCCIÓN PATRONES BASE + CARGA',
    frequencyText: '3 veces por semana lun mie vier',
    programNumber: String(client.planNumber || 1),
    startDate: '',
    endDate: '',
    prepTitle: 'PREPARACIÓN PARA EL MOVIMIENTO',
    prepDescription:
      'En cada sesión que te toque en el día (A, B, C o D), realizaremos ejercicios de movilidad/estabilidad y conectores en función del patrón básico que trabajemos en cada una, las debilidades y/o tensiones que tengamos',
    prepMobilityItems: [...DEFAULT_MOBILITY_ITEMS],
    prepActivatorItems: [...DEFAULT_ACTIVATOR_ITEMS],
  };
}

export function loadPlanCover(client: ClientProfile): PlanCoverSheet {
  try {
    const raw = localStorage.getItem(COVERS_KEY);
    if (raw) {
      const map = JSON.parse(raw) as Record<string, PlanCoverSheet>;
      if (map?.[client.dni]) {
        return {
          ...buildDefaultCover(client),
          ...map[client.dni],
          dni: client.dni,
        };
      }
    }
  } catch {
    // Fallback to default
  }
  return buildDefaultCover(client);
}

export function savePlanCover(dni: string, cover: PlanCoverSheet): void {
  let map: Record<string, PlanCoverSheet> = {};
  try {
    const raw = localStorage.getItem(COVERS_KEY);
    if (raw) map = JSON.parse(raw) || {};
  } catch {
    map = {};
  }
  map[dni] = {
    ...cover,
    dni,
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(COVERS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSessionChecks(dni: string): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(`${SESSION_CHECKS_PREFIX}${dni}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // Ignore
  }
  return {};
}

export function saveSessionChecks(dni: string, checks: Record<string, boolean>): void {
  try {
    localStorage.setItem(`${SESSION_CHECKS_PREFIX}${dni}`, JSON.stringify(checks));
  } catch {
    // Ignore
  }
}

// ---------- Planning History per Student ----------

const PLAN_HISTORY_KEY = 'rtc_plan_history_v1';
const TEMPLATE_FOLDERS_KEY = 'rtc_template_folders_v1';
const LEDGER_PREFIX = 'rtc_monthly_ledger_';
const PHONES_KEY = 'rtc_client_phones_v1';

export function buildDefaultPrepEntries(items: string[], catalog: CatalogExercise[]): PrepExerciseRef[] {
  return items.map((label) => {
    const clean = label.replace(/^\d+\s*[-.)]\s*/, '').trim().toLowerCase();
    const matched = catalog.find(
      (c) =>
        c.name.toLowerCase().includes(clean.slice(0, 12)) ||
        clean.includes(c.name.toLowerCase().slice(0, 12)),
    );
    return {
      label,
      catalogId: matched?.id,
      youtubeVideoId: matched?.youtubeVideoId,
      youtubeSearchQuery: matched?.youtubeSearchQuery || `${clean || label} tecnica movilidad`,
    };
  });
}

function readPlanHistoryMap(): Record<string, SavedPlanRecord[]> {
  try {
    const raw = localStorage.getItem(PLAN_HISTORY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {
    // Ignore
  }
  return {};
}

function writePlanHistoryMap(map: Record<string, SavedPlanRecord[]>): void {
  try {
    localStorage.setItem(PLAN_HISTORY_KEY, JSON.stringify(map));
  } catch {
    // Ignore
  }
}

export function replaceLocalPlanHistoryForClient(
  dni: string,
  plans: SavedPlanRecord[],
): void {
  const map = readPlanHistoryMap();
  map[dni] = plans;
  writePlanHistoryMap(map);
  const active = plans.find((p) => p.status === 'en_progreso') || plans[0];
  if (active) {
    saveLocalRoutinesForClient(dni, active.days);
    savePlanCover(dni, active.cover);
  }
}

export function loadPlanHistory(client: ClientProfile): SavedPlanRecord[] {
  const map = readPlanHistoryMap();
  const existing = map[client.dni];
  if (Array.isArray(existing) && existing.length > 0) {
    return existing;
  }

  // Seed initial active plan from current local routine or seed data
  const currentDays =
    loadLocalRoutinesForClient(client.dni) ||
    SEED_ROUTINES[client.dni] ||
    SEED_ROUTINES['40123456'] ||
    [];
  const seedRecord: SavedPlanRecord = {
    id: `plan_${client.dni}_init`,
    dni: client.dni,
    name: client.planName || `Planificación ${client.planNumber}`,
    assignedDate: new Date().toISOString().split('T')[0],
    status: 'en_progreso',
    days: JSON.parse(JSON.stringify(currentDays)).map((d: RoutineDay) => ({
      ...d,
      dni: client.dni,
    })),
    cover: loadPlanCover(client),
    updatedAt: new Date().toISOString(),
  };
  map[client.dni] = [seedRecord];
  writePlanHistoryMap(map);
  return [seedRecord];
}

export function savePlanRecord(record: SavedPlanRecord, makeActive: boolean): SavedPlanRecord[] {
  const map = readPlanHistoryMap();
  const current = map[record.dni] || [];
  const idx = current.findIndex((p) => p.id === record.id);
  let next: SavedPlanRecord[];
  const stamped: SavedPlanRecord = {
    ...record,
    status: makeActive ? 'en_progreso' : record.status,
    updatedAt: new Date().toISOString(),
  };

  if (idx >= 0) {
    next = current.map((p) => (p.id === record.id ? stamped : p));
  } else {
    next = [stamped, ...current];
  }

  if (makeActive) {
    next = next.map((p) => ({
      ...p,
      status: p.id === stamped.id ? 'en_progreso' : 'archivada',
    }));
    saveLocalRoutinesForClient(stamped.dni, stamped.days);
    savePlanCover(stamped.dni, stamped.cover);
  }

  map[record.dni] = next;
  writePlanHistoryMap(map);
  return next;
}

export function activatePlanForClient(dni: string, planId: string): SavedPlanRecord[] {
  const map = readPlanHistoryMap();
  const current = map[dni] || [];
  const target = current.find((p) => p.id === planId);
  if (!target) return current;

  const next: SavedPlanRecord[] = current.map((p) => ({
    ...p,
    status: p.id === planId ? 'en_progreso' : 'archivada',
  }));
  map[dni] = next;
  writePlanHistoryMap(map);
  saveLocalRoutinesForClient(dni, target.days);
  savePlanCover(dni, target.cover);
  return next;
}

export function deletePlanFromHistory(dni: string, planId: string): SavedPlanRecord[] {
  const map = readPlanHistoryMap();
  const current = map[dni] || [];
  const target = current.find((p) => p.id === planId);
  if (!target || target.status === 'en_progreso') return current;
  const next = current.filter((p) => p.id !== planId);
  map[dni] = next;
  writePlanHistoryMap(map);
  return next;
}

// ---------- Base Template Folders ----------

function buildDefaultTemplateFolders(): TemplateFolder[] {
  const seedClient = SEED_CLIENTS[0];
  const baseDays = SEED_ROUTINES['40123456'] || [];
  const baseCover = buildDefaultCover(seedClient);
  const cloneDays = (label: string, dni = 'template'): RoutineDay[] =>
    JSON.parse(JSON.stringify(baseDays)).map((d: RoutineDay) => ({
      ...d,
      dni,
      planLabel: label,
    }));

  const m1: BaseTemplatePlan = {
    id: 'tpl_fb_m1',
    name: 'Mes 1 · Adaptación y Patrones Base',
    monthLabel: 'Mes 1',
    days: cloneDays('PLANIFICACIÓN 1 - ADAPTACIÓN'),
    cover: {
      ...baseCover,
      programNumber: '1',
      stageLabel: 'BASES DEL MOVIMIENTO – ADAPTACIÓN ANATÓMICA',
    },
  };
  const m2: BaseTemplatePlan = {
    id: 'tpl_fb_m2',
    name: 'Mes 2 · Construcción de Fuerza',
    monthLabel: 'Mes 2',
    days: cloneDays('PLANIFICACIÓN 2 - FUERZA'),
    cover: {
      ...baseCover,
      programNumber: '2',
      stageLabel: 'BASES DEL MOVIMIENTO – CONSTRUCCIÓN PATRONES BASE + CARGA',
    },
  };
  const m3: BaseTemplatePlan = {
    id: 'tpl_fb_m3',
    name: 'Mes 3 · Progresión e Intensificación',
    monthLabel: 'Mes 3',
    days: cloneDays('PLANIFICACIÓN 3 - PROGRESIÓN'),
    cover: {
      ...baseCover,
      programNumber: '3',
      stageLabel: 'DESARROLLO DE FUERZA – INTENSIFICACIÓN RIR 1-2',
    },
  };

  return [
    {
      id: 'folder_fuerza_3m',
      name: 'Fuerza Base · Programa 3 Meses',
      description: 'Secuencia progresiva de 3 meses para semipersonalizado (Días A, B y C).',
      templates: [m1, m2, m3],
    },
    {
      id: 'folder_funcional_control',
      name: 'Funcional y Control Motor',
      description: 'Bloques dinámicos orientados a movilidad, core y resistencia muscular.',
      templates: [
        {
          id: 'tpl_func_m1',
          name: 'Mes 1 · Circuito Base Funcional',
          monthLabel: 'Mes 1',
          days: cloneDays('FUNCIONAL 1 - CONTROL MOTOR'),
          cover: {
            ...baseCover,
            programNumber: '1',
            stageLabel: 'CONTROL MOTOR Y CAPACIDAD DE TRABAJO',
          },
        },
      ],
    },
  ];
}

export function loadTemplateFolders(): TemplateFolder[] {
  try {
    const raw = localStorage.getItem(TEMPLATE_FOLDERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed as TemplateFolder[];
    }
  } catch {
    // Fallback
  }
  const defaults = buildDefaultTemplateFolders();
  saveTemplateFolders(defaults);
  return defaults;
}

export function saveTemplateFolders(folders: TemplateFolder[]): void {
  try {
    localStorage.setItem(TEMPLATE_FOLDERS_KEY, JSON.stringify(folders));
  } catch {
    // Ignore
  }
}

// ---------- Client Phones (Local) ----------

export function loadClientPhones(): Record<string, string> {
  const map: Record<string, string> = {};
  for (const c of SEED_CONTACTS) {
    if (c.phone) map[c.dni] = c.phone;
  }
  try {
    const raw = localStorage.getItem(PHONES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, string>;
      return { ...map, ...parsed };
    }
  } catch {
    // Ignore
  }
  return map;
}

export function saveClientPhone(dni: string, phone: string): void {
  const current = loadClientPhones();
  current[dni] = phone.trim();
  try {
    localStorage.setItem(PHONES_KEY, JSON.stringify(current));
  } catch {
    // Ignore
  }
}

// ---------- Excel-style Monthly Cashflow & Dues Ledger ----------

export function mapCashflowStatusToPaymentStatus(status: CashflowStatus): PaymentStatus {
  if (status === 'PAGO') return 'al_dia';
  if (status === 'DEBE') return 'vencido';
  return 'por_vencer';
}

function mapPaymentStatusToCashflow(status: PaymentStatus): CashflowStatus {
  if (status === 'al_dia') return 'PAGO';
  if (status === 'vencido') return 'DEBE';
  return 'SUSPENDE';
}

function getPreviousMonthKey(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  let y = parseInt(yStr || '2026', 10);
  let m = parseInt(mStr || '12', 10);
  m -= 1;
  if (m <= 0) {
    m = 12;
    y -= 1;
  }
  return `${y}-${String(m).padStart(2, '0')}`;
}

function shouldAutoMarkDebe(monthKey: string, dueDay: number, referenceDate = new Date()): boolean {
  const [yStr, mStr] = monthKey.split('-');
  const y = parseInt(yStr || '2026', 10);
  const m = parseInt(mStr || '12', 10);
  const currY = referenceDate.getFullYear();
  const currM = referenceDate.getMonth() + 1;
  const currD = referenceDate.getDate();

  if (y < currY) return true;
  if (y > currY) return false;
  if (m < currM) return true;
  if (m > currM) return false;
  return currD >= Math.max(1, Math.min(31, dueDay || 10));
}

export function loadMonthlyLedger(
  monthKey: string,
  monthLabel: string,
  clients: ClientProfile[],
): MonthlyLedger {
  const phones = loadClientPhones();
  let stored: MonthlyLedger | null = null;
  let prevStored: MonthlyLedger | null = null;

  try {
    const raw = localStorage.getItem(`${LEDGER_PREFIX}${monthKey}`);
    if (raw) stored = JSON.parse(raw) as MonthlyLedger;
  } catch {
    stored = null;
  }

  try {
    const prevRaw = localStorage.getItem(`${LEDGER_PREFIX}${getPreviousMonthKey(monthKey)}`);
    if (prevRaw) prevStored = JSON.parse(prevRaw) as MonthlyLedger;
  } catch {
    prevStored = null;
  }

  const entries: Record<string, MonthlyLedgerEntry> = {};
  for (const c of clients) {
    const existing = stored?.entries?.[c.dni];
    const prevEntry = prevStored?.entries?.[c.dni];
    const dueDay = c.dueDay || existing?.dueDay || prevEntry?.dueDay || 10;
    const isDueNow = shouldAutoMarkDebe(monthKey, dueDay);

    if (existing) {
      let nextStatus: CashflowStatus = existing.status;
      // Automatically switch to DEBE once due day arrives unless coach manually set status for this month
      if (!existing.manuallySet) {
        if (isDueNow) {
          nextStatus = 'DEBE';
        } else if (existing.status === 'DEBE' && !existing.cashAmount && !existing.transferAmount) {
          nextStatus = 'PENDIENTE';
        }
      }
      entries[c.dni] = {
        ...existing,
        clientName: c.fullName,
        phone: phones[c.dni] ?? existing.phone ?? '',
        dueDay,
        status: nextStatus,
      };
    } else if (prevEntry) {
      // Duplicate previous month's roster cleanly in 0 for the new month
      const autoStatus: CashflowStatus = isDueNow ? 'DEBE' : 'PENDIENTE';
      entries[c.dni] = {
        dni: c.dni,
        clientName: c.fullName,
        phone: phones[c.dni] ?? prevEntry.phone ?? '',
        dueDay,
        status: autoStatus,
        cashAmount: 0,
        transferAmount: 0,
        observations: '',
        modality: prevEntry.modality || 'Semipersonalizado 3x',
        reminderSent: false,
        manuallySet: false,
      };
    } else {
      const initialManual = Boolean(stored && c.paymentStatus === 'al_dia');
      const autoStatus: CashflowStatus = isDueNow
        ? 'DEBE'
        : mapPaymentStatusToCashflow(c.paymentStatus) === 'SUSPENDE'
        ? 'SUSPENDE'
        : 'PENDIENTE';
      entries[c.dni] = {
        dni: c.dni,
        clientName: c.fullName,
        phone: phones[c.dni] || '',
        dueDay,
        status: initialManual ? 'PAGO' : autoStatus,
        cashAmount: 0,
        transferAmount: 0,
        observations: '',
        modality: c.planName.toLowerCase().includes('funcional')
          ? 'Funcional grupal'
          : 'Semipersonalizado 3x',
        reminderSent: false,
        manuallySet: initialManual,
      };
    }
  }

  return {
    monthKey,
    monthLabel,
    entries,
    expenses: stored?.expenses || [],
    updatedAt: stored?.updatedAt,
  };
}

export function saveMonthlyLedger(ledger: MonthlyLedger): void {
  try {
    localStorage.setItem(
      `${LEDGER_PREFIX}${ledger.monthKey}`,
      JSON.stringify({ ...ledger, updatedAt: new Date().toISOString() }),
    );
  } catch {
    // Ignore
  }
}

// ---------- Coach Evaluations (Salto CMJ, RM, Mobility, etc.) ----------

const EVALUATIONS_PREFIX = 'rtc_evaluations_v1_';

export const EVALUATION_PRESETS: { name: string; unit: string; category: string }[] = [
  { name: 'Salto CMJ', unit: 'cm', category: 'Potencia' },
  { name: 'Salto Abalakov', unit: 'cm', category: 'Potencia' },
  { name: 'Squat Jump (SJ)', unit: 'cm', category: 'Potencia' },
  { name: 'Drop Jump (RSI)', unit: 'idx', category: 'Reactividad' },
  { name: 'Hip Thrust RM', unit: 'kg', category: 'Fuerza' },
  { name: 'Sentadilla RM', unit: 'kg', category: 'Fuerza' },
  { name: 'Press Banca RM', unit: 'kg', category: 'Fuerza' },
  { name: 'Peso Muerto RM', unit: 'kg', category: 'Fuerza' },
  { name: 'Velocidad 10m', unit: 's', category: 'Velocidad' },
  { name: 'Fuerza Grip', unit: 'kg', category: 'Fuerza' },
  { name: 'Movilidad Tobillo (KTW)', unit: 'cm', category: 'Movilidad' },
];

const SEED_EVALUATIONS: Record<string, EvaluationRecord[]> = {
  '40123456': [
    {
      id: 'ev_cmj_1',
      dni: '40123456',
      testName: 'Salto CMJ',
      unit: 'cm',
      value: 29.4,
      date: '2026-09-04',
      notes: 'Evaluación inicial sin brazos',
    },
    {
      id: 'ev_cmj_2',
      dni: '40123456',
      testName: 'Salto CMJ',
      unit: 'cm',
      value: 31.1,
      date: '2026-10-08',
      notes: 'Mejor rigidez en aterrizaje',
    },
    {
      id: 'ev_cmj_3',
      dni: '40123456',
      testName: 'Salto CMJ',
      unit: 'cm',
      value: 32.8,
      date: '2026-11-11',
      notes: 'Post ciclo de fuerza base',
    },
    {
      id: 'ev_cmj_4',
      dni: '40123456',
      testName: 'Salto CMJ',
      unit: 'cm',
      value: 34.2,
      date: '2026-12-12',
      notes: 'Récord personal actual',
    },
    {
      id: 'ev_ht_1',
      dni: '40123456',
      testName: 'Hip Thrust RM',
      unit: 'kg',
      value: 95,
      date: '2026-09-12',
      notes: 'Pausa 1s arriba',
    },
    {
      id: 'ev_ht_2',
      dni: '40123456',
      testName: 'Hip Thrust RM',
      unit: 'kg',
      value: 112,
      date: '2026-11-15',
      notes: 'Técnica limpia RIR 1',
    },
  ],
  '38456789': [
    {
      id: 'ev_cmj_m1',
      dni: '38456789',
      testName: 'Salto CMJ',
      unit: 'cm',
      value: 37.5,
      date: '2026-09-10',
      notes: 'Inicio de pretemporada',
    },
    {
      id: 'ev_cmj_m2',
      dni: '38456789',
      testName: 'Salto CMJ',
      unit: 'cm',
      value: 39.2,
      date: '2026-10-18',
      notes: 'Mejor fase excéntrica',
    },
    {
      id: 'ev_cmj_m3',
      dni: '38456789',
      testName: 'Salto CMJ',
      unit: 'cm',
      value: 41.0,
      date: '2026-12-03',
      notes: 'Excelente proyección vertical',
    },
  ],
};

export function loadClientEvaluations(dni: string): EvaluationRecord[] {
  try {
    const raw = localStorage.getItem(`${EVALUATIONS_PREFIX}${dni}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as EvaluationRecord[];
    }
  } catch {
    // Fallback
  }
  return [...(SEED_EVALUATIONS[dni] || [])];
}

export function saveClientEvaluations(dni: string, records: EvaluationRecord[]): void {
  try {
    localStorage.setItem(`${EVALUATIONS_PREFIX}${dni}`, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors
  }
}



