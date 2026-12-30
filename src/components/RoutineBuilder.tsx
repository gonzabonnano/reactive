import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  Calendar,
  Check,
  ClipboardPenLine,
  Copy,
  FilePlus2,
  FileText,
  FolderOpen,
  Link2,
  List,
  Play,
  Plus,
  Printer,
  Save,
  Search,
  Table2,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { isProvisoryDni } from '../data/decemberRosterImport';
import { BLOCK_COLORS, SEED_ROUTINES } from '../data/seedData';
import { buildDefaultCover, cloneRoutineDaysFresh } from '../lib/adminStore';
import {
  activateClientPlanInD1,
  clearClientWeightLogs,
  deleteClientPlanInD1,
  fetchClientPlansFromD1,
  lookupClientByDni,
  saveClientPlanToD1,
  saveClientRoutineDaysToD1,
} from '../lib/gymService';
import { formatDateEs } from '../lib/utils';
import {
  BlockColorKey,
  CatalogExercise,
  ClientProfile,
  ExerciseItem,
  LinkedExerciseRef,
  PlanCoverSheet,
  PrepExerciseRef,
  RoutineBlock,
  RoutineDay,
  SavedPlanRecord,
  TemplateFolder,
  WeekPrescription,
} from '../types';
import { CatalogPickerModal } from './CatalogPickerModal';
import { ExerciseCatalog } from './ExerciseCatalog';
import { PlanPdfPrintModal } from './RoutineSheet';
import { TemplatesManager } from './TemplatesManager';
import { VideoPreviewModal } from './VideoPreviewModal';

type PlannerTab = 'alumno' | 'plantillas' | 'catalogo';

interface RoutineBuilderProps {
  clients: ClientProfile[];
  catalog: CatalogExercise[];
  onChangeCatalog: (next: CatalogExercise[]) => void;
  folders: TemplateFolder[];
  onChangeFolders: (next: TemplateFolder[]) => void;
  onSaveRoutineDays: (dni: string, days: RoutineDay[], resetWeights?: boolean) => Promise<void>;
  onAssignedFromTemplates: (dni: string, message: string) => void;
  onPreviewClient: (dni: string) => void;
  initialClientDni?: string;
  hideCatalogTab?: boolean;
}

const DEFAULT_WEEKS: WeekPrescription[] = [
  { weekLabel: 'SEMANA 1', sets: '3', reps: '10', rest: "1'", rirOrPct: '2' },
  { weekLabel: 'SEMANA 2', sets: '3', reps: '10', rest: "1'", rirOrPct: '2' },
  { weekLabel: 'SEMANA 3', sets: '3', reps: '10', rest: "1'", rirOrPct: '1' },
  { weekLabel: 'SEMANA 4', sets: '3', reps: '10', rest: "1'", rirOrPct: '2' },
];

function createEmptyDay(
  dni: string,
  fullName: string,
  dayCode: string,
  order: number,
): RoutineDay {
  return {
    id: `day_${dni}_${dayCode}`,
    dni,
    dayCode,
    title: `DÍA "${dayCode}"`,
    focus: 'Entrenamiento general de fuerza',
    order,
    planLabel: `PLANIFICACIÓN - ${fullName.toUpperCase()}`,
    blocks: [
      {
        id: `blk_${dayCode}_B1_${Date.now().toString().slice(-3)}`,
        code: 'B1',
        label: 'B1',
        colorHex: BLOCK_COLORS.B1,
        exercises: [],
      },
    ],
  };
}

function cloneExerciseFromCatalog(cat: CatalogExercise, code: string): ExerciseItem {
  return {
    id: `${cat.id}_${Date.now().toString().slice(-3)}`,
    code,
    categoryLabel: cat.defaultCategory || 'Fuerza base',
    name: cat.name,
    coachCue: cat.defaultCoachCue || '',
    metricHeader: 'RIR*',
    visualId: cat.visualId,
    youtubeVideoId: cat.youtubeVideoId,
    youtubeTitle: cat.youtubeTitle,
    youtubeSearchQuery: cat.youtubeSearchQuery,
    tempo: cat.tempo,
    targetMuscles: [...cat.targetMuscles],
    steps: [...cat.steps],
    commonMistakes: [...cat.commonMistakes],
    weeks: DEFAULT_WEEKS.map((w) => ({ ...w })),
  };
}

function renumberDayExercises(day: RoutineDay): RoutineDay {
  let seq = 1;
  return {
    ...day,
    blocks: day.blocks.map((block) => ({
      ...block,
      exercises: block.exercises.map((ex) => ({
        ...ex,
        code: String(seq++).padStart(2, '0'),
      })),
    })),
  };
}

function isListModeBlock(block: RoutineBlock): boolean {
  if (block.layoutMode === 'list') return true;
  if (block.layoutMode === 'table') return false;
  return block.code === 'B3';
}

type PickerContext =
  | { type: 'add-to-block'; blockId: string }
  | { type: 'replace-in-block'; blockId: string; exId: string }
  | { type: 'link-to-exercise'; blockId: string; exId: string }
  | { type: 'add-prep-mobility' }
  | { type: 'add-prep-activator' };

const PLANNER_TAB_KEY = 'rtc_coach_planner_tab_v1';
const PLANNER_CLIENT_KEY = 'rtc_coach_planner_client_v1';

function loadSavedPlannerTab(): PlannerTab {
  try {
    const val = sessionStorage.getItem(PLANNER_TAB_KEY);
    if (val === 'alumno' || val === 'plantillas' || val === 'catalogo') return val;
  } catch {
    // Ignore storage errors
  }
  return 'alumno';
}

function loadSavedPlannerClient(): string {
  try {
    return sessionStorage.getItem(PLANNER_CLIENT_KEY) || '';
  } catch {
    return '';
  }
}

export const RoutineBuilder: React.FC<RoutineBuilderProps> = ({
  clients,
  catalog,
  onChangeCatalog,
  folders,
  onChangeFolders,
  onSaveRoutineDays,
  onAssignedFromTemplates,
  onPreviewClient,
  initialClientDni,
  hideCatalogTab = false,
}) => {
  const [plannerTab, setPlannerTab] = useState<PlannerTab>(() => {
    const saved = loadSavedPlannerTab();
    if (hideCatalogTab && saved === 'catalogo') return 'alumno';
    return saved;
  });
  const [selectedDni, setSelectedDni] = useState<string>(
    () => initialClientDni || loadSavedPlannerClient() || clients[0]?.dni || '',
  );
  const [history, setHistory] = useState<SavedPlanRecord[]>([]);

  useEffect(() => {
    if (initialClientDni) {
      setSelectedDni(initialClientDni);
      setPlannerTab('alumno');
    }
  }, [initialClientDni]);

  useEffect(() => {
    if (hideCatalogTab && plannerTab === 'catalogo') {
      setPlannerTab('alumno');
    }
  }, [hideCatalogTab, plannerTab]);

  useEffect(() => {
    try {
      sessionStorage.setItem(PLANNER_TAB_KEY, plannerTab);
    } catch {
      // Ignore
    }
  }, [plannerTab]);

  useEffect(() => {
    if (!selectedDni) return;
    try {
      sessionStorage.setItem(PLANNER_CLIENT_KEY, selectedDni);
    } catch {
      // Ignore
    }
  }, [selectedDni]);

  // Active editor state (null = viewing student's history)
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [planName, setPlanName] = useState('');
  const [assignedDate, setAssignedDate] = useState(new Date().toISOString().split('T')[0]);
  const [draftDays, setDraftDays] = useState<RoutineDay[]>([]);
  const [coverDraft, setCoverDraft] = useState<PlanCoverSheet | null>(null);
  const [editorTab, setEditorTab] = useState<'cover' | 'day'>('day');
  const [activeDayIdx, setActiveDayIdx] = useState(0);
  const [makeActiveOnSave, setMakeActiveOnSave] = useState(true);
  const [isNewOrDuplicatePlan, setIsNewOrDuplicatePlan] = useState(false);

  // Modals
  const [pickerCtx, setPickerCtx] = useState<PickerContext | null>(null);
  const [previewVideo, setPreviewVideo] = useState<{
    title: string;
    category?: string;
    youtubeVideoId?: string;
    youtubeSearchQuery?: string;
    cue?: string;
    steps?: string[];
  } | null>(null);
  const [assignModalPlan, setAssignModalPlan] = useState<SavedPlanRecord | null>(null);
  const [assignTargetDni, setAssignTargetDni] = useState('');
  const [printingPlan, setPrintingPlan] = useState<{
    client: ClientProfile;
    title: string;
    days: RoutineDay[];
    cover: PlanCoverSheet;
    initialScope?: string;
  } | null>(null);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const selectedClient = useMemo(
    () => clients.find((c) => c.dni === selectedDni) || clients[0],
    [clients, selectedDni],
  );

  const selectedClientDni = selectedClient?.dni || '';

  useEffect(() => {
    if (!selectedClient) return;
    let cancelled = false;
    setHistory([]);
    setEditingPlanId(null);
    setDraftDays([]);
    setCoverDraft(null);

    void (async () => {
      const remotePlans = await fetchClientPlansFromD1(selectedClient.dni);
      if (cancelled) return;
      if (remotePlans && remotePlans.length > 0) {
        setHistory(remotePlans);
        return;
      }
      const bundle = await lookupClientByDni(selectedClient.dni);
      if (cancelled || !bundle) return;
      if (bundle.plans && bundle.plans.length > 0) {
        setHistory(bundle.plans);
      } else if (bundle.routines.length > 0) {
        const syncedRecord: SavedPlanRecord = {
          id: `plan_${selectedClient.dni}_init`,
          dni: selectedClient.dni,
          name: bundle.client.planName || `Planificación ${bundle.client.planNumber}`,
          assignedDate: new Date().toISOString().split('T')[0],
          status: 'en_progreso',
          days: bundle.routines,
          cover: bundle.cover || buildDefaultCover(selectedClient),
        };
        if (bundle.mode === 'cloud') {
          const saved = await saveClientPlanToD1(
            selectedClient.dni,
            syncedRecord,
            true,
            selectedClient,
          ).catch(() => null);
          if (!cancelled) {
            setHistory(saved && saved.length > 0 ? saved : [syncedRecord]);
          }
        } else {
          setHistory([syncedRecord]);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedClientDni]);

  const openEditorForPlan = (plan: SavedPlanRecord, duplicateAsNew = false) => {
    if (!selectedClient) return;
    const today = new Date().toISOString().split('T')[0];
    setEditingPlanId(duplicateAsNew ? `plan_${selectedClient.dni}_${Date.now().toString(36)}` : plan.id);
    setIsNewOrDuplicatePlan(duplicateAsNew);
    setPlanName(duplicateAsNew ? `${plan.name} (Copia)` : plan.name);
    setAssignedDate(duplicateAsNew ? today : plan.assignedDate);
    setDraftDays(
      duplicateAsNew
        ? cloneRoutineDaysFresh(plan.days, selectedClient.dni)
        : JSON.parse(JSON.stringify(plan.days)),
    );
    setCoverDraft(JSON.parse(JSON.stringify(plan.cover)));
    setMakeActiveOnSave(duplicateAsNew ? true : plan.status === 'en_progreso');
    setActiveDayIdx(0);
    setEditorTab('day');
    setFeedback(null);
  };

  const handleStartNewPlan = () => {
    if (!selectedClient) return;
    const today = new Date().toISOString().split('T')[0];
    const nextNum = history.length + 1;
    setEditingPlanId(`plan_${selectedClient.dni}_${Date.now().toString(36)}`);
    setIsNewOrDuplicatePlan(true);
    setPlanName(`Planificación ${nextNum} · ${selectedClient.fullName}`);
    setAssignedDate(today);
    setDraftDays([createEmptyDay(selectedClient.dni, selectedClient.fullName, 'A', 1)]);
    setCoverDraft(buildDefaultCover(selectedClient));
    setMakeActiveOnSave(true);
    setActiveDayIdx(0);
    setEditorTab('cover');
    setFeedback(null);
  };

  const duplicatePlanToHistory = async (source: SavedPlanRecord) => {
    if (!selectedClient) return;
    const today = new Date().toISOString().split('T')[0];
    const baseName = source.name.replace(/\s*\(Copia(?:\s+\d+)?\)\s*$/i, '').trim() || source.name;
    const existingNames = new Set(history.map((p) => p.name.trim().toLowerCase()));
    let copyName = `${baseName} (Copia)`;
    let counter = 2;
    while (existingNames.has(copyName.toLowerCase())) {
      copyName = `${baseName} (Copia ${counter})`;
      counter += 1;
    }

    const freshDays = cloneRoutineDaysFresh(source.days, selectedClient.dni);
    const cloned: SavedPlanRecord = {
      id: `plan_${selectedClient.dni}_${Date.now().toString(36)}`,
      dni: selectedClient.dni,
      name: copyName,
      assignedDate: today,
      status: 'archivada',
      isCopy: true,
      days: freshDays,
      cover: { ...JSON.parse(JSON.stringify(source.cover)), dni: selectedClient.dni },
    };

    setEditingPlanId(null);
    try {
      const remote = await saveClientPlanToD1(selectedClient.dni, cloned, false, selectedClient);
      setHistory((prev) => remote ?? [...prev, cloned]);
      setFeedback(`"${copyName}" duplicada y guardada en D1 con la etiqueta Copia.`);
    } catch (error) {
      setFeedback(
        error instanceof Error
          ? error.message.slice(0, 140)
          : `"${copyName}" no se pudo duplicar en D1.`,
      );
    }
  };

  const handleDuplicateLatest = () => {
    const active = history.find((p) => p.status === 'en_progreso') || history[0];
    if (active) {
      void duplicatePlanToHistory(active);
      return;
    }
    if (!selectedClient) return;
    const seedDays = SEED_ROUTINES[selectedClient.dni] || SEED_ROUTINES['40123456'] || [];
    void duplicatePlanToHistory({
      id: `plan_${selectedClient.dni}_new`,
      dni: selectedClient.dni,
      name: `Planificación ${selectedClient.planNumber}`,
      assignedDate: new Date().toISOString().split('T')[0],
      status: 'archivada',
      days: JSON.parse(JSON.stringify(seedDays)),
      cover: buildDefaultCover(selectedClient),
    });
  };

  const handleActivateHistoryPlan = async (plan: SavedPlanRecord) => {
    if (!selectedClient) return;
    try {
      const remote = await activateClientPlanInD1(selectedClient.dni, plan.id, true);
      setHistory((prev) =>
        remote ??
        prev.map((p) => ({
          ...p,
          status: p.id === plan.id ? 'en_progreso' : 'archivada',
        })),
      );
      await onSaveRoutineDays(selectedClient.dni, plan.days, true);
      await clearClientWeightLogs(selectedClient.dni);
      setFeedback(`"${plan.name}" ahora está EN PROGRESO en D1 para ${selectedClient.fullName} con pesos limpios.`);
    } catch (error) {
      setFeedback(
        error instanceof Error ? error.message.slice(0, 140) : 'Error al activar planificación en D1.',
      );
    }
  };

  const handleDeleteHistoryPlan = async (plan: SavedPlanRecord) => {
    if (!selectedClient) return;
    if (plan.status === 'en_progreso') {
      setFeedback('No se puede eliminar la planificación que está EN PROGRESO.');
      return;
    }
    try {
      const remote = await deleteClientPlanInD1(selectedClient.dni, plan.id);
      setHistory((prev) => remote ?? prev.filter((p) => p.id !== plan.id));
      setFeedback(`"${plan.name}" eliminada del historial en D1.`);
    } catch (error) {
      setFeedback(
        error instanceof Error ? error.message.slice(0, 140) : 'Error al eliminar planificación en D1.',
      );
    }
  };

  const handleConfirmAssignToOther = async () => {
    if (!assignModalPlan) return;
    const target = clients.find((c) => c.dni === assignTargetDni);
    if (!target) {
      setFeedback('Solo podés asignar rutinas a alumnos cargados en el sistema.');
      return;
    }
    const today = new Date().toISOString().split('T')[0];
    const clonedDays: RoutineDay[] = cloneRoutineDaysFresh(
      assignModalPlan.days,
      target.dni,
      `${assignModalPlan.name.toUpperCase()} - ${target.fullName.toUpperCase()}`,
    );
    const clonedCover: PlanCoverSheet = {
      ...JSON.parse(JSON.stringify(assignModalPlan.cover)),
      dni: target.dni,
    };
    const record: SavedPlanRecord = {
      id: `plan_${target.dni}_${Date.now().toString(36)}`,
      dni: target.dni,
      name: assignModalPlan.name,
      assignedDate: today,
      status: 'en_progreso',
      days: clonedDays,
      cover: clonedCover,
    };
    try {
      const remotePlans = await saveClientPlanToD1(target.dni, record, true, target, true);
      await saveClientRoutineDaysToD1(target.dni, clonedDays, target, true);
      await clearClientWeightLogs(target.dni);
      await onSaveRoutineDays(target.dni, clonedDays, true);
      if (target.dni === selectedClient?.dni) {
        if (remotePlans) {
          setHistory(remotePlans);
        } else {
          const fresh = await fetchClientPlansFromD1(target.dni);
          if (fresh) setHistory(fresh);
        }
      }
      setAssignModalPlan(null);
      setFeedback(
        `"${assignModalPlan.name}" asignada a ${target.fullName} y guardada EN PROGRESO en D1 con semanas limpias.`,
      );
    } catch (error) {
      setAssignModalPlan(null);
      setFeedback(
        error instanceof Error ? error.message.slice(0, 140) : 'Error al asignar planificación en D1.',
      );
    }
  };

  const activeDay = draftDays[activeDayIdx];

  const updateActiveDay = (updater: (day: RoutineDay) => RoutineDay) => {
    setDraftDays((prev) => prev.map((d, i) => (i === activeDayIdx ? updater(d) : d)));
  };

  const handleAddDay = () => {
    if (!selectedClient) return;
    const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
    const used = new Set(draftDays.map((d) => d.dayCode));
    const nextLetter = letters.find((l) => !used.has(l)) || `D${draftDays.length + 1}`;
    const newDay = createEmptyDay(
      selectedClient.dni,
      selectedClient.fullName,
      nextLetter,
      draftDays.length + 1,
    );
    setDraftDays((prev) => [...prev, newDay]);
    setActiveDayIdx(draftDays.length);
  };

  const handleRemoveDay = (idx: number) => {
    if (draftDays.length <= 1) return;
    setDraftDays((prev) => prev.filter((_, i) => i !== idx));
    setActiveDayIdx((curr) => Math.max(0, curr >= idx ? curr - 1 : curr));
  };

  const handleAddBlock = (blockCode: BlockColorKey) => {
    const blockOrder: BlockColorKey[] = ['B1', 'B2', 'B3', 'B4'];
    const targetRank = blockOrder.indexOf(blockCode);

    updateActiveDay((day) => {
      const newBlock: RoutineBlock = {
        id: `blk_${day.dayCode}_${blockCode}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        code: blockCode,
        label: blockCode,
        colorHex: BLOCK_COLORS[blockCode],
        layoutMode: blockCode === 'B3' ? 'list' : 'table',
        exercises: [],
      };

      // Insert right after the last block of the same group (B1, B2, B3, B4)
      let lastSameIdx = -1;
      for (let i = day.blocks.length - 1; i >= 0; i -= 1) {
        if (day.blocks[i].code.toUpperCase() === blockCode) {
          lastSameIdx = i;
          break;
        }
      }

      let insertIdx = day.blocks.length;
      if (lastSameIdx !== -1) {
        insertIdx = lastSameIdx + 1;
      } else {
        // No block of this code yet: place right after the last lower-ranked block (B1 < B2 < B3 < B4)
        let lastEarlierIdx = -1;
        let hasHigherRanked = false;
        for (let i = 0; i < day.blocks.length; i += 1) {
          const rank = blockOrder.indexOf(day.blocks[i].code.toUpperCase() as BlockColorKey);
          if (rank !== -1 && rank < targetRank) {
            lastEarlierIdx = i;
          } else if (rank !== -1 && rank > targetRank) {
            hasHigherRanked = true;
          }
        }
        if (lastEarlierIdx !== -1) {
          insertIdx = lastEarlierIdx + 1;
        } else if (hasHigherRanked) {
          insertIdx = 0;
        }
      }

      const nextBlocks = [...day.blocks];
      nextBlocks.splice(insertIdx, 0, newBlock);

      return {
        ...day,
        blocks: nextBlocks,
      };
    });
  };

  const handleCatalogPick = (cat: CatalogExercise) => {
    if (!pickerCtx) return;

    if (pickerCtx.type === 'add-to-block') {
      updateActiveDay((day) => {
        const newEx = cloneExerciseFromCatalog(cat, '01');
        return renumberDayExercises({
          ...day,
          blocks: day.blocks.map((b) =>
            b.id === pickerCtx.blockId ? { ...b, exercises: [...b.exercises, newEx] } : b,
          ),
        });
      });
      return;
    }

    if (pickerCtx.type === 'replace-in-block') {
      updateActiveDay((day) => ({
        ...day,
        blocks: day.blocks.map((b) =>
          b.id !== pickerCtx.blockId
            ? b
            : {
                ...b,
                exercises: b.exercises.map((ex) =>
                  ex.id !== pickerCtx.exId
                    ? ex
                    : {
                        ...ex,
                        name: cat.name,
                        categoryLabel: cat.defaultCategory || ex.categoryLabel,
                        coachCue: cat.defaultCoachCue || ex.coachCue,
                        visualId: cat.visualId,
                        youtubeVideoId: cat.youtubeVideoId,
                        youtubeTitle: cat.youtubeTitle,
                        youtubeSearchQuery: cat.youtubeSearchQuery,
                        tempo: cat.tempo,
                        targetMuscles: [...cat.targetMuscles],
                        steps: [...cat.steps],
                        commonMistakes: [...cat.commonMistakes],
                      },
                ),
              },
        ),
      }));
      return;
    }

    if (pickerCtx.type === 'link-to-exercise') {
      const linked: LinkedExerciseRef = {
        id: `lnk_${cat.id}_${Date.now().toString().slice(-4)}`,
        name: cat.name,
        dose: '',
        youtubeVideoId: cat.youtubeVideoId,
        youtubeTitle: cat.youtubeTitle,
        youtubeSearchQuery: cat.youtubeSearchQuery,
        coachCue: cat.defaultCoachCue,
        steps: [...cat.steps],
      };
      updateActiveDay((day) => ({
        ...day,
        blocks: day.blocks.map((b) =>
          b.id !== pickerCtx.blockId
            ? b
            : {
                ...b,
                exercises: b.exercises.map((ex) =>
                  ex.id !== pickerCtx.exId
                    ? ex
                    : {
                        ...ex,
                        linkedExercises: [...(ex.linkedExercises || []), linked],
                      },
                ),
              },
        ),
      }));
      return;
    }

    if (pickerCtx.type === 'add-prep-mobility' && coverDraft) {
      const nextNum = coverDraft.prepMobilityItems.length + 1;
      const label = `${nextNum}- ${cat.name}`;
      const entry: PrepExerciseRef = {
        label,
        catalogId: cat.id,
        youtubeVideoId: cat.youtubeVideoId,
        youtubeSearchQuery: cat.youtubeSearchQuery,
      };
      setCoverDraft({
        ...coverDraft,
        prepMobilityItems: [...coverDraft.prepMobilityItems, label],
        prepMobilityEntries: [...(coverDraft.prepMobilityEntries || []), entry],
      });
      return;
    }

    if (pickerCtx.type === 'add-prep-activator' && coverDraft) {
      const nextNum = coverDraft.prepActivatorItems.length + 1;
      const label = `${nextNum}- ${cat.name}`;
      const entry: PrepExerciseRef = {
        label,
        catalogId: cat.id,
        youtubeVideoId: cat.youtubeVideoId,
        youtubeSearchQuery: cat.youtubeSearchQuery,
      };
      setCoverDraft({
        ...coverDraft,
        prepActivatorItems: [...coverDraft.prepActivatorItems, label],
        prepActivatorEntries: [...(coverDraft.prepActivatorEntries || []), entry],
      });
    }
  };

  const moveExerciseInBlock = (blockId: string, exIdx: number, dir: 'up' | 'down') => {
    updateActiveDay((day) => {
      const targetIdx = dir === 'up' ? exIdx - 1 : exIdx + 1;
      const nextBlocks = day.blocks.map((b) => {
        if (b.id !== blockId) return b;
        if (targetIdx < 0 || targetIdx >= b.exercises.length) return b;
        const copy = [...b.exercises];
        const tmp = copy[exIdx];
        copy[exIdx] = copy[targetIdx];
        copy[targetIdx] = tmp;
        return { ...b, exercises: copy };
      });
      return renumberDayExercises({ ...day, blocks: nextBlocks });
    });
  };

  const moveBlock = (blockIdx: number, dir: 'up' | 'down') => {
    updateActiveDay((day) => {
      const targetIdx = dir === 'up' ? blockIdx - 1 : blockIdx + 1;
      if (targetIdx < 0 || targetIdx >= day.blocks.length) return day;
      const nextBlocks = [...day.blocks];
      const tmp = nextBlocks[blockIdx];
      nextBlocks[blockIdx] = nextBlocks[targetIdx];
      nextBlocks[targetIdx] = tmp;
      return renumberDayExercises({ ...day, blocks: nextBlocks });
    });
  };

  const addManualExerciseToBlock = (blockId: string) => {
    updateActiveDay((day) => {
      const manualEx: ExerciseItem = {
        id: `ex_manual_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        code: '01',
        categoryLabel: 'Auxiliar',
        name: '',
        dose: '',
        coachCue: '',
        metricHeader: 'RIR*',
        visualId: 'squat',
        targetMuscles: [],
        steps: [],
        commonMistakes: [],
        weeks: DEFAULT_WEEKS.map((w) => ({ ...w })),
      };
      return renumberDayExercises({
        ...day,
        blocks: day.blocks.map((b) =>
          b.id === blockId ? { ...b, exercises: [...b.exercises, manualEx] } : b,
        ),
      });
    });
  };

  const addManualLinkedExercise = (blockId: string, exId: string) => {
    const manualLinked: LinkedExerciseRef = {
      id: `lnk_manual_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      name: '',
      dose: '',
    };
    updateActiveDay((day) => ({
      ...day,
      blocks: day.blocks.map((b) =>
        b.id !== blockId
          ? b
          : {
              ...b,
              exercises: b.exercises.map((ex) =>
                ex.id !== exId
                  ? ex
                  : {
                      ...ex,
                      linkedExercises: [...(ex.linkedExercises || []), manualLinked],
                    },
              ),
            },
      ),
    }));
  };

  const updateLinkedExercise = (
    blockId: string,
    exId: string,
    linkedId: string,
    patch: Partial<LinkedExerciseRef>,
  ) => {
    updateActiveDay((day) => ({
      ...day,
      blocks: day.blocks.map((b) =>
        b.id !== blockId
          ? b
          : {
              ...b,
              exercises: b.exercises.map((ex) =>
                ex.id !== exId
                  ? ex
                  : {
                      ...ex,
                      linkedExercises: (ex.linkedExercises || []).map((l) =>
                        l.id === linkedId ? { ...l, ...patch } : l,
                      ),
                    },
              ),
            },
      ),
    }));
  };

  const removeLinkedExercise = (blockId: string, exId: string, linkedId: string) => {
    updateActiveDay((day) => ({
      ...day,
      blocks: day.blocks.map((b) =>
        b.id !== blockId
          ? b
          : {
              ...b,
              exercises: b.exercises.map((ex) =>
                ex.id !== exId
                  ? ex
                  : {
                      ...ex,
                      linkedExercises: (ex.linkedExercises || []).filter((l) => l.id !== linkedId),
                    },
              ),
            },
      ),
    }));
  };

  const toggleBlockLayoutMode = (block: RoutineBlock) => {
    const nextMode: 'table' | 'list' = isListModeBlock(block) ? 'table' : 'list';
    updateActiveDay((day) => ({
      ...day,
      blocks: day.blocks.map((b) =>
        b.id === block.id ? { ...b, layoutMode: nextMode } : b,
      ),
    }));
  };

  const updateExerciseField = (
    blockId: string,
    exId: string,
    patch: Partial<ExerciseItem>,
  ) => {
    updateActiveDay((day) => ({
      ...day,
      blocks: day.blocks.map((b) =>
        b.id !== blockId
          ? b
          : {
              ...b,
              exercises: b.exercises.map((ex) => (ex.id === exId ? { ...ex, ...patch } : ex)),
            },
      ),
    }));
  };

  const updateWeekRow = (
    blockId: string,
    exId: string,
    weekIdx: number,
    patch: Partial<WeekPrescription>,
  ) => {
    updateActiveDay((day) => ({
      ...day,
      blocks: day.blocks.map((b) =>
        b.id !== blockId
          ? b
          : {
              ...b,
              exercises: b.exercises.map((ex) =>
                ex.id !== exId
                  ? ex
                  : {
                      ...ex,
                      weeks: ex.weeks.map((w, i) => (i === weekIdx ? { ...w, ...patch } : w)),
                    },
              ),
            },
      ),
    }));
  };

  const handleSave = async () => {
    if (!selectedClient || !editingPlanId || !coverDraft || draftDays.length === 0) return;
    setSaving(true);
    setFeedback(null);
    try {
      const normalizedDays = draftDays.map((d, idx) =>
        renumberDayExercises({
          ...d,
          id: `day_${selectedClient.dni}_${d.dayCode}`,
          dni: selectedClient.dni,
          order: Number(d.order) || idx + 1,
        }),
      );
      const record: SavedPlanRecord = {
        id: editingPlanId,
        dni: selectedClient.dni,
        name: planName.trim() || `Planificación ${selectedClient.fullName}`,
        assignedDate,
        status: makeActiveOnSave ? 'en_progreso' : 'archivada',
        days: normalizedDays,
        cover: { ...coverDraft, dni: selectedClient.dni },
      };
      const shouldResetWeights = makeActiveOnSave && isNewOrDuplicatePlan;
      const remotePlans = await saveClientPlanToD1(
        selectedClient.dni,
        record,
        makeActiveOnSave,
        selectedClient,
        shouldResetWeights,
      );
      if (remotePlans) {
        setHistory(remotePlans);
      } else {
        setHistory((prev) => {
          const base = makeActiveOnSave
            ? prev.map((p) => ({ ...p, status: 'archivada' as const }))
            : prev;
          const idx = base.findIndex((p) => p.id === record.id);
          if (idx >= 0) return base.map((p, i) => (i === idx ? record : p));
          return [record, ...base];
        });
      }

      if (makeActiveOnSave) {
        await onSaveRoutineDays(selectedClient.dni, normalizedDays, shouldResetWeights);
        if (shouldResetWeights) {
          await clearClientWeightLogs(selectedClient.dni);
        }
      }
      setIsNewOrDuplicatePlan(false);
      setFeedback(
        makeActiveOnSave
          ? `"${record.name}" guardada en D1 y marcada EN PROGRESO para ${selectedClient.fullName}.`
          : `"${record.name}" guardada en D1 en el historial de ${selectedClient.fullName}.`,
      );
      setEditingPlanId(null);
    } catch (error) {
      setFeedback(
        error instanceof Error ? error.message.slice(0, 140) : 'No se pudo guardar.',
      );
    } finally {
      setSaving(false);
    }
  };

  const plannerTabsBar = (
    <div className="no-print bg-white border border-neutral-200 p-2.5 flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => setPlannerTab('alumno')}
        className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border transition-colors whitespace-nowrap ${
          plannerTab === 'alumno'
            ? 'bg-[#005cf8] text-white border-[#005cf8]'
            : 'bg-white text-neutral-700 border-neutral-300 hover:border-[#005cf8]'
        }`}
      >
        <ClipboardPenLine className="w-3.5 h-3.5" />
        Planificar alumno
      </button>
      <button
        type="button"
        onClick={() => setPlannerTab('plantillas')}
        className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border transition-colors whitespace-nowrap ${
          plannerTab === 'plantillas'
            ? 'bg-[#0A0A0C] text-white border-[#0A0A0C]'
            : 'bg-white text-neutral-700 border-neutral-300 hover:border-[#0A0A0C]'
        }`}
      >
        <FolderOpen className="w-3.5 h-3.5" />
        Plantillas BASE ({folders.length})
      </button>
      {!hideCatalogTab && (
        <button
          type="button"
          onClick={() => setPlannerTab('catalogo')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold border transition-colors whitespace-nowrap ${
            plannerTab === 'catalogo'
              ? 'bg-[#0A0A0C] text-white border-[#0A0A0C]'
              : 'bg-white text-neutral-700 border-neutral-300 hover:border-[#0A0A0C]'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          Catálogo de ejercicios ({catalog.length})
        </button>
      )}
    </div>
  );

  if (plannerTab === 'plantillas') {
    return (
      <div className="space-y-5">
        {plannerTabsBar}
        <TemplatesManager
          folders={folders}
          onChangeFolders={onChangeFolders}
          clients={clients}
          onAssignedToClient={(dni, msg) => {
            onAssignedFromTemplates(dni, msg);
            if (selectedClient && selectedClient.dni === dni) {
              void fetchClientPlansFromD1(dni).then((plans) => {
                if (plans) setHistory(plans);
              });
            }
          }}
        />
      </div>
    );
  }

  if (plannerTab === 'catalogo') {
    return (
      <div className="space-y-5">
        {plannerTabsBar}
        <ExerciseCatalog catalog={catalog} onChangeCatalog={onChangeCatalog} />
      </div>
    );
  }

  if (clients.length === 0) {
    return (
      <div className="space-y-5">
        {plannerTabsBar}
        <div className="bg-white border border-neutral-200 p-8 text-center text-sm text-neutral-500">
          Primero creá o cargá al menos un alumno en la pestaña Caja y Cuotas.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 print:space-y-0">
      {plannerTabsBar}

      {/* Step 1: Select student bar */}
      <section className="no-print bg-white border border-neutral-200 p-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="flex-1 max-w-md">
          <label
            htmlFor="planner-client-select"
            className="block text-xs font-semibold text-neutral-600 mb-1.5"
          >
            Elegir alumno para ver su historial y planificar
          </label>
          <select
            id="planner-client-select"
            value={selectedClientDni}
            onChange={(e) => {
              setSelectedDni(e.target.value);
              setFeedback(null);
            }}
            className="w-full h-11 px-3 border border-neutral-300 text-sm font-medium bg-white focus:outline-none focus:border-[#005cf8]"
          >
            {clients.map((c) => (
              <option key={c.dni} value={c.dni}>
                {isProvisoryDni(c.dni) ? c.fullName : `${c.fullName} · DNI ${c.dni}`}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDuplicateLatest}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-[#0A0A0C] text-white text-xs font-semibold hover:bg-neutral-800 whitespace-nowrap"
          >
            <Copy className="w-3.5 h-3.5" />
            Duplicar anterior
          </button>
          <button
            type="button"
            onClick={handleStartNewPlan}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-[#005cf8] text-white text-xs font-semibold hover:bg-[#004ad1] whitespace-nowrap"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            Nueva planificación
          </button>
          <button
            type="button"
            onClick={() => setPlannerTab('plantillas')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 border border-neutral-300 bg-white text-xs font-semibold text-[#111315] hover:border-[#005cf8] hover:text-[#005cf8] whitespace-nowrap"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            Plantillas BASE
          </button>
        </div>
      </section>

      {feedback && (
        <div className="no-print px-4 py-3 bg-[#F0FDF4] border border-[#BBF7D0] text-xs font-medium text-[#15803D] flex flex-wrap items-center justify-between gap-2">
          <span>{feedback}</span>
          {selectedClient && (
            <button
              type="button"
              onClick={() => onPreviewClient(selectedClient.dni)}
              className="underline font-semibold text-[#111315]"
            >
              Ver ficha del alumno
            </button>
          )}
        </div>
      )}

      {/* ---------------- HISTORY VIEW (default when student selected) ---------------- */}
      {!editingPlanId && selectedClient && (
        <section className="no-print bg-white border border-neutral-200 overflow-hidden">
          <div className="bg-[#0A0A0C] text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-sheet italic text-lg font-extrabold uppercase tracking-wider">
                Historial de planificaciones · {selectedClient.fullName}
              </h3>
              <p className="text-[11px] text-neutral-400">
                El alumno solo visualiza la planificación marcada como <strong className="text-[#6EA8FF]">EN PROGRESO</strong>.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPlannerTab('catalogo')}
              className="text-xs font-semibold text-[#6EA8FF] hover:text-white"
            >
              Administrar catálogo ({catalog.length})
            </button>
          </div>

          <div className="divide-y divide-neutral-200">
            {history.length === 0 ? (
              <div className="p-8 text-center text-xs text-neutral-500">
                Todavía no hay planificaciones en el historial. Creá una nueva o copiá una carpeta de Plantillas BASE.
              </div>
            ) : (
              history.map((plan) => {
                const isActive = plan.status === 'en_progreso';
                return (
                  <div
                    key={plan.id}
                    className={`p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                      isActive ? 'bg-[#F5F9FF] border-l-4 border-l-[#005cf8]' : 'hover:bg-[#FAFAFA]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm sm:text-base font-bold text-[#111315]">
                          {plan.name}
                        </span>
                        {isActive ? (
                          <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 bg-[#005cf8] text-white">
                            En progreso
                          </span>
                        ) : (
                          <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 bg-neutral-100 text-neutral-600 border border-neutral-200">
                            Archivada
                          </span>
                        )}
                        {(plan.isCopy || /\(Copia(?:\s+\d+)?\)/i.test(plan.name)) && (
                          <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA]">
                            Copia
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-neutral-600 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <Calendar className="w-3.5 h-3.5 text-neutral-400" />
                          Asignada: {formatDateEs(plan.assignedDate)}
                        </span>
                        <span>·</span>
                        <span>
                          {plan.days.length} días ({plan.days.map((d) => d.dayCode).join(', ')})
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {!isActive && (
                        <button
                          type="button"
                          onClick={() => handleActivateHistoryPlan(plan)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#005cf8] text-[#005cf8] text-xs font-semibold hover:bg-[#005cf8] hover:text-white transition-colors"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Marcar en progreso
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditorForPlan(plan, false)}
                        className="px-3 py-1.5 bg-[#0A0A0C] text-white text-xs font-semibold hover:bg-neutral-800"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicatePlanToHistory(plan)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-neutral-300 bg-white text-xs font-medium text-neutral-700 hover:border-[#111315]"
                        title="Duplicar en el historial como Copia"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Duplicar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const other = clients.find((c) => c.dni !== selectedClient.dni);
                          setAssignTargetDni(other?.dni || selectedClient.dni);
                          setAssignModalPlan(plan);
                        }}
                        title="Asignar esta planificación a otro alumno"
                        aria-label={`Asignar ${plan.name} a otro alumno`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-neutral-300 bg-white text-xs font-semibold text-[#005cf8] hover:border-[#005cf8]"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Asignar a otro</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPrintingPlan({
                            client: selectedClient,
                            title: plan.name,
                            days: plan.days,
                            cover: plan.cover,
                            initialScope: 'all',
                          })
                        }
                        title="Imprimir o guardar PDF de esta planificación"
                        aria-label={`Imprimir ${plan.name}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-neutral-300 bg-white text-xs font-medium text-neutral-700 hover:border-[#005cf8] hover:text-[#005cf8] transition-colors"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Imprimir</span>
                      </button>
                      <button
                        type="button"
                        disabled={isActive}
                        onClick={() => handleDeleteHistoryPlan(plan)}
                        aria-label={
                          isActive
                            ? 'No se puede eliminar la planificación en progreso'
                            : 'Eliminar del historial'
                        }
                        title={
                          isActive
                            ? 'No se puede eliminar la planificación en progreso'
                            : 'Eliminar del historial'
                        }
                        className={`p-1.5 transition-colors ${
                          isActive
                            ? 'text-neutral-200 cursor-not-allowed'
                            : 'text-neutral-400 hover:text-[#B91C1C]'
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}

      {/* ---------------- PLAN EDITOR ---------------- */}
      {editingPlanId && coverDraft && draftDays.length > 0 && (
        <div className="no-print space-y-4">
          {/* Editor Header: Back to history, Name, Date, Active checkbox, Print, Save */}
          <div className="bg-white border border-neutral-300 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setEditingPlanId(null)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 hover:text-[#111315]"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Volver al historial de {selectedClient?.fullName}
              </button>

              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={makeActiveOnSave}
                    onChange={(e) => setMakeActiveOnSave(e.target.checked)}
                    className="w-4 h-4 accent-[#005cf8]"
                  />
                  Marcar como <strong className="text-[#005cf8]">EN PROGRESO</strong>
                </label>
                {selectedClient && (
                  <button
                    type="button"
                    onClick={() =>
                      setPrintingPlan({
                        client: selectedClient,
                        title: planName,
                        days: draftDays,
                        cover: coverDraft,
                        initialScope: editorTab === 'cover' ? 'cover' : 'all',
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-neutral-300 bg-white text-xs font-semibold text-neutral-700 hover:border-[#005cf8] hover:text-[#005cf8] transition-colors"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Imprimir PDF
                  </button>
                )}
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSave}
                  className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#005cf8] text-white text-xs font-semibold hover:bg-[#004ad1]"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? 'Guardando...' : 'Guardar planificación'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2 border-t border-neutral-100">
              <div className="sm:col-span-8">
                <label className="block text-[11px] font-medium text-neutral-500 mb-1">
                  Nombre de la planificación
                </label>
                <input
                  type="text"
                  value={planName}
                  onChange={(e) => setPlanName(e.target.value)}
                  className="w-full h-9 px-3 border border-neutral-300 text-xs font-bold"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-[11px] font-medium text-neutral-500 mb-1">
                  Fecha de asignación
                </label>
                <input
                  type="date"
                  value={assignedDate}
                  onChange={(e) => setAssignedDate(e.target.value)}
                  className="w-full h-9 px-3 border border-neutral-300 text-xs font-mono"
                />
              </div>
            </div>
          </div>

          {/* Stacked Tabs: PREPARACIÓN PARA EL MOVIMIENTO above Day A/B/C */}
          <div className="bg-white border border-neutral-200 p-3.5 space-y-2.5">
            <button
              type="button"
              onClick={() => setEditorTab('cover')}
              className={`w-full flex items-center justify-center gap-2 px-4 py-2 font-sheet italic text-sm sm:text-base font-extrabold uppercase tracking-wider transition-colors ${
                editorTab === 'cover'
                  ? 'bg-[#005cf8] text-white'
                  : 'bg-[#EEF4FF] text-[#005cf8] border border-[#005cf8]/30 hover:bg-[#DDE9FF]'
              }`}
            >
              <FileText className="w-4 h-4" />
              PREPARACIÓN PARA EL MOVIMIENTO (y carátula PDF)
            </button>

            <div className="flex items-center gap-1.5 overflow-x-auto">
              {draftDays.map((d, idx) => (
                <button
                  key={`${d.dayCode}-${idx}`}
                  type="button"
                  onClick={() => {
                    setActiveDayIdx(idx);
                    setEditorTab('day');
                  }}
                  className={`px-3.5 py-1.5 font-sheet italic text-base font-extrabold uppercase tracking-wider whitespace-nowrap ${
                    editorTab === 'day' && idx === activeDayIdx
                      ? 'bg-[#111315] text-white'
                      : 'bg-[#F4F5F6] text-neutral-700 hover:bg-neutral-200'
                  }`}
                >
                  {d.title}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  handleAddDay();
                  setEditorTab('day');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-neutral-600 hover:text-[#111315] border border-dashed border-neutral-300 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Día
              </button>
            </div>
          </div>

          {/* PREPARACIÓN PARA EL MOVIMIENTO + CARÁTULA PDF EDITOR */}
          {editorTab === 'cover' && (
            <div className="space-y-5">
              {/* Blue Warm-up Block Editor */}
              <section className="bg-white border border-[#005cf8] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-sheet italic text-lg font-extrabold uppercase tracking-wide text-[#005cf8]">
                    Preparación para el movimiento (todos los días)
                  </h3>
                  <span className="text-[11px] font-mono text-[#005cf8] font-bold">
                    DÍA {draftDays.map((d) => d.dayCode).join('-')}
                  </span>
                </div>

                <textarea
                  rows={2}
                  value={coverDraft.prepDescription}
                  onChange={(e) =>
                    setCoverDraft({ ...coverDraft, prepDescription: e.target.value })
                  }
                  className="w-full p-2.5 border border-neutral-300 text-xs italic text-neutral-700"
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {/* Movilidad Articular */}
                  <div className="space-y-2">
                    <div className="bg-[#005cf8] text-white px-3 py-1.5 flex items-center justify-between">
                      <span className="font-sheet italic text-sm uppercase tracking-wider font-bold">
                        Movilidad Articular
                      </span>
                      <button
                        type="button"
                        onClick={() => setPickerCtx({ type: 'add-prep-mobility' })}
                        className="inline-flex items-center gap-1 px-2 py-0.5 bg-white text-[#005cf8] text-[11px] font-bold hover:bg-neutral-100"
                      >
                        <Search className="w-3 h-3" />
                        Catálogo
                      </button>
                    </div>
                    {coverDraft.prepMobilityItems.map((item, idx) => {
                      const entry = coverDraft.prepMobilityEntries?.[idx];
                      return (
                        <div key={idx} className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={item}
                            onChange={(e) =>
                              setCoverDraft({
                                ...coverDraft,
                                prepMobilityItems: coverDraft.prepMobilityItems.map((v, i) =>
                                  i === idx ? e.target.value : v,
                                ),
                              })
                            }
                            className="flex-1 h-9 px-2.5 border border-neutral-300 text-xs"
                          />
                          <button
                            type="button"
                            title="Ver video"
                            onClick={() =>
                              setPreviewVideo({
                                title: item.replace(/^\d+\s*[-.)]\s*/, ''),
                                category: 'Movilidad',
                                youtubeVideoId: entry?.youtubeVideoId,
                                youtubeSearchQuery:
                                  entry?.youtubeSearchQuery ||
                                  `${item.replace(/^\d+\s*[-.)]\s*/, '')} movilidad`,
                              })
                            }
                            className="p-2 text-[#005cf8] border border-neutral-300 hover:border-[#005cf8]"
                          >
                            <Play className="w-3 h-3 fill-current" />
                          </button>
                          <button
                            type="button"
                            aria-label="Quitar ítem"
                            onClick={() =>
                              setCoverDraft({
                                ...coverDraft,
                                prepMobilityItems: coverDraft.prepMobilityItems.filter(
                                  (_, i) => i !== idx,
                                ),
                                prepMobilityEntries: (coverDraft.prepMobilityEntries || []).filter(
                                  (_, i) => i !== idx,
                                ),
                              })
                            }
                            className="p-2 text-neutral-400 hover:text-[#B91C1C]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() =>
                        setCoverDraft({
                          ...coverDraft,
                          prepMobilityItems: [...coverDraft.prepMobilityItems, ''],
                        })
                      }
                      className="text-xs font-semibold text-[#005cf8] hover:underline"
                    >
                      + Agregar línea manual
                    </button>
                  </div>

                  {/* Activadores / Conectores */}
                  <div className="space-y-2">
                    <div className="bg-[#005cf8] text-white px-3 py-1.5 flex items-center justify-between">
                      <span className="font-sheet italic text-sm uppercase tracking-wider font-bold">
                        Activadores / Conectores
                      </span>
                      <button
                        type="button"
                        onClick={() => setPickerCtx({ type: 'add-prep-activator' })}
                        className="inline-flex items-center gap-1 px-2 py-0.5 bg-white text-[#005cf8] text-[11px] font-bold hover:bg-neutral-100"
                      >
                        <Search className="w-3 h-3" />
                        Catálogo
                      </button>
                    </div>
                    {coverDraft.prepActivatorItems.map((item, idx) => {
                      const entry = coverDraft.prepActivatorEntries?.[idx];
                      return (
                        <div key={idx} className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={item}
                            onChange={(e) =>
                              setCoverDraft({
                                ...coverDraft,
                                prepActivatorItems: coverDraft.prepActivatorItems.map((v, i) =>
                                  i === idx ? e.target.value : v,
                                ),
                              })
                            }
                            className="flex-1 h-9 px-2.5 border border-neutral-300 text-xs"
                          />
                          <button
                            type="button"
                            title="Ver video"
                            onClick={() =>
                              setPreviewVideo({
                                title: item.replace(/^\d+\s*[-.)]\s*/, ''),
                                category: 'Activadores',
                                youtubeVideoId: entry?.youtubeVideoId,
                                youtubeSearchQuery:
                                  entry?.youtubeSearchQuery ||
                                  `${item.replace(/^\d+\s*[-.)]\s*/, '')} activacion`,
                              })
                            }
                            className="p-2 text-[#005cf8] border border-neutral-300 hover:border-[#005cf8]"
                          >
                            <Play className="w-3 h-3 fill-current" />
                          </button>
                          <button
                            type="button"
                            aria-label="Quitar ítem"
                            onClick={() =>
                              setCoverDraft({
                                ...coverDraft,
                                prepActivatorItems: coverDraft.prepActivatorItems.filter(
                                  (_, i) => i !== idx,
                                ),
                                prepActivatorEntries: (
                                  coverDraft.prepActivatorEntries || []
                                ).filter((_, i) => i !== idx),
                              })
                            }
                            className="p-2 text-neutral-400 hover:text-[#B91C1C]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() =>
                        setCoverDraft({
                          ...coverDraft,
                          prepActivatorItems: [...coverDraft.prepActivatorItems, ''],
                        })
                      }
                      className="text-xs font-semibold text-[#005cf8] hover:underline"
                    >
                      + Agregar línea manual
                    </button>
                  </div>
                </div>
              </section>

              {/* PDF Ficha Fields */}
              <section className="bg-white border border-neutral-300 p-5 space-y-4">
                <div>
                  <h3 className="font-sheet italic text-base font-extrabold uppercase tracking-wide text-[#111315]">
                    Datos de carátula (se incluyen automáticamente al descargar el PDF)
                  </h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    value={coverDraft.weightKg}
                    onChange={(e) => setCoverDraft({ ...coverDraft, weightKg: e.target.value })}
                    placeholder="Peso (kg)"
                    className="h-9 px-2.5 border border-neutral-300 text-xs font-mono"
                  />
                  <input
                    type="text"
                    value={coverDraft.musclePct}
                    onChange={(e) => setCoverDraft({ ...coverDraft, musclePct: e.target.value })}
                    placeholder="M. Muscular (%)"
                    className="h-9 px-2.5 border border-neutral-300 text-xs font-mono"
                  />
                  <input
                    type="text"
                    value={coverDraft.adiposePct}
                    onChange={(e) => setCoverDraft({ ...coverDraft, adiposePct: e.target.value })}
                    placeholder="T. Adiposo (%)"
                    className="h-9 px-2.5 border border-neutral-300 text-xs font-mono"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={coverDraft.stageLabel}
                    onChange={(e) => setCoverDraft({ ...coverDraft, stageLabel: e.target.value })}
                    placeholder="Etapa del proceso"
                    className="h-9 px-2.5 border border-neutral-300 text-xs font-semibold"
                  />
                  <input
                    type="text"
                    value={coverDraft.frequencyText}
                    onChange={(e) =>
                      setCoverDraft({ ...coverDraft, frequencyText: e.target.value })
                    }
                    placeholder="Frecuencia (ej: 3 veces por semana)"
                    className="h-9 px-2.5 border border-neutral-300 text-xs"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    value={coverDraft.programNumber}
                    onChange={(e) =>
                      setCoverDraft({ ...coverDraft, programNumber: e.target.value })
                    }
                    placeholder="Programa Nº"
                    className="h-9 px-2.5 border border-neutral-300 text-xs font-mono"
                  />
                  <input
                    type="date"
                    value={coverDraft.startDate}
                    onChange={(e) => setCoverDraft({ ...coverDraft, startDate: e.target.value })}
                    className="h-9 px-2.5 border border-neutral-300 text-xs font-mono"
                  />
                  <input
                    type="date"
                    value={coverDraft.endDate}
                    onChange={(e) => setCoverDraft({ ...coverDraft, endDate: e.target.value })}
                    className="h-9 px-2.5 border border-neutral-300 text-xs font-mono"
                  />
                </div>
                <input
                  type="text"
                  value={coverDraft.notes}
                  onChange={(e) => setCoverDraft({ ...coverDraft, notes: e.target.value })}
                  placeholder="Notas / observaciones para la carátula PDF..."
                  className="w-full h-9 px-2.5 border border-neutral-300 text-xs"
                />
              </section>
            </div>
          )}

          {/* DAY EDITOR */}
          {editorTab === 'day' && activeDay && (
            <>
              <div className="bg-white border border-neutral-200 p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-medium text-neutral-500 mb-1">
                    Título del día
                  </label>
                  <input
                    type="text"
                    value={activeDay.title}
                    onChange={(e) => updateActiveDay((d) => ({ ...d, title: e.target.value }))}
                    className="w-full h-9 px-2.5 border border-neutral-300 text-xs font-semibold"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-[11px] font-medium text-neutral-500 mb-1">
                    Encabezado PDF
                  </label>
                  <input
                    type="text"
                    value={activeDay.planLabel}
                    onChange={(e) =>
                      updateActiveDay((d) => ({ ...d, planLabel: e.target.value }))
                    }
                    className="w-full h-9 px-2.5 border border-neutral-300 text-xs"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-[11px] font-medium text-neutral-500 mb-1">
                    Enfoque del día
                  </label>
                  <input
                    type="text"
                    value={activeDay.focus}
                    onChange={(e) => updateActiveDay((d) => ({ ...d, focus: e.target.value }))}
                    className="w-full h-9 px-2.5 border border-neutral-300 text-xs"
                  />
                </div>
                {draftDays.length > 1 && (
                  <div className="sm:col-span-1 flex sm:justify-end">
                    <button
                      type="button"
                      onClick={() => handleRemoveDay(activeDayIdx)}
                      title="Eliminar día"
                      className="inline-flex items-center justify-center h-9 px-2.5 border border-neutral-300 text-neutral-500 hover:text-[#B91C1C] hover:border-[#B91C1C]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {activeDay.blocks.map((block, blockIdx) => (
                <section key={block.id} className="bg-white border border-neutral-300 overflow-hidden">
                  <div
                    className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-white"
                    style={{ backgroundColor: block.colorHex }}
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-sheet italic text-xl font-extrabold uppercase tracking-wider">
                        {block.label}
                      </span>
                      <input
                        type="text"
                        aria-label="Nombre del bloque"
                        value={block.label}
                        onChange={(e) =>
                          updateActiveDay((d) => ({
                            ...d,
                            blocks: d.blocks.map((b) =>
                              b.id === block.id ? { ...b, label: e.target.value } : b,
                            ),
                          }))
                        }
                        className="h-7 w-20 px-2 bg-white/15 border border-white/30 text-white text-xs font-semibold focus:outline-none focus:bg-white/25"
                      />
                    </div>

                    <div className="flex items-center gap-1.5">
                      {activeDay.blocks.length > 1 && (
                        <div className="flex items-center gap-0.5 mr-1">
                          <button
                            type="button"
                            disabled={blockIdx === 0}
                            onClick={() => moveBlock(blockIdx, 'up')}
                            aria-label={`Subir bloque ${block.label}`}
                            title="Subir bloque"
                            className="p-1 text-white/80 hover:text-white disabled:opacity-30"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={blockIdx === activeDay.blocks.length - 1}
                            onClick={() => moveBlock(blockIdx, 'down')}
                            aria-label={`Bajar bloque ${block.label}`}
                            title="Bajar bloque"
                            className="p-1 text-white/80 hover:text-white disabled:opacity-30"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleBlockLayoutMode(block)}
                        title={
                          isListModeBlock(block)
                            ? 'Cambiar a modo tabla (4 semanas)'
                            : 'Cambiar a modo lista (como B3 / Movilidad)'
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 bg-white/15 border border-white/30 text-white text-[11px] font-semibold hover:bg-white/25 whitespace-nowrap"
                      >
                        {isListModeBlock(block) ? (
                          <>
                            <Table2 className="w-3 h-3" />
                            Tabla
                          </>
                        ) : (
                          <>
                            <List className="w-3 h-3" />
                            Lista
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPickerCtx({ type: 'add-to-block', blockId: block.id })}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-white text-[#111315] text-xs font-semibold hover:bg-neutral-100"
                      >
                        <Search className="w-3.5 h-3.5" />
                        Elegir del catálogo
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateActiveDay((d) =>
                            renumberDayExercises({
                              ...d,
                              blocks: d.blocks.filter((b) => b.id !== block.id),
                            }),
                          )
                        }
                        aria-label="Eliminar bloque"
                        className="p-1 text-white/80 hover:text-white"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {isListModeBlock(block) ? (
                    <div className="bg-[#EBEEF2] p-3.5 space-y-2.5">
                      {block.exercises.length === 0 && (
                        <p className="p-4 bg-white border border-dashed border-neutral-300 text-xs text-neutral-500 text-center">
                          Agregá de 2 a 4 ejercicios auxiliares desde el catálogo o en forma manual (ej: Bici 30x30).
                        </p>
                      )}

                      {block.exercises.map((ex, exIdx) => (
                        <div
                          key={ex.id}
                          className="bg-white border border-neutral-300 px-3 py-2.5 flex flex-wrap sm:flex-nowrap items-center gap-2"
                        >
                          <span
                            className="font-sheet italic text-xs font-bold px-2 py-0.5 text-white tabular-nums shrink-0"
                            style={{ backgroundColor: block.colorHex }}
                          >
                            {ex.code || String(exIdx + 1).padStart(2, '0')}
                          </span>

                          <input
                            type="text"
                            value={ex.name}
                            onChange={(e) =>
                              updateExerciseField(block.id, ex.id, { name: e.target.value })
                            }
                            placeholder="Ej: Vuelos laterales o Bici"
                            className="flex-1 min-w-[160px] h-9 px-2.5 border border-neutral-300 text-xs font-semibold text-[#111315]"
                          />

                          <input
                            type="text"
                            value={ex.dose || ''}
                            onChange={(e) =>
                              updateExerciseField(block.id, ex.id, { dose: e.target.value })
                            }
                            placeholder='Ej: 3x10, 20", 30x30'
                            className="w-28 h-9 px-2 border border-neutral-300 text-xs font-mono text-center text-[#111315] shrink-0"
                          />

                          <button
                            type="button"
                            onClick={() =>
                              setPreviewVideo({
                                title: ex.name || 'Ejercicio auxiliar',
                                category: ex.categoryLabel,
                                youtubeVideoId: ex.youtubeVideoId,
                                youtubeSearchQuery: ex.youtubeSearchQuery,
                                cue: ex.coachCue,
                                steps: ex.steps,
                              })
                            }
                            title={ex.youtubeVideoId ? 'Ver video' : 'Sin video fijo (buscar en YouTube)'}
                            className={`inline-flex items-center justify-center w-9 h-9 border shrink-0 transition-colors ${
                              ex.youtubeVideoId
                                ? 'border-[#005cf8]/50 bg-[#EEF4FF] text-[#005cf8] hover:border-[#005cf8]'
                                : 'border-neutral-300 bg-white text-neutral-400 hover:text-neutral-700'
                            }`}
                          >
                            <Play className="w-3.5 h-3.5 fill-current" />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setPickerCtx({
                                type: 'replace-in-block',
                                blockId: block.id,
                                exId: ex.id,
                              })
                            }
                            title="Reemplazar desde catálogo"
                            className="inline-flex items-center justify-center w-9 h-9 border border-neutral-300 bg-white text-neutral-600 hover:border-[#111315] hover:text-[#111315] shrink-0"
                          >
                            <Search className="w-3.5 h-3.5" />
                          </button>

                          {block.exercises.length > 1 && (
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                disabled={exIdx === 0}
                                onClick={() => moveExerciseInBlock(block.id, exIdx, 'up')}
                                aria-label={`Subir ${ex.name}`}
                                className="p-1.5 border border-neutral-300 bg-white text-neutral-600 hover:border-[#005cf8] hover:text-[#005cf8] disabled:opacity-30"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={exIdx === block.exercises.length - 1}
                                onClick={() => moveExerciseInBlock(block.id, exIdx, 'down')}
                                aria-label={`Bajar ${ex.name}`}
                                className="p-1.5 border border-neutral-300 bg-white text-neutral-600 hover:border-[#005cf8] hover:text-[#005cf8] disabled:opacity-30"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() =>
                              updateActiveDay((d) =>
                                renumberDayExercises({
                                  ...d,
                                  blocks: d.blocks.map((b) =>
                                    b.id === block.id
                                      ? {
                                          ...b,
                                          exercises: b.exercises.filter((item) => item.id !== ex.id),
                                        }
                                      : b,
                                  ),
                                }),
                              )
                            }
                            aria-label="Quitar ejercicio"
                            className="p-1.5 text-neutral-400 hover:text-[#B91C1C] shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setPickerCtx({ type: 'add-to-block', blockId: block.id })}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-neutral-300 text-xs font-semibold text-[#005cf8] hover:border-[#005cf8]"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Sumar del catálogo
                        </button>
                        <button
                          type="button"
                          onClick={() => addManualExerciseToBlock(block.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-neutral-300 text-xs font-semibold text-neutral-700 hover:border-[#111315]"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Línea manual (ej: Bici 30x30)
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-[#EBEEF2] p-3.5 space-y-4">
                      {block.exercises.length === 0 && (
                        <p className="p-5 bg-white border border-dashed border-neutral-300 text-xs text-neutral-500 text-center">
                          Tocá &ldquo;Elegir del catálogo&rdquo; para buscar por categoría y ver el video antes de agregar.
                        </p>
                      )}

                      {block.exercises.map((ex, exIdx) => (
                        <div
                          key={ex.id}
                          className="bg-white border-2 border-neutral-400 shadow-xs p-4 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-neutral-200">
                            <div className="flex items-center gap-2">
                              <span
                                className="font-sheet italic text-xs font-bold px-2 py-0.5 text-white tabular-nums"
                                style={{ backgroundColor: block.colorHex }}
                              >
                                {ex.code || String(exIdx + 1).padStart(2, '0')}
                              </span>
                              <span className="text-[11px] text-neutral-600 font-semibold">
                                Ejercicio {exIdx + 1} de {block.exercises.length}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              {block.exercises.length > 1 && (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={exIdx === 0}
                                    onClick={() => moveExerciseInBlock(block.id, exIdx, 'up')}
                                    aria-label={`Subir ${ex.name}`}
                                    title="Mover arriba"
                                    className="inline-flex items-center gap-0.5 px-2 py-1 border border-neutral-300 bg-white text-[11px] font-semibold text-neutral-700 hover:border-[#005cf8] hover:text-[#005cf8] disabled:opacity-35 disabled:hover:border-neutral-300 disabled:hover:text-neutral-700"
                                  >
                                    <ArrowUp className="w-3 h-3" />
                                    Subir
                                  </button>
                                  <button
                                    type="button"
                                    disabled={exIdx === block.exercises.length - 1}
                                    onClick={() => moveExerciseInBlock(block.id, exIdx, 'down')}
                                    aria-label={`Bajar ${ex.name}`}
                                    title="Mover abajo"
                                    className="inline-flex items-center gap-0.5 px-2 py-1 border border-neutral-300 bg-white text-[11px] font-semibold text-neutral-700 hover:border-[#005cf8] hover:text-[#005cf8] disabled:opacity-35 disabled:hover:border-neutral-300 disabled:hover:text-neutral-700"
                                  >
                                    <ArrowDown className="w-3 h-3" />
                                    Bajar
                                  </button>
                                </div>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  updateActiveDay((d) =>
                                    renumberDayExercises({
                                      ...d,
                                      blocks: d.blocks.map((b) =>
                                        b.id === block.id
                                          ? {
                                              ...b,
                                              exercises: b.exercises.filter(
                                                (item) => item.id !== ex.id,
                                              ),
                                            }
                                          : b,
                                      ),
                                    }),
                                  )
                                }
                                className="p-1.5 text-neutral-400 hover:text-[#B91C1C]"
                                aria-label="Quitar ejercicio"
                                title="Quitar ejercicio"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
                            <div className="lg:col-span-3">
                              <label className="block text-[10px] font-semibold text-neutral-500 mb-1 uppercase">
                                Bloque / Tipo
                              </label>
                              <input
                                type="text"
                                value={ex.categoryLabel}
                                onChange={(e) =>
                                  updateExerciseField(block.id, ex.id, {
                                    categoryLabel: e.target.value,
                                  })
                                }
                                className="w-full h-9 px-2.5 border border-neutral-300 text-xs"
                              />
                            </div>

                            <div className="lg:col-span-9">
                              <label className="block text-[10px] font-semibold text-neutral-500 mb-1 uppercase">
                                Ejercicio principal (con vista previa de video)
                              </label>
                              <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5">
                                <input
                                  type="text"
                                  value={ex.name}
                                  onChange={(e) =>
                                    updateExerciseField(block.id, ex.id, { name: e.target.value })
                                  }
                                  className="flex-1 min-w-[160px] h-9 px-2.5 border border-neutral-300 text-xs font-bold italic text-[#111315]"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewVideo({
                                      title: ex.name,
                                      category: ex.categoryLabel,
                                      youtubeVideoId: ex.youtubeVideoId,
                                      youtubeSearchQuery: ex.youtubeSearchQuery,
                                      cue: ex.coachCue,
                                      steps: ex.steps,
                                    })
                                  }
                                  title="Ver video rápido"
                                  className="inline-flex items-center gap-1 h-9 px-2.5 border border-neutral-300 text-xs font-semibold text-[#005cf8] hover:border-[#005cf8] whitespace-nowrap"
                                >
                                  <Play className="w-3 h-3 fill-current" />
                                  Video
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPickerCtx({
                                      type: 'replace-in-block',
                                      blockId: block.id,
                                      exId: ex.id,
                                    })
                                  }
                                  title="Cambiar desde catálogo"
                                  className="inline-flex items-center gap-1 h-9 px-2.5 bg-[#0A0A0C] text-white text-xs font-semibold hover:bg-neutral-800 whitespace-nowrap"
                                >
                                  <Search className="w-3 h-3" />
                                  Cambiar
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* Linked / paired exercises in the same slot (e.g. circuit / supersets) */}
                          <div className="space-y-2 bg-[#F8FAFC] border border-neutral-200 p-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-neutral-600">
                                <Link2 className="w-3 h-3 text-[#005cf8]" />
                                Ejercicios enlazados en este casillero ({ex.linkedExercises?.length || 0})
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPickerCtx({
                                      type: 'link-to-exercise',
                                      blockId: block.id,
                                      exId: ex.id,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 border border-[#005cf8]/50 bg-white text-[11px] font-semibold text-[#005cf8] hover:border-[#005cf8]"
                                >
                                  <Plus className="w-3 h-3" />
                                  Enlazar del catálogo
                                </button>
                                <button
                                  type="button"
                                  onClick={() => addManualLinkedExercise(block.id, ex.id)}
                                  className="inline-flex items-center gap-1 px-2 py-1 border border-neutral-300 bg-white text-[11px] font-semibold text-neutral-700 hover:border-[#111315]"
                                >
                                  <Plus className="w-3 h-3" />
                                  Manual
                                </button>
                              </div>
                            </div>

                            {(ex.linkedExercises || []).length > 0 && (
                              <div className="space-y-1.5 pt-1">
                                {(ex.linkedExercises || []).map((lnk) => (
                                  <div
                                    key={lnk.id}
                                    className="flex flex-wrap sm:flex-nowrap items-center gap-1.5"
                                  >
                                    <span className="text-xs font-bold text-[#005cf8] px-1 shrink-0">
                                      —
                                    </span>
                                    <input
                                      type="text"
                                      value={lnk.name}
                                      onChange={(e) =>
                                        updateLinkedExercise(block.id, ex.id, lnk.id, {
                                          name: e.target.value,
                                        })
                                      }
                                      placeholder="Ej: Martillo desde inclinada"
                                      className="flex-1 min-w-[140px] h-8 px-2 border border-neutral-300 bg-white text-xs italic font-semibold text-[#111315]"
                                    />
                                    <input
                                      type="text"
                                      value={lnk.dose || ''}
                                      onChange={(e) =>
                                        updateLinkedExercise(block.id, ex.id, lnk.id, {
                                          dose: e.target.value,
                                        })
                                      }
                                      placeholder="Opc: 3x10"
                                      className="w-20 h-8 px-1.5 border border-neutral-300 bg-white text-[11px] font-mono text-center"
                                    />
                                    {lnk.youtubeVideoId && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setPreviewVideo({
                                            title: lnk.name,
                                            category: ex.categoryLabel,
                                            youtubeVideoId: lnk.youtubeVideoId,
                                            youtubeSearchQuery: lnk.youtubeSearchQuery,
                                            cue: lnk.coachCue,
                                            steps: lnk.steps,
                                          })
                                        }
                                        title={`Ver video de ${lnk.name}`}
                                        className="inline-flex items-center justify-center w-8 h-8 border border-[#005cf8]/50 bg-[#EEF4FF] text-[#005cf8] hover:border-[#005cf8] shrink-0"
                                      >
                                        <Play className="w-3 h-3 fill-current" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => removeLinkedExercise(block.id, ex.id, lnk.id)}
                                      aria-label={`Quitar ${lnk.name}`}
                                      className="p-1.5 text-neutral-400 hover:text-[#B91C1C] shrink-0"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          <div>
                            <label className="block text-[10px] font-semibold text-neutral-500 mb-1 uppercase">
                              Nota / indicación debajo del ejercicio
                            </label>
                            <input
                              type="text"
                              value={ex.coachCue || ''}
                              onChange={(e) =>
                                updateExerciseField(block.id, ex.id, { coachCue: e.target.value })
                              }
                              placeholder="Ej: podemos probar apretar en el top (de a poco)"
                              className="w-full h-9 px-2.5 border border-neutral-300 text-xs italic text-neutral-700"
                            />
                          </div>

                          <div className="overflow-x-auto border border-neutral-200">
                            <table className="w-full text-xs border-collapse min-w-[460px]">
                              <thead>
                                <tr className="bg-[#111315] text-white font-sheet italic uppercase tracking-wider">
                                  <th className="py-1.5 px-2.5 text-left">Semana</th>
                                  <th className="py-1.5 px-2 text-center">Series</th>
                                  <th className="py-1.5 px-2 text-center">Repes</th>
                                  <th className="py-1.5 px-2 text-center">Descanso</th>
                                  <th className="py-1 px-1.5 text-center w-24">
                                    <select
                                      aria-label="Tipo de métrica de intensidad"
                                      value={ex.metricHeader || 'RIR*'}
                                      onChange={(e) =>
                                        updateExerciseField(block.id, ex.id, {
                                          metricHeader: e.target.value as 'RIR*' | '%' | 'INT.',
                                        })
                                      }
                                      className="h-6 px-1.5 bg-[#22262E] border border-white/25 text-white text-[11px] font-sheet italic uppercase tracking-wider cursor-pointer focus:outline-none focus:border-[#6EA8FF]"
                                    >
                                      <option value="RIR*">RIR*</option>
                                      <option value="%">%</option>
                                      <option value="INT.">INT.</option>
                                    </select>
                                  </th>
                                  <th className="py-1.5 px-2 w-10" />
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-neutral-200">
                                {ex.weeks.map((w, wIdx) => (
                                  <tr key={wIdx}>
                                    <td className="p-1">
                                      <input
                                        type="text"
                                        value={w.weekLabel}
                                        onChange={(e) =>
                                          updateWeekRow(block.id, ex.id, wIdx, {
                                            weekLabel: e.target.value,
                                          })
                                        }
                                        className="w-full h-7 px-2 border border-neutral-200 font-semibold"
                                      />
                                    </td>
                                    <td className="p-1">
                                      <input
                                        type="text"
                                        value={w.sets}
                                        onChange={(e) =>
                                          updateWeekRow(block.id, ex.id, wIdx, { sets: e.target.value })
                                        }
                                        className="w-full h-7 text-center border border-neutral-200 font-mono"
                                      />
                                    </td>
                                    <td className="p-1">
                                      <input
                                        type="text"
                                        value={w.reps}
                                        onChange={(e) =>
                                          updateWeekRow(block.id, ex.id, wIdx, { reps: e.target.value })
                                        }
                                        className="w-full h-7 text-center border border-neutral-200 font-mono"
                                      />
                                    </td>
                                    <td className="p-1">
                                      <input
                                        type="text"
                                        value={w.rest}
                                        onChange={(e) =>
                                          updateWeekRow(block.id, ex.id, wIdx, { rest: e.target.value })
                                        }
                                        className="w-full h-7 text-center border border-neutral-200 font-mono"
                                      />
                                    </td>
                                    <td className="p-1">
                                      <input
                                        type="text"
                                        value={w.rirOrPct}
                                        onChange={(e) =>
                                          updateWeekRow(block.id, ex.id, wIdx, {
                                            rirOrPct: e.target.value,
                                          })
                                        }
                                        className="w-full h-7 text-center border border-neutral-200 font-mono"
                                      />
                                    </td>
                                    <td className="p-1 text-center">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          updateExerciseField(block.id, ex.id, {
                                            weeks: ex.weeks.filter((_, i) => i !== wIdx),
                                          })
                                        }
                                        className="text-neutral-400 hover:text-[#B91C1C]"
                                        aria-label="Quitar semana"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                            <button
                              type="button"
                              onClick={() =>
                                updateExerciseField(block.id, ex.id, {
                                  weeks: [
                                    ...ex.weeks,
                                    {
                                      weekLabel: `SEMANA ${ex.weeks.length + 1}`,
                                      sets: '3',
                                      reps: '10',
                                      rest: "1'",
                                      rirOrPct: '2',
                                    },
                                  ],
                                })
                              }
                              className="w-full py-1.5 text-[11px] font-medium text-neutral-600 hover:bg-neutral-50 border-t border-neutral-200"
                            >
                              + Agregar semana
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              ))}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-xs font-medium text-neutral-500">Agregar bloque:</span>
                {(['B1', 'B2', 'B3', 'B4'] as BlockColorKey[]).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => handleAddBlock(code)}
                    className="px-3 py-1.5 text-xs font-sheet italic font-extrabold text-white"
                    style={{ backgroundColor: BLOCK_COLORS[code] }}
                  >
                    + {code}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Catalog Picker Modal (categorized + search + video preview) */}
      {pickerCtx && (
        <CatalogPickerModal
          title={
            pickerCtx.type === 'add-prep-mobility'
              ? 'Elegir ejercicio de Movilidad'
              : pickerCtx.type === 'add-prep-activator'
              ? 'Elegir Activador / Conector'
              : pickerCtx.type === 'link-to-exercise'
              ? 'Enlazar ejercicio del catálogo'
              : 'Seleccionar ejercicio del catálogo'
          }
          catalog={catalog}
          initialCategory={
            pickerCtx.type === 'add-prep-mobility'
              ? 'Movilidad'
              : pickerCtx.type === 'add-prep-activator'
              ? 'Activadores'
              : 'Todas'
          }
          onChangeCatalog={onChangeCatalog}
          onSelect={handleCatalogPick}
          onClose={() => setPickerCtx(null)}
        />
      )}

      {/* Quick Video Preview Modal */}
      {previewVideo && (
        <VideoPreviewModal
          title={previewVideo.title}
          category={previewVideo.category}
          youtubeVideoId={previewVideo.youtubeVideoId}
          youtubeSearchQuery={previewVideo.youtubeSearchQuery}
          cue={previewVideo.cue}
          steps={previewVideo.steps}
          onClose={() => setPreviewVideo(null)}
        />
      )}

      {/* Assign Plan to Another Student Modal */}
      {assignModalPlan && (
        <div
          role="dialog"
          aria-modal="true"
          className="no-print fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4"
          onClick={() => setAssignModalPlan(null)}
        >
          <div
            className="w-full max-w-md bg-white border border-neutral-300 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#0A0A0C] text-white px-5 py-3.5 flex items-center justify-between">
              <h4 className="font-sheet italic text-lg font-extrabold uppercase">
                Asignar a otro alumno
              </h4>
              <button
                type="button"
                onClick={() => setAssignModalPlan(null)}
                className="text-neutral-300 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-neutral-600">
                Se copiará <strong className="text-[#111315]">{assignModalPlan.name}</strong>{' '}
                (con su carátula y Preparación para el movimiento) al alumno elegido y quedará{' '}
                <strong className="text-[#005cf8]">EN PROGRESO</strong>.
              </p>
              <select
                value={assignTargetDni}
                onChange={(e) => setAssignTargetDni(e.target.value)}
                className="w-full h-10 px-3 border border-neutral-300 text-sm bg-white"
              >
                {clients.map((c) => (
                  <option key={c.dni} value={c.dni}>
                    {isProvisoryDni(c.dni) ? c.fullName : `${c.fullName} · DNI ${c.dni}`}
                  </option>
                ))}
              </select>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAssignModalPlan(null)}
                  className="px-3.5 py-2 text-xs font-medium text-neutral-600 hover:text-[#111315]"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmAssignToOther}
                  className="px-4 py-2 bg-[#005cf8] text-white text-xs font-semibold hover:bg-[#004ad1]"
                >
                  Copiar y asignar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PDF Print Preview & Staging Modal */}
      {printingPlan && (
        <PlanPdfPrintModal
          client={printingPlan.client}
          planTitle={printingPlan.title}
          routines={printingPlan.days}
          cover={printingPlan.cover}
          initialScope={printingPlan.initialScope}
          onClose={() => setPrintingPlan(null)}
        />
      )}
    </div>
  );
};
