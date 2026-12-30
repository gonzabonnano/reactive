import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Download, Eye, Play, Printer, TrendingUp, X } from 'lucide-react';
import { isProvisoryDni } from '../data/decemberRosterImport';
import { makeWeightLogId } from '../data/seedData';
import {
  buildDefaultCover,
  loadSessionChecks,
  saveSessionChecks,
} from '../lib/adminStore';
import { exportPreviewPagesToPdf, tryBrowserPrint } from '../lib/pdfExport';
import { ClientProfile, ExerciseItem, PlanCoverSheet as PlanCoverData, RoutineBlock, RoutineDay, WeightLog } from '../types';
import { formatDateEs, parseNumericWeight } from '../lib/utils';
import { PlanCoverSheet } from './PlanCoverSheet';
import { PrintFitPage } from './PrintFitPage';
import { VideoPreviewModal } from './VideoPreviewModal';

interface PreviewVideoState {
  title: string;
  category?: string;
  youtubeVideoId?: string;
  youtubeSearchQuery?: string;
  cue?: string;
  steps?: string[];
}

function isListModeBlock(block: RoutineBlock): boolean {
  if (block.layoutMode === 'list') return true;
  if (block.layoutMode === 'table') return false;
  return block.code === 'B3';
}

interface RoutineSheetProps {
  client: ClientProfile;
  routines: RoutineDay[];
  cover?: PlanCoverData | null;
  activeDayCode: string;
  onSelectDay: (dayCode: string) => void;
  selectedWeek?: string;
  onSelectWeek?: (week: string) => void;
  weightLogs: WeightLog[];
  onSaveWeightRow: (log: WeightLog) => Promise<void>;
  onOpenExercise: (exercise: ExerciseItem, dayCode: string, accentHex: string) => void;
  printScope: 'day' | 'all';
  onChangePrintScope: (scope: 'day' | 'all') => void;
  onTriggerPrint: () => void;
  showPdfPreview?: boolean;
  onClosePdfPreview?: () => void;
  savingKey: string | null;
  lastSavedKey: string | null;
  todayCompleted?: boolean;
  savingTodayAttendance?: boolean;
  onToggleTodayAttendance?: (day: RoutineDay) => Promise<void>;
}

interface RowDraft {
  kg1: string;
  kg2: string;
  kg3: string;
  kg4: string;
}

function findLog(
  logs: WeightLog[],
  dayCode: string,
  exerciseId: string,
  weekLabel: string,
): WeightLog | undefined {
  const id = makeWeightLogId(dayCode, exerciseId, weekLabel);
  return logs.find(
    (l) =>
      l.id === id ||
      (l.dayCode === dayCode &&
        l.exerciseKey === exerciseId &&
        l.weekLabel === weekLabel),
  );
}

interface DaySheetContentProps {
  client: ClientProfile;
  day: RoutineDay;
  weightLogs: WeightLog[];
  onSaveWeightRow: (log: WeightLog) => Promise<void>;
  onOpenExercise: (exercise: ExerciseItem, dayCode: string, accentHex: string) => void;
  onPreviewVideo?: (video: PreviewVideoState) => void;
  isPrintClone?: boolean;
  savingKey: string | null;
  lastSavedKey: string | null;
}

const DaySheetContent: React.FC<DaySheetContentProps> = ({
  client,
  day,
  weightLogs,
  onSaveWeightRow,
  onOpenExercise,
  onPreviewVideo,
  isPrintClone = false,
  savingKey,
  lastSavedKey,
}) => {
  const [drafts, setDrafts] = useState<Record<string, RowDraft>>({});

  // Sync local drafts whenever day or loaded weightLogs change
  useEffect(() => {
    const next: Record<string, RowDraft> = {};
    for (const block of day.blocks) {
      for (const ex of block.exercises) {
        for (const w of ex.weeks) {
          const id = makeWeightLogId(day.dayCode, ex.id, w.weekLabel);
          const existing = findLog(weightLogs, day.dayCode, ex.id, w.weekLabel);
          next[id] = {
            kg1: existing?.kg1 || '',
            kg2: existing?.kg2 || '',
            kg3: existing?.kg3 || '',
            kg4: existing?.kg4 || '',
          };
        }
      }
    }
    setDrafts(next);
  }, [day, weightLogs]);

  const updateDraftCell = (logId: string, field: keyof RowDraft, value: string) => {
    const sanitized = value.replace(/[^0-9.,]/g, '').slice(0, 6);
    setDrafts((prev) => ({
      ...prev,
      [logId]: {
        ...(prev[logId] || { kg1: '', kg2: '', kg3: '', kg4: '' }),
        [field]: sanitized,
      },
    }));
  };

  const commitRow = async (ex: ExerciseItem, weekLabel: string, override?: RowDraft) => {
    if (isPrintClone) return;
    const id = makeWeightLogId(day.dayCode, ex.id, weekLabel);
    const existing = findLog(weightLogs, day.dayCode, ex.id, weekLabel);
    const draft = override || drafts[id] || { kg1: '', kg2: '', kg3: '', kg4: '' };

    const unchanged =
      (existing?.kg1 || '') === draft.kg1 &&
      (existing?.kg2 || '') === draft.kg2 &&
      (existing?.kg3 || '') === draft.kg3 &&
      (existing?.kg4 || '') === draft.kg4;

    if (unchanged) return;

    const hasAnyWeight = [draft.kg1, draft.kg2, draft.kg3, draft.kg4].some(
      (v) => parseNumericWeight(v) > 0,
    );

    await onSaveWeightRow({
      id: existing?.id || id,
      dni: client.dni,
      exerciseKey: ex.id,
      exerciseName: ex.name,
      dayCode: day.dayCode,
      weekLabel,
      kg1: draft.kg1,
      kg2: draft.kg2,
      kg3: draft.kg3,
      kg4: draft.kg4,
      completed: hasAnyWeight,
      rpe: existing?.rpe || '',
      notes: existing?.notes || '',
      recordedAt: existing?.recordedAt || new Date().toISOString().split('T')[0],
    });
  };

  return (
    <article className={`bg-white print-sheet ${isPrintClone ? 'p-0 border-0 shadow-none' : 'border border-neutral-300 shadow-sm p-5 sm:p-8 lg:p-10'}`}>
      {/* Document top line on interactive sheet only (omitted in PDF to maximize routine space per page) */}
      {!isPrintClone && (
        <div className="flex items-center justify-between gap-4 border-b border-neutral-200 flex-wrap pb-4 mb-5">
          <div>
            <p className="text-[11px] font-semibold tracking-wide text-neutral-500 uppercase">
              {day.planLabel || `PLANIFICACIÓN ${client.planNumber} - ${client.fullName.toUpperCase()}`}
            </p>
            <p className="text-xs text-neutral-600 mt-0.5">
              {client.cycleLabel}
              {!isProvisoryDni(client.dni) && (
                <>
                  {' '}
                  · <span className="font-mono tabular-nums">DNI {client.dni}</span>
                </>
              )}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <img
              src="/assets/brand/reactive_isotipo_dark.png"
              alt=""
              className="h-5 w-auto object-contain"
            />
            <img
              src="/assets/brand/reactive_logo_dark.png"
              alt="REACTIVE Club de Entrenamiento"
              className="h-4 sm:h-5 w-auto object-contain"
            />
          </div>
        </div>
      )}

      {/* Signature Day Badge: DÍA "C" */}
      <div className={`flex items-end justify-between gap-4 ${isPrintClone ? 'mb-1' : 'mb-2'}`}>
        <div className={`inline-flex items-center bg-[#111315] -skew-x-6 ${isPrintClone ? 'px-3.5 py-0.5' : 'px-5 py-1.5'}`}>
          <span className={`font-sheet italic font-extrabold uppercase tracking-wider text-white skew-x-6 ${isPrintClone ? 'text-xl' : 'text-2xl sm:text-3xl'}`}>
            {day.title}
          </span>
        </div>
        {!isPrintClone && (
          <p className="text-xs text-neutral-500 text-right max-w-xs hidden sm:block">
            {day.focus}
          </p>
        )}
      </div>

      {/* Training Blocks matching B1 (Crimson), B2 (Sage Green), B3 (Cobalt Blue) */}
      <div className={isPrintClone ? 'space-y-3 mt-1' : 'space-y-8 mt-4'}>
        {day.blocks.map((block) => (
          <section key={block.id} className="print-avoid-break">
            {/* Big Colored Block Header right-aligned with vertical connector tick */}
            <div className="flex justify-end pr-1.5 mb-0.5">
              <div className="flex flex-col items-center">
                <span
                  className={`font-sheet italic font-extrabold leading-none tracking-tight ${isPrintClone ? 'text-xl' : 'text-3xl sm:text-4xl'}`}
                  style={{ color: block.colorHex }}
                >
                  {block.label}
                </span>
                <span
                  className={`w-[2px] mt-0.5 ${isPrintClone ? 'h-1' : 'h-2.5'}`}
                  style={{ backgroundColor: block.colorHex }}
                />
              </div>
            </div>

            {/* Exercises stack inside the block */}
            {isListModeBlock(block) ? (
              (() => {
                const firstEx = block.exercises[0];
                if (!firstEx) return null;
                const metricHeader = firstEx.metricHeader || 'RIR*';
                const tableWeeks =
                  firstEx.weeks && firstEx.weeks.length > 0
                    ? firstEx.weeks
                    : [
                        {
                          weekLabel: 'SEMANA 1-4',
                          sets: '',
                          reps: '',
                          rest: '',
                          rirOrPct: '',
                        },
                      ];
                const rowCount = tableWeeks.length;

                return (
                  <div className="border-t border-l border-neutral-800">
                    <div className="flex items-stretch">
                      <div className="flex-1 min-w-0 flex flex-col">
                        {/* Top Header Row: Left category label + stacked exercises one below the other */}
                        <div className={`flex border-b border-neutral-800 ${isPrintClone ? 'flex-row' : 'flex-col sm:flex-row'}`}>
                          <div className={`shrink-0 flex items-center bg-[#FAFAFA] border-neutral-800 ${isPrintClone ? 'w-[104px] px-2 py-1.5 border-r justify-center' : 'sm:w-[116px] px-2.5 py-2.5 sm:border-r border-b sm:border-b-0 justify-between sm:justify-center'}`}>
                            <span className="text-[11px] font-semibold italic text-neutral-700 text-center leading-tight">
                              {firstEx.categoryLabel || 'Auxiliar'}
                            </span>
                            {!isPrintClone && (
                              <span
                                className="sm:hidden font-sheet italic text-sm font-bold px-1.5 py-0.5 text-white"
                                style={{ backgroundColor: block.colorHex }}
                              >
                                {firstEx.code}
                              </span>
                            )}
                          </div>

                          <div className={`flex-1 flex flex-col justify-center ${isPrintClone ? 'px-3 py-1.5 gap-0.5' : 'px-3.5 py-2.5 gap-1.5'}`}>
                            {block.exercises.map((ex) => {
                              const hasVideo = Boolean(ex.youtubeVideoId);
                              const openAuxVideo = () => {
                                if (!hasVideo || !onPreviewVideo) return;
                                onPreviewVideo({
                                  title: ex.name,
                                  category: ex.categoryLabel || 'Auxiliar',
                                  youtubeVideoId: ex.youtubeVideoId,
                                  youtubeSearchQuery: ex.youtubeSearchQuery,
                                  cue: ex.coachCue,
                                  steps: ex.steps,
                                });
                              };

                              return (
                                <div key={ex.id} className="w-full">
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="min-w-0 flex-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                      <span className={`font-sans italic font-bold text-[#111315] leading-snug ${isPrintClone ? 'text-[12.5px]' : 'text-sm'}`}>
                                        - {ex.name}
                                      </span>
                                      {(ex.linkedExercises || []).map((lnk) => (
                                        <span
                                          key={lnk.id}
                                          className={`font-sans italic font-semibold text-neutral-700 leading-snug ${isPrintClone ? 'text-[11.5px]' : 'text-xs'}`}
                                        >
                                          - {lnk.name}
                                          {lnk.dose ? ` ${lnk.dose}` : ''}
                                        </span>
                                      ))}
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      {ex.dose && (
                                        <span className={`font-mono tabular-nums font-bold text-[#111315] whitespace-nowrap ${isPrintClone ? 'text-[11.5px]' : 'text-xs'}`}>
                                          {ex.dose}
                                        </span>
                                      )}
                                      {hasVideo && (
                                        isPrintClone ? (
                                          <span
                                            className="inline-flex items-center justify-center w-4 h-4 rounded border border-neutral-400 text-neutral-700"
                                            aria-label="Tiene video"
                                          >
                                            <Play className="w-2 h-2 fill-current" />
                                          </span>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={openAuxVideo}
                                            title={`Ver video de ${ex.name}`}
                                            aria-label={`Ver video de ${ex.name}`}
                                            className="no-print inline-flex items-center justify-center w-6 h-6 rounded border border-neutral-300 bg-[#FAFAFA] hover:border-[#005cf8] hover:bg-[#EEF4FF] transition-colors"
                                            style={{ color: block.colorHex }}
                                          >
                                            <Play className="w-2.5 h-2.5 fill-current" />
                                          </button>
                                        )
                                      )}
                                    </div>
                                  </div>
                                  {ex.coachCue && (
                                    <p className={`italic text-neutral-600 leading-snug pl-2.5 ${isPrintClone ? 'text-[10px]' : 'text-[11px]'}`}>
                                      {ex.coachCue}
                                    </p>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Same Weekly Table Format as B1/B2 */}
                        <div className={isPrintClone ? '' : 'overflow-x-auto'}>
                          <table className={`w-full border-collapse table-fixed ${isPrintClone ? '' : 'min-w-[560px]'}`}>
                            <colgroup>
                              <col className={isPrintClone ? 'w-[104px]' : 'w-[116px]'} />
                              <col className={isPrintClone ? 'w-[10%]' : 'w-[58px]'} />
                              <col className={isPrintClone ? 'w-[10%]' : 'w-[54px]'} />
                              <col className={isPrintClone ? 'w-[10%]' : 'w-[58px]'} />
                              <col className={isPrintClone ? 'w-[10%]' : 'w-[54px]'} />
                              <col className={isPrintClone ? 'w-[11%]' : 'w-[64px]'} />
                              <col className={isPrintClone ? 'w-[11%]' : 'w-[64px]'} />
                              <col className={isPrintClone ? 'w-[11%]' : 'w-[64px]'} />
                              <col className={isPrintClone ? 'w-[11%]' : 'w-[64px]'} />
                            </colgroup>
                            <tbody>
                              {tableWeeks.map((w) => {
                                const logId = makeWeightLogId(day.dayCode, firstEx.id, w.weekLabel);
                                const existing = findLog(weightLogs, day.dayCode, firstEx.id, w.weekLabel);
                                const rowDraft = drafts[logId] || {
                                  kg1: existing?.kg1 || '',
                                  kg2: existing?.kg2 || '',
                                  kg3: existing?.kg3 || '',
                                  kg4: existing?.kg4 || '',
                                };

                                return (
                                  <tr key={w.weekLabel} className="border-b border-neutral-800 last:border-b-0">
                                    <td className={`bg-[#111315] text-white font-sheet italic font-bold tracking-wider border-r border-neutral-700 whitespace-nowrap ${isPrintClone ? 'text-[11px] px-2 py-0.5' : 'text-xs sm:text-[13px] px-2.5 py-1.5'}`}>
                                      {w.weekLabel}
                                    </td>
                                    <td className={`text-center font-mono tabular-nums font-medium text-[#111315] border-r border-neutral-400 ${isPrintClone ? 'text-[11px] py-0.5' : 'text-xs sm:text-[13px] py-1.5'}`}>
                                      {w.sets}
                                    </td>
                                    <td className={`text-center font-mono tabular-nums font-medium text-[#111315] border-r border-neutral-400 ${isPrintClone ? 'text-[11px] py-0.5' : 'text-xs sm:text-[13px] py-1.5'}`}>
                                      {w.reps}
                                    </td>
                                    <td className={`text-center font-mono tabular-nums font-medium text-[#111315] border-r border-neutral-400 ${isPrintClone ? 'text-[11px] py-0.5' : 'text-xs sm:text-[13px] py-1.5'}`}>
                                      {w.rest}
                                    </td>
                                    <td className={`text-center font-mono tabular-nums font-medium text-[#111315] border-r border-neutral-800 ${isPrintClone ? 'text-[11px] py-0.5' : 'text-xs sm:text-[13px] py-1.5'}`}>
                                      {w.rirOrPct || '—'}
                                    </td>
                                    {(['kg1', 'kg2', 'kg3', 'kg4'] as const).map((field) => (
                                      <td
                                        key={field}
                                        className="p-0 border-r border-neutral-400 last:border-r-0 bg-white focus-within:bg-[#FDF8FA]"
                                      >
                                        {isPrintClone ? (
                                          <div className="h-[22px] flex items-center justify-center font-mono tabular-nums text-[11px] font-semibold text-[#111315]">
                                            {existing?.[field] || ''}
                                          </div>
                                        ) : (
                                          <input
                                            type="text"
                                            inputMode="decimal"
                                            aria-label={`${firstEx.name} ${w.weekLabel} ${field.toUpperCase()}`}
                                            placeholder="—"
                                            value={rowDraft[field]}
                                            onChange={(e) => updateDraftCell(logId, field, e.target.value)}
                                            onBlur={() => commitRow(firstEx, w.weekLabel)}
                                            onKeyDown={(e) => {
                                              if (e.key === 'Enter') {
                                                (e.target as HTMLInputElement).blur();
                                              }
                                            }}
                                            className="w-full h-9 sm:h-8 text-center font-mono tabular-nums text-xs sm:text-[13px] font-semibold text-[#111315] placeholder:text-neutral-300 bg-transparent focus:outline-none focus:ring-1 focus:ring-inset focus:ring-[#111315]"
                                          />
                                        )}
                                      </td>
                                    ))}
                                  </tr>
                                );
                              })}

                              <tr className={`bg-[#111315] text-white font-sheet italic font-bold tracking-wider uppercase ${isPrintClone ? 'text-[10px]' : 'text-xs'}`}>
                                <td className={`border-r border-neutral-700 font-sans not-italic font-normal text-neutral-400 ${isPrintClone ? 'px-2 py-0.5 text-[9px]' : 'px-2.5 py-1 text-[10px]'}`}>
                                  {rowCount === 1 ? 'SEMANA 1-4' : ''}
                                </td>
                                <td className={`text-center border-r border-neutral-700 ${isPrintClone ? 'py-0.5' : 'py-1'}`}>SERIES</td>
                                <td className={`text-center border-r border-neutral-700 ${isPrintClone ? 'py-0.5' : 'py-1'}`}>REPS</td>
                                <td className={`text-center border-r border-neutral-700 ${isPrintClone ? 'py-0.5' : 'py-1'}`}>PAUSA</td>
                                <td className={`text-center border-r border-neutral-700 ${isPrintClone ? 'py-0.5' : 'py-1'}`}>{metricHeader}</td>
                                <td className={`text-center border-r border-neutral-700 ${isPrintClone ? 'py-0.5' : 'py-1'}`}>Kg 1</td>
                                <td className={`text-center border-r border-neutral-700 ${isPrintClone ? 'py-0.5' : 'py-1'}`}>Kg 2</td>
                                <td className={`text-center border-r border-neutral-700 ${isPrintClone ? 'py-0.5' : 'py-1'}`}>Kg 3</td>
                                <td className={`text-center ${isPrintClone ? 'py-0.5' : 'py-1'}`}>Kg 4</td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </div>

                      {/* Right-side vertical colored block stripe with white italic index number */}
                      <div
                        className={`${isPrintClone ? 'flex w-8' : 'hidden sm:flex w-10'} shrink-0 items-center justify-center border-l border-neutral-800`}
                        style={{ backgroundColor: block.colorHex }}
                        aria-hidden="true"
                      >
                        <span className={`font-sheet italic font-extrabold text-white tracking-wider ${isPrintClone ? 'text-sm' : 'text-base'}`}>
                          {firstEx.code}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })()
            ) : (
            <div className="border-t border-l border-neutral-800">
              {block.exercises.map((ex, exIndex) => {
                const metricHeader = ex.metricHeader || 'RIR*';
                const rowCount = ex.weeks.length;
                const linkedList = ex.linkedExercises || [];
                const savedBestKg = weightLogs
                  .filter((l) => l.exerciseKey === ex.id)
                  .flatMap((l) => [l.kg1, l.kg2, l.kg3, l.kg4])
                  .map(parseNumericWeight)
                  .reduce((max, n) => (n > max ? n : max), 0);

                return (
                  <div
                    key={ex.id}
                    className={`flex items-stretch ${exIndex > 0 ? 'border-t-2 border-neutral-900' : ''}`}
                  >
                    {/* Main grid content area */}
                    <div className="flex-1 min-w-0 flex flex-col">
                      {/* Top Exercise Header Row: Left category label + centered italic title & coach cue */}
                      <div className={`flex border-b border-neutral-800 ${isPrintClone ? 'flex-row' : 'flex-col sm:flex-row'}`}>
                        <div className={`shrink-0 flex items-center bg-[#FAFAFA] border-neutral-800 ${isPrintClone ? 'w-[104px] px-2 py-1.5 border-r justify-center' : 'sm:w-[116px] px-2.5 py-2.5 sm:border-r border-b sm:border-b-0 justify-between sm:justify-center'}`}>
                          <span className="text-[11px] font-semibold italic text-neutral-700 text-center leading-tight">
                            {ex.categoryLabel}
                          </span>
                          {!isPrintClone && (
                            <span
                              className="sm:hidden font-sheet italic text-sm font-bold px-1.5 py-0.5 text-white"
                              style={{ backgroundColor: block.colorHex }}
                            >
                              {ex.code}
                            </span>
                          )}
                        </div>

                        <div className={`flex-1 flex items-center justify-between gap-3 ${isPrintClone ? 'px-2.5 py-1.5' : 'px-3 py-2.5'}`}>
                          <div className="flex-1 text-center">
                            {linkedList.length > 0 ? (
                              <div className={`flex flex-wrap items-center justify-center gap-x-4 gap-y-0.5 ${isPrintClone ? 'text-[12.5px]' : 'text-sm sm:text-[15px]'}`}>
                                {isPrintClone ? (
                                  <span className="font-sans italic font-bold text-[#111315] leading-tight">
                                    - {ex.name}
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => onOpenExercise(ex, day.dayCode, block.colorHex)}
                                    className="font-sans italic font-bold text-[#111315] hover:underline decoration-1 underline-offset-2 leading-snug"
                                  >
                                    - {ex.name}
                                  </button>
                                )}
                                {linkedList.map((lnk) => (
                                  <span
                                    key={lnk.id}
                                    className="inline-flex items-center gap-1 font-sans italic font-bold text-[#111315] leading-tight"
                                  >
                                    <span>
                                      - {lnk.name}
                                      {lnk.dose ? ` ${lnk.dose}` : ''}
                                    </span>
                                    {!isPrintClone && lnk.youtubeVideoId && onPreviewVideo && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onPreviewVideo({
                                            title: lnk.name,
                                            category: ex.categoryLabel,
                                            youtubeVideoId: lnk.youtubeVideoId,
                                            youtubeSearchQuery: lnk.youtubeSearchQuery,
                                            cue: lnk.coachCue,
                                            steps: lnk.steps,
                                          })
                                        }
                                        title={`Ver video de ${lnk.name}`}
                                        aria-label={`Ver video de ${lnk.name}`}
                                        className="no-print inline-flex items-center justify-center w-5 h-5 rounded border border-neutral-300 bg-white text-[#005cf8] hover:border-[#005cf8]"
                                      >
                                        <Play className="w-2.5 h-2.5 fill-current" />
                                      </button>
                                    )}
                                  </span>
                                ))}
                              </div>
                            ) : isPrintClone ? (
                              <span className="font-sans italic font-bold text-[13px] text-[#111315] text-center leading-tight block">
                                {ex.name}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onOpenExercise(ex, day.dayCode, block.colorHex)}
                                className="font-sans italic font-bold text-sm sm:text-[15px] text-[#111315] hover:underline decoration-1 underline-offset-2 text-center leading-snug"
                              >
                                {ex.name}
                              </button>
                            )}
                            {ex.coachCue && (
                              <p className={`italic text-neutral-600 leading-snug ${isPrintClone ? 'text-[10.5px] mt-0.5' : 'text-xs mt-0.5'}`}>
                                {ex.coachCue}
                              </p>
                            )}
                          </div>

                          {/* Technique & Progress quick trigger (hidden in print) */}
                          <div className="no-print flex items-center gap-1.5 shrink-0">
                            {savedBestKg > 0 && (
                              <button
                                type="button"
                                onClick={() => onOpenExercise(ex, day.dayCode, block.colorHex)}
                                title="Ver historial de progreso"
                                className="hidden md:inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono tabular-nums font-medium text-neutral-700 bg-neutral-100 hover:bg-neutral-200 transition-colors whitespace-nowrap shrink-0"
                              >
                                <TrendingUp className="w-3 h-3" />
                                PR {savedBestKg}kg
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onOpenExercise(ex, day.dayCode, block.colorHex)}
                              title="Ver técnica visual e historial"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-neutral-300 bg-white text-[#111315] hover:border-[#111315] transition-colors whitespace-nowrap shrink-0 min-h-[34px]"
                            >
                              <Eye className="w-3.5 h-3.5" style={{ color: block.colorHex }} />
                              <span className="hidden sm:inline">Técnica</span>
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Responsive scrollable table matching the exact PDF mini-table */}
                      <div className={isPrintClone ? '' : 'overflow-x-auto'}>
                        <table className={`w-full border-collapse table-fixed ${isPrintClone ? '' : 'min-w-[560px]'}`}>
                          <colgroup>
                            <col className={isPrintClone ? 'w-[104px]' : 'w-[116px]'} />
                            <col className={isPrintClone ? 'w-[10%]' : 'w-[58px]'} />
                            <col className={isPrintClone ? 'w-[10%]' : 'w-[54px]'} />
                            <col className={isPrintClone ? 'w-[10%]' : 'w-[58px]'} />
                            <col className={isPrintClone ? 'w-[10%]' : 'w-[54px]'} />
                            <col className={isPrintClone ? 'w-[11%]' : 'w-[64px]'} />
                            <col className={isPrintClone ? 'w-[11%]' : 'w-[64px]'} />
                            <col className={isPrintClone ? 'w-[11%]' : 'w-[64px]'} />
                            <col className={isPrintClone ? 'w-[11%]' : 'w-[64px]'} />
                          </colgroup>
                          <tbody>
                            {ex.weeks.map((w) => {
                              const logId = makeWeightLogId(day.dayCode, ex.id, w.weekLabel);
                              const existing = findLog(weightLogs, day.dayCode, ex.id, w.weekLabel);
                              const rowDraft = drafts[logId] || {
                                kg1: existing?.kg1 || '',
                                kg2: existing?.kg2 || '',
                                kg3: existing?.kg3 || '',
                                kg4: existing?.kg4 || '',
                              };
                              const isSaving = savingKey === logId;
                              const isSaved = lastSavedKey === logId;

                              return (
                                <tr key={w.weekLabel} className="border-b border-neutral-800 last:border-b-0">
                                  {/* SEMANA X black italic cell */}
                                  <td className={`bg-[#111315] text-white font-sheet italic font-bold tracking-wider border-r border-neutral-700 whitespace-nowrap ${isPrintClone ? 'text-[11px] px-2 py-0.5' : 'text-xs sm:text-[13px] px-2.5 py-1.5'}`}>
                                    <div className="flex items-center justify-between gap-1">
                                      <span>{w.weekLabel}</span>
                                      {!isPrintClone && isSaved && (
                                        <Check className="no-print w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                      )}
                                      {!isPrintClone && isSaving && (
                                        <span className="no-print text-[10px] font-sans not-italic font-normal text-neutral-300">
                                          ...
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  {/* Prescription cells */}
                                  <td className={`text-center font-mono tabular-nums font-medium text-[#111315] border-r border-neutral-400 ${isPrintClone ? 'text-[11px] py-0.5' : 'text-xs sm:text-[13px] py-1.5'}`}>
                                    {w.sets}
                                  </td>
                                  <td className={`text-center font-mono tabular-nums font-medium text-[#111315] border-r border-neutral-400 ${isPrintClone ? 'text-[11px] py-0.5' : 'text-xs sm:text-[13px] py-1.5'}`}>
                                    {w.reps}
                                  </td>
                                  <td className={`text-center font-mono tabular-nums font-medium text-[#111315] border-r border-neutral-400 ${isPrintClone ? 'text-[11px] py-0.5' : 'text-xs sm:text-[13px] py-1.5'}`}>
                                    {w.rest}
                                  </td>
                                  <td className={`text-center font-mono tabular-nums font-medium text-[#111315] border-r border-neutral-800 ${isPrintClone ? 'text-[11px] py-0.5' : 'text-xs sm:text-[13px] py-1.5'}`}>
                                    {w.rirOrPct || '—'}
                                  </td>
                                  {/* Editable Kg 1..4 cells */}
                                  {(['kg1', 'kg2', 'kg3', 'kg4'] as const).map((field) => (
                                    <td
                                      key={field}
                                      className="p-0 border-r border-neutral-400 last:border-r-0 bg-white focus-within:bg-[#FDF8FA]"
                                    >
                                      {isPrintClone ? (
                                        <div className="h-[22px] flex items-center justify-center font-mono tabular-nums text-[11px] font-semibold text-[#111315]">
                                          {existing?.[field] || ''}
                                        </div>
                                      ) : (
                                        <input
                                          type="text"
                                          inputMode="decimal"
                                          aria-label={`${ex.name} ${w.weekLabel} ${field.toUpperCase()}`}
                                          placeholder="—"
                                          value={rowDraft[field]}
                                          onChange={(e) => updateDraftCell(logId, field, e.target.value)}
                                          onBlur={() => commitRow(ex, w.weekLabel)}
                                          onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                              (e.target as HTMLInputElement).blur();
                                            }
                                          }}
                                          className="w-full h-9 sm:h-8 text-center font-mono tabular-nums text-xs sm:text-[13px] font-semibold text-[#111315] placeholder:text-neutral-300 bg-transparent focus:outline-none focus:ring-1 focus:ring-inset focus:ring-[#111315]"
                                        />
                                      )}
                                    </td>
                                  ))}
                                </tr>
                              );
                            })}

                            {/* Bottom Black Header Bar matching the attached PDF */}
                            <tr className={`bg-[#111315] text-white font-sheet italic font-bold tracking-wider uppercase ${isPrintClone ? 'text-[10px]' : 'text-xs'}`}>
                              <td className={`border-r border-neutral-700 font-sans not-italic font-normal text-neutral-400 ${isPrintClone ? 'px-2 py-0.5 text-[9px]' : 'px-2.5 py-1 text-[10px]'}`}>
                                {rowCount === 1 ? 'SEMANA 1-4' : ''}
                              </td>
                              <td className={`text-center border-r border-neutral-700 ${isPrintClone ? 'py-0.5' : 'py-1'}`}>SERIES</td>
                              <td className={`text-center border-r border-neutral-700 ${isPrintClone ? 'py-0.5' : 'py-1'}`}>REPS</td>
                              <td className={`text-center border-r border-neutral-700 ${isPrintClone ? 'py-0.5' : 'py-1'}`}>PAUSA</td>
                              <td className={`text-center border-r border-neutral-700 ${isPrintClone ? 'py-0.5' : 'py-1'}`}>{metricHeader}</td>
                              <td className={`text-center border-r border-neutral-700 ${isPrintClone ? 'py-0.5' : 'py-1'}`}>Kg 1</td>
                              <td className={`text-center border-r border-neutral-700 ${isPrintClone ? 'py-0.5' : 'py-1'}`}>Kg 2</td>
                              <td className={`text-center border-r border-neutral-700 ${isPrintClone ? 'py-0.5' : 'py-1'}`}>Kg 3</td>
                              <td className={`text-center ${isPrintClone ? 'py-0.5' : 'py-1'}`}>Kg 4</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Right-side vertical colored block stripe with white italic index number (01, 02, 03...) */}
                    <div
                      className={`${isPrintClone ? 'flex w-8' : 'hidden sm:flex w-10'} shrink-0 items-center justify-center border-l border-neutral-800`}
                      style={{ backgroundColor: block.colorHex }}
                      aria-hidden="true"
                    >
                      <span className={`font-sheet italic font-extrabold text-white tracking-wider ${isPrintClone ? 'text-sm' : 'text-base'}`}>
                        {ex.code}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
            )}
          </section>
        ))}
      </div>

      {/* Sheet footer: in PDF show only compact REACTIVE logo at bottom-right */}
      {isPrintClone ? (
        <footer className="mt-2.5 flex justify-end">
          <img
            src="/assets/brand/reactive_logo_dark.png"
            alt="REACTIVE"
            className="h-3.5 w-auto object-contain opacity-85"
          />
        </footer>
      ) : (
        <footer className="border-t border-neutral-200 flex items-center justify-between gap-2 text-neutral-500 flex-wrap mt-8 pt-4 text-[11px]">
          <span>
            Reactive Training Club · {client.objective}
          </span>
          <span className="font-mono tabular-nums">
            Próximo vencimiento: {formatDateEs(client.nextDueDate)}
          </span>
        </footer>
      )}
    </article>
  );
};

// ---------- Friendly On-Screen Interactive Routine View ----------

interface InteractiveDayViewProps extends DaySheetContentProps {
  selectedWeek: string;
  onTriggerPrint?: () => void;
}

const InteractiveDayView: React.FC<InteractiveDayViewProps> = ({
  client,
  day,
  selectedWeek,
  weightLogs,
  onSaveWeightRow,
  onOpenExercise,
  onPreviewVideo,
  onTriggerPrint,
  savingKey,
}) => {
  const [drafts, setDrafts] = useState<Record<string, RowDraft>>({});
  const [manualOverrides, setManualOverrides] = useState<Record<string, boolean>>({});
  const focusedLogIdRef = React.useRef<string | null>(null);
  const autoSaveTimersRef = React.useRef<Record<string, number>>({});

  useEffect(() => {
    setManualOverrides({});
  }, [day.id]);

  useEffect(() => {
    return () => {
      for (const id of Object.values(autoSaveTimersRef.current)) {
        window.clearTimeout(id);
      }
    };
  }, []);

  useEffect(() => {
    setDrafts((prev) => {
      const next: Record<string, RowDraft> = {};
      for (const block of day.blocks) {
        for (const ex of block.exercises) {
          for (const w of ex.weeks) {
            const id = makeWeightLogId(day.dayCode, ex.id, w.weekLabel);
            if (focusedLogIdRef.current === id && prev[id]) {
              next[id] = prev[id];
            } else {
              const existing = findLog(weightLogs, day.dayCode, ex.id, w.weekLabel);
              next[id] = {
                kg1: existing?.kg1 || '',
                kg2: existing?.kg2 || '',
                kg3: existing?.kg3 || '',
                kg4: existing?.kg4 || '',
              };
            }
          }
        }
      }
      return next;
    });
  }, [day, weightLogs]);

  const updateDraftCell = (logId: string, field: keyof RowDraft, value: string): string => {
    const sanitized = value.replace(/[^0-9.,]/g, '').slice(0, 6);
    setManualOverrides((prev) => {
      if (prev[logId] === undefined) return prev;
      const copy = { ...prev };
      delete copy[logId];
      return copy;
    });
    setDrafts((prev) => ({
      ...prev,
      [logId]: {
        ...(prev[logId] || { kg1: '', kg2: '', kg3: '', kg4: '' }),
        [field]: sanitized,
      },
    }));
    return sanitized;
  };

  const commitRow = async (
    ex: ExerciseItem,
    weekLabel: string,
    overrideDraft?: RowDraft,
  ) => {
    const id = makeWeightLogId(day.dayCode, ex.id, weekLabel);
    if (autoSaveTimersRef.current[id]) {
      window.clearTimeout(autoSaveTimersRef.current[id]);
      delete autoSaveTimersRef.current[id];
    }
    const existing = findLog(weightLogs, day.dayCode, ex.id, weekLabel);
    const draft = overrideDraft || drafts[id] || { kg1: '', kg2: '', kg3: '', kg4: '' };

    const unchanged =
      (existing?.kg1 || '') === draft.kg1 &&
      (existing?.kg2 || '') === draft.kg2 &&
      (existing?.kg3 || '') === draft.kg3 &&
      (existing?.kg4 || '') === draft.kg4;

    if (unchanged) return;

    const hasAnyWeight = [draft.kg1, draft.kg2, draft.kg3, draft.kg4].some(
      (v) => v.trim().length > 0 && parseNumericWeight(v) >= 0,
    );

    await onSaveWeightRow({
      id: existing?.id || id,
      dni: client.dni,
      exerciseKey: ex.id,
      exerciseName: ex.name,
      dayCode: day.dayCode,
      weekLabel,
      kg1: draft.kg1,
      kg2: draft.kg2,
      kg3: draft.kg3,
      kg4: draft.kg4,
      completed: hasAnyWeight,
      rpe: existing?.rpe || '',
      notes: existing?.notes || '',
      recordedAt: existing?.recordedAt || new Date().toISOString().split('T')[0],
    });
  };

  const handleToggleWeekCheck = async (
    ex: ExerciseItem,
    weekLabel: string,
    currentlyDone: boolean,
  ) => {
    const logId = makeWeightLogId(day.dayCode, ex.id, weekLabel);
    if (autoSaveTimersRef.current[logId]) {
      window.clearTimeout(autoSaveTimersRef.current[logId]);
      delete autoSaveTimersRef.current[logId];
    }
    const nextDone = !currentlyDone;
    setManualOverrides((prev) => ({ ...prev, [logId]: nextDone }));

    const existing = findLog(weightLogs, day.dayCode, ex.id, weekLabel);
    const draft = drafts[logId] || {
      kg1: existing?.kg1 || '',
      kg2: existing?.kg2 || '',
      kg3: existing?.kg3 || '',
      kg4: existing?.kg4 || '',
    };

    try {
      await onSaveWeightRow({
        id: existing?.id || logId,
        dni: client.dni,
        exerciseKey: ex.id,
        exerciseName: ex.name,
        dayCode: day.dayCode,
        weekLabel,
        kg1: draft.kg1,
        kg2: draft.kg2,
        kg3: draft.kg3,
        kg4: draft.kg4,
        completed: nextDone,
        rpe: existing?.rpe || '',
        notes: existing?.notes || '',
        recordedAt: existing?.recordedAt || new Date().toISOString().split('T')[0],
      });
    } finally {
      setManualOverrides((prev) => {
        const copy = { ...prev };
        delete copy[logId];
        return copy;
      });
    }
  };

  const scheduleRowCommit = (
    ex: ExerciseItem,
    weekLabel: string,
    logId: string,
    field: keyof RowDraft,
    nextVal: string,
  ) => {
    if (autoSaveTimersRef.current[logId]) {
      window.clearTimeout(autoSaveTimersRef.current[logId]);
    }
    const baseDraft = drafts[logId] || { kg1: '', kg2: '', kg3: '', kg4: '' };
    const nextDraft: RowDraft = { ...baseDraft, [field]: nextVal };
    autoSaveTimersRef.current[logId] = window.setTimeout(() => {
      void commitRow(ex, weekLabel, nextDraft);
    }, 600);
  };

  return (
    <div className="space-y-6">
      {/* Training Blocks: Colored Block Header + Vertical Line Connector + Floating White Exercise Cards */}
      <div className="space-y-7">
        {day.blocks.length === 0 && onTriggerPrint && (
          <div className="flex justify-end px-0.5">
            <button
              type="button"
              onClick={onTriggerPrint}
              className="group inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-neutral-300/90 bg-white/90 hover:bg-white hover:border-[#005cf8]/60 text-xs font-medium text-neutral-600 hover:text-[#111315] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5 text-neutral-400 group-hover:text-[#005cf8] transition-colors" />
              Imprimir PDF
            </button>
          </div>
        )}
        {day.blocks.map((block, blockIndex) => (
          <section key={block.id} className="space-y-3">
            {/* Block Header Row: Colored Block Pill left + Subtle PDF Print Button on first block */}
            <div className="flex items-center justify-between gap-3 px-0.5">
              <span
                className="inline-flex items-center px-3 py-1 rounded-md text-white font-sheet italic text-lg sm:text-xl font-extrabold uppercase tracking-wider leading-none shadow-xs"
                style={{ backgroundColor: block.colorHex }}
              >
                {block.label}
              </span>
              {blockIndex === 0 && onTriggerPrint && (
                <button
                  type="button"
                  onClick={onTriggerPrint}
                  className="group inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-neutral-300/90 bg-white/90 hover:bg-white hover:border-[#005cf8]/60 text-xs font-medium text-neutral-600 hover:text-[#111315] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all whitespace-nowrap shrink-0"
                >
                  <Printer className="w-3.5 h-3.5 text-neutral-400 group-hover:text-[#005cf8] transition-colors" />
                  Imprimir PDF
                </button>
              )}
            </div>

            {/* Exercises Stack with Continuous Colored Vertical Line & Week Checkmarks */}
            {isListModeBlock(block) ? (
              <div className="relative pl-7 sm:pl-8">
                <span
                  aria-hidden="true"
                  className="absolute left-[11px] top-4 bottom-4 w-[2px] rounded-full opacity-85"
                  style={{ backgroundColor: block.colorHex }}
                />
                <span
                  aria-hidden="true"
                  className="absolute left-[6px] top-5 w-3 h-3 rounded-full border-2 border-[#F6F7F8] shadow-xs"
                  style={{ backgroundColor: block.colorHex }}
                />
                <div className="bg-white border border-neutral-200 rounded-xl shadow-sm overflow-hidden divide-y divide-neutral-200/80">
                  {block.exercises.map((ex) => {
                    const hasVideo = Boolean(ex.youtubeVideoId);
                    const openAuxVideo = () => {
                      if (!hasVideo) return;
                      if (onPreviewVideo) {
                        onPreviewVideo({
                          title: ex.name,
                          category: ex.categoryLabel || 'Auxiliar',
                          youtubeVideoId: ex.youtubeVideoId,
                          youtubeSearchQuery: ex.youtubeSearchQuery,
                          cue: ex.coachCue,
                          steps: ex.steps,
                        });
                      } else {
                        onOpenExercise(ex, day.dayCode, block.colorHex);
                      }
                    };

                    return (
                      <div
                        key={ex.id}
                        className="px-4 py-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                            {hasVideo ? (
                              <button
                                type="button"
                                onClick={openAuxVideo}
                                className="text-left text-sm sm:text-[15px] font-semibold text-[#111315] hover:text-[#005cf8] transition-colors leading-snug"
                              >
                                {ex.name}
                              </button>
                            ) : (
                              <span className="text-sm sm:text-[15px] font-semibold text-[#111315] leading-snug">
                                {ex.name}
                              </span>
                            )}
                            {(ex.linkedExercises || []).map((lnk) => (
                              <span
                                key={lnk.id}
                                className="inline-flex items-center gap-1 text-xs sm:text-[13px] italic font-medium text-neutral-700"
                              >
                                <span>
                                  - {lnk.name}
                                  {lnk.dose ? ` ${lnk.dose}` : ''}
                                </span>
                                {lnk.youtubeVideoId && onPreviewVideo && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onPreviewVideo({
                                        title: lnk.name,
                                        category: ex.categoryLabel,
                                        youtubeVideoId: lnk.youtubeVideoId,
                                        youtubeSearchQuery: lnk.youtubeSearchQuery,
                                        cue: lnk.coachCue,
                                        steps: lnk.steps,
                                      })
                                    }
                                    aria-label={`Ver video de ${lnk.name}`}
                                    title={`Ver video de ${lnk.name}`}
                                    className="inline-flex items-center justify-center w-6 h-6 rounded border border-neutral-200 bg-[#FAFAFA] hover:border-[#005cf8] hover:bg-[#EEF4FF] transition-colors"
                                  >
                                    <Play
                                      className="w-3 h-3 fill-current"
                                      style={{ color: block.colorHex }}
                                    />
                                  </button>
                                )}
                              </span>
                            ))}
                          </div>
                          {ex.coachCue && (
                            <p className="mt-0.5 text-xs italic text-neutral-500 leading-snug">
                              {ex.coachCue}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          {ex.dose && (
                            <span className="font-mono tabular-nums text-xs sm:text-sm font-bold text-[#111315] whitespace-nowrap">
                              {ex.dose}
                            </span>
                          )}
                          {hasVideo && (
                            <button
                              type="button"
                              onClick={openAuxVideo}
                              aria-label={`Ver video de ${ex.name}`}
                              title="Ver video"
                              className="inline-flex items-center justify-center w-8 h-8 rounded-md border border-neutral-200 bg-[#FAFAFA] hover:border-[#005cf8] hover:bg-[#EEF4FF] transition-colors shrink-0"
                            >
                              <Play
                                className="w-3.5 h-3.5 fill-current"
                                style={{ color: block.colorHex }}
                              />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
            <div className="relative pl-7 sm:pl-8 space-y-3.5">
              <span
                aria-hidden="true"
                className="absolute left-[11px] top-6 bottom-8 w-[2px] rounded-full opacity-85"
                style={{ backgroundColor: block.colorHex }}
              />

              {block.exercises.map((ex) => {
                const metricHeader = ex.metricHeader || 'RIR*';
                const metricLabel =
                  metricHeader === '%'
                    ? 'Int.'
                    : metricHeader === 'INT.'
                    ? 'Int.'
                    : 'RIR';

                const visibleWeeks =
                  selectedWeek === 'ALL'
                    ? ex.weeks
                    : ex.weeks.filter((w) => w.weekLabel === selectedWeek);
                const weeksToRender = visibleWeeks.length > 0 ? visibleWeeks : ex.weeks;
                const linkedList = ex.linkedExercises || [];

                const savedBestKg = weightLogs
                  .filter((l) => l.exerciseKey === ex.id)
                  .flatMap((l) => [l.kg1, l.kg2, l.kg3, l.kg4])
                  .map(parseNumericWeight)
                  .reduce((max, n) => (n > max ? n : max), 0);

                return (
                  <div key={ex.id} className="relative">
                    {/* Exercise Connector Dot on the Vertical Line */}
                    <span
                      aria-hidden="true"
                      className="absolute -left-[22px] sm:-left-[26px] top-5 w-3 h-3 rounded-full border-2 border-[#F6F7F8] shadow-xs"
                      style={{ backgroundColor: block.colorHex }}
                    />

                    {/* Exercise Card */}
                    <div className="bg-white border border-neutral-200 rounded-xl shadow-sm p-3.5 sm:p-4 space-y-3">
                      {/* Exercise Header: Compact Top Metadata + Smaller Video Icon + Centered Full-Width Title & Cue */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 text-xs min-w-0">
                            <span
                              className="inline-flex items-center justify-center px-2 py-0.5 rounded text-white font-sheet italic text-sm font-extrabold tracking-wide shrink-0"
                              style={{ backgroundColor: block.colorHex }}
                            >
                              {ex.code}
                            </span>
                            <span className="font-medium text-neutral-600">
                              {ex.categoryLabel}
                            </span>
                            {savedBestKg > 0 && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-lg border border-[#D4AF37] bg-[#FFFBEB] text-[#B45309] font-mono tabular-nums text-[11px] font-bold shrink-0">
                                PR {savedBestKg} kg
                              </span>
                            )}
                          </div>

                          {/* Smaller Icon-only Video / Technique Button */}
                          <button
                            type="button"
                            onClick={() => onOpenExercise(ex, day.dayCode, block.colorHex)}
                            aria-label={`Ver video e historial de ${ex.name}`}
                            title="Ver video e historial"
                            className="inline-flex items-center justify-center w-8 h-8 rounded-md border border-neutral-200 bg-[#FAFAFA] hover:border-[#005cf8] hover:bg-[#EEF4FF] transition-colors shrink-0"
                          >
                            <Play
                              className="w-3.5 h-3.5 fill-current"
                              style={{ color: block.colorHex }}
                            />
                          </button>
                        </div>

                        <div className="text-center px-1">
                          <button
                            type="button"
                            onClick={() => onOpenExercise(ex, day.dayCode, block.colorHex)}
                            className="w-full text-center text-base sm:text-[17px] font-bold text-[#111315] hover:text-[#005cf8] transition-colors leading-snug"
                          >
                            {ex.name}
                          </button>

                          {linkedList.length > 0 && (
                            <div className="mt-1.5 pt-1.5 border-t border-neutral-200/80 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5">
                              {linkedList.map((lnk) => (
                                <span
                                  key={lnk.id}
                                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#111315]"
                                >
                                  <span className="text-neutral-400 font-normal" aria-hidden="true">
                                    +
                                  </span>
                                  {lnk.youtubeVideoId && onPreviewVideo ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onPreviewVideo({
                                          title: lnk.name,
                                          category: ex.categoryLabel,
                                          youtubeVideoId: lnk.youtubeVideoId,
                                          youtubeSearchQuery: lnk.youtubeSearchQuery,
                                          cue: lnk.coachCue,
                                          steps: lnk.steps,
                                        })
                                      }
                                      className="hover:text-[#005cf8] transition-colors"
                                    >
                                      {lnk.name}
                                    </button>
                                  ) : (
                                    <span>{lnk.name}</span>
                                  )}
                                  {lnk.dose && (
                                    <span className="font-mono tabular-nums text-xs font-bold text-neutral-600">
                                      {lnk.dose}
                                    </span>
                                  )}
                                  {lnk.youtubeVideoId && onPreviewVideo && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onPreviewVideo({
                                          title: lnk.name,
                                          category: ex.categoryLabel,
                                          youtubeVideoId: lnk.youtubeVideoId,
                                          youtubeSearchQuery: lnk.youtubeSearchQuery,
                                          cue: lnk.coachCue,
                                          steps: lnk.steps,
                                        })
                                      }
                                      aria-label={`Ver video de ${lnk.name}`}
                                      title={`Ver video de ${lnk.name}`}
                                      className="inline-flex items-center justify-center w-6 h-6 rounded border border-neutral-200 bg-[#FAFAFA] hover:border-[#005cf8] hover:bg-[#EEF4FF] transition-colors shrink-0"
                                    >
                                      <Play
                                        className="w-2.5 h-2.5 fill-current"
                                        style={{ color: block.colorHex }}
                                      />
                                    </button>
                                  )}
                                </span>
                              ))}
                            </div>
                          )}

                          {ex.coachCue && (
                            <p className="mt-1 text-center text-xs sm:text-[13px] italic text-neutral-500 leading-relaxed max-w-2xl mx-auto">
                              {ex.coachCue}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Black Weekly Log Rows: SEMANA X + Compact Kg Inputs (no labels) + Prescription + Checkmark on Vertical Line */}
                      <div className="space-y-2">
                        {weeksToRender.map((w) => {
                          const logId = makeWeightLogId(day.dayCode, ex.id, w.weekLabel);
                          const existing = findLog(weightLogs, day.dayCode, ex.id, w.weekLabel);
                          const rowDraft = drafts[logId] || {
                            kg1: existing?.kg1 || '',
                            kg2: existing?.kg2 || '',
                            kg3: existing?.kg3 || '',
                            kg4: existing?.kg4 || '',
                          };
                          const isSaving = savingKey === logId;
                          const hasDraftNumbers = [
                            rowDraft.kg1,
                            rowDraft.kg2,
                            rowDraft.kg3,
                            rowDraft.kg4,
                          ].some((v) => v.trim().length > 0);
                          const savedDraftMatches =
                            (existing?.kg1 || '') === rowDraft.kg1 &&
                            (existing?.kg2 || '') === rowDraft.kg2 &&
                            (existing?.kg3 || '') === rowDraft.kg3 &&
                            (existing?.kg4 || '') === rowDraft.kg4;
                          const isWeekDone =
                            manualOverrides[logId] !== undefined
                              ? manualOverrides[logId]
                              : savedDraftMatches && existing !== undefined
                              ? Boolean(existing.completed)
                              : hasDraftNumbers;

                          return (
                            <div
                              key={w.weekLabel}
                              className="relative rounded-xl bg-[#111315] text-white px-2.5 py-2 sm:px-3.5 sm:py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2 lg:gap-4"
                            >
                              {/* Week Completion Checkmark Button positioned directly ON the Block's Vertical Line */}
                              <button
                                type="button"
                                onClick={() => void handleToggleWeekCheck(ex, w.weekLabel, isWeekDone)}
                                title={
                                  isWeekDone
                                    ? `${w.weekLabel}: completada (tocá para desmarcar)`
                                    : `${w.weekLabel}: tocá para marcar como hecha`
                                }
                                aria-pressed={isWeekDone}
                                aria-label={
                                  isWeekDone
                                    ? `Desmarcar ${w.weekLabel} de ${ex.name}`
                                    : `Marcar ${w.weekLabel} de ${ex.name} como completada`
                                }
                                className={`absolute -left-[43px] sm:-left-[49px] top-1/2 -translate-y-1/2 w-6 h-6 rounded-full border-2 flex items-center justify-center transition-all duration-200 z-10 cursor-pointer hover:scale-110 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005cf8] ${
                                  isWeekDone
                                    ? 'bg-[#16A34A] border-[#F6F7F8] text-white shadow-sm'
                                    : 'bg-white border-neutral-300 text-neutral-300 hover:border-[#16A34A] hover:text-[#16A34A]'
                                }`}
                              >
                                <Check className="w-3.5 h-3.5" strokeWidth={3} />
                              </button>

                              {/* SEMANA X + Compact White Kg Inputs right beside it */}
                              <div className="flex items-center justify-between lg:justify-start gap-2 sm:gap-3 min-w-0">
                                <div className="flex items-center gap-1 min-w-[64px] sm:min-w-[80px] shrink-0">
                                  <span className="font-sheet italic text-[11px] sm:text-sm font-extrabold uppercase tracking-wider text-white whitespace-nowrap">
                                    {w.weekLabel}
                                  </span>
                                  {isSaving && (
                                    <span className="text-[10px] text-neutral-400">
                                      ...
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                                  {(['kg1', 'kg2', 'kg3', 'kg4'] as const).map((field, idx) => (
                                    <input
                                      key={field}
                                      type="text"
                                      inputMode="decimal"
                                      aria-label={`${ex.name} ${w.weekLabel} Serie ${idx + 1} Kg`}
                                      placeholder="—"
                                      value={rowDraft[field]}
                                      onFocus={() => {
                                        focusedLogIdRef.current = logId;
                                      }}
                                      onChange={(e) => {
                                        const sanitized = updateDraftCell(logId, field, e.target.value);
                                        scheduleRowCommit(ex, w.weekLabel, logId, field, sanitized);
                                      }}
                                      onBlur={() => {
                                        if (focusedLogIdRef.current === logId) {
                                          focusedLogIdRef.current = null;
                                        }
                                        void commitRow(ex, w.weekLabel);
                                      }}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          (e.target as HTMLInputElement).blur();
                                        }
                                      }}
                                      className="w-[38px] sm:w-12 h-7 sm:h-8 rounded border border-white/25 bg-white text-center font-mono tabular-nums text-[11px] sm:text-xs font-bold text-[#111315] placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#005cf8] transition-shadow"
                                    />
                                  ))}
                                </div>
                              </div>

                              {/* Exact Series, Reps, Rest & RIR Prescription */}
                              <div className="flex flex-wrap items-center gap-x-2 text-[11px] sm:text-[13px] text-neutral-300 font-mono tabular-nums">
                                <span>
                                  <strong className="text-white">{w.sets}</strong> series
                                </span>
                                <span className="text-neutral-600" aria-hidden="true">·</span>
                                <span>
                                  <strong className="text-white">{w.reps}</strong> reps
                                </span>
                                <span className="text-neutral-600" aria-hidden="true">·</span>
                                <span>
                                  <strong className="text-white">{w.rest}</strong>
                                </span>
                                <span className="text-neutral-600" aria-hidden="true">·</span>
                                <span>
                                  {metricLabel}{' '}
                                  <strong className="text-white">{w.rirOrPct || '—'}</strong>
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            )}
          </section>
        ))}
      </div>

      {/* Quiet Footer Info */}
      <footer className="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500 px-1">
        <span>{client.objective}</span>
        <span className="font-mono tabular-nums">
          Próximo vencimiento: {formatDateEs(client.nextDueDate)}
        </span>
      </footer>
    </div>
  );
};

export const RoutineSheet: React.FC<RoutineSheetProps> = ({
  client,
  routines,
  cover: coverProp,
  activeDayCode,
  onSelectDay,
  selectedWeek = 'ALL',
  weightLogs,
  onSaveWeightRow,
  onOpenExercise,
  printScope,
  onChangePrintScope,
  onTriggerPrint,
  showPdfPreview = false,
  onClosePdfPreview,
  savingKey,
  lastSavedKey,
  todayCompleted = false,
  savingTodayAttendance = false,
  onToggleTodayAttendance,
}) => {
  const cover: PlanCoverData = useMemo(
    () =>
      coverProp
        ? { ...buildDefaultCover(client), ...coverProp, dni: client.dni }
        : buildDefaultCover(client),
    [client, coverProp],
  );
  const [sessionChecks, setSessionChecks] = useState<Record<string, boolean>>(() =>
    loadSessionChecks(client.dni),
  );
  const previewScrollRef = useRef<HTMLDivElement | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [printNotice, setPrintNotice] = useState<string | null>(null);
  const [previewVideo, setPreviewVideo] = useState<PreviewVideoState | null>(null);

  useEffect(() => {
    setSessionChecks(loadSessionChecks(client.dni));
  }, [client.dni, routines]);

  useEffect(() => {
    if (!showPdfPreview || !onClosePdfPreview) return;
    setPrintNotice(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClosePdfPreview();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showPdfPreview, onClosePdfPreview]);

  const handleDownloadPdf = async (autoFallback = false) => {
    if (!previewScrollRef.current || exportingPdf) return;
    setExportingPdf(true);
    setPrintNotice(null);
    try {
      const count = await exportPreviewPagesToPdf(
        previewScrollRef.current,
        `rutina_${client.fullName}_${printScope === 'all' ? 'completa' : activeDayCode}`,
      );
      setPrintNotice(
        autoFallback
          ? `La vista integrada bloquea la impresión directa, así que descargamos el PDF (${count} ${count === 1 ? 'carilla' : 'carillas'} A4) para que lo imprimas.`
          : `PDF descargado (${count} ${count === 1 ? 'carilla' : 'carillas'} A4).`,
      );
    } catch {
      setPrintNotice(
        'No se pudo generar el PDF automático. Probá abriendo la app en una pestaña nueva para imprimir.',
      );
    } finally {
      setExportingPdf(false);
    }
  };

  const handlePrintAction = async () => {
    setPrintNotice(null);
    const printed = await tryBrowserPrint();
    if (!printed) {
      await handleDownloadPdf(true);
    }
  };

  const handleToggleCheck = (key: string) => {
    setSessionChecks((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      saveSessionChecks(client.dni, next);
      return next;
    });
  };

  const isCoverActive = activeDayCode === 'CARATULA';
  const activeDay = routines.find((d) => d.dayCode === activeDayCode) || routines[0];

  if (!activeDay && !isCoverActive) {
    return (
      <div className="bg-white border border-neutral-200 p-10 text-center">
        <p className="font-sheet italic text-2xl font-bold text-[#111315]">
          Todavía no hay rutina cargada
        </p>
        <p className="mt-2 text-sm text-neutral-600">
          Pedile a tu coach que asigne tu planificación semanal desde el panel.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 print:space-y-0">
      {/* Interactive On-Screen Sheet */}
      <div className="no-print">
        {isCoverActive ? (
          <div className="space-y-3">
            <div className="flex justify-end px-0.5">
              <button
                type="button"
                onClick={onTriggerPrint}
                className="group inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-neutral-300/90 bg-white/90 hover:bg-white hover:border-[#005cf8]/60 text-xs font-medium text-neutral-600 hover:text-[#111315] shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all whitespace-nowrap shrink-0"
              >
                <Printer className="w-3.5 h-3.5 text-neutral-400 group-hover:text-[#005cf8] transition-colors" />
                Imprimir PDF
              </button>
            </div>
            <PlanCoverSheet
              client={client}
              cover={cover}
              routines={routines}
              sessionChecks={sessionChecks}
              onToggleCheck={handleToggleCheck}
              onSelectDay={onSelectDay}
              showCoverTable={false}
            />
          </div>
        ) : (
          activeDay && (
            <div className="space-y-4">
              <InteractiveDayView
                client={client}
                day={activeDay}
                selectedWeek={selectedWeek}
                weightLogs={weightLogs}
                onSaveWeightRow={onSaveWeightRow}
                onOpenExercise={onOpenExercise}
                onPreviewVideo={setPreviewVideo}
                onTriggerPrint={onTriggerPrint}
                savingKey={savingKey}
                lastSavedKey={lastSavedKey}
              />

              {onToggleTodayAttendance && (
                <section
                  aria-label="Completar entrenamiento de hoy"
                  className="bg-[#0A0A0C] text-white border border-white/10 rounded-xl px-4 py-3.5 sm:px-5 flex flex-wrap items-center justify-between gap-3 shadow-sm"
                >
                  <div>
                    <p className="text-sm font-semibold text-white">
                      {todayCompleted
                        ? 'Entrenamiento de hoy marcado como hecho'
                        : '¿Terminaste el entrenamiento de hoy?'}
                    </p>
                    <p className="text-xs text-neutral-400 mt-0.5">
                      Cuenta para tu racha semanal y contador aunque no completes todos los bloques.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={savingTodayAttendance}
                    onClick={() => void onToggleTodayAttendance(activeDay)}
                    className={`min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      todayCompleted
                        ? 'bg-emerald-500/20 border border-emerald-500/45 text-emerald-300 hover:bg-emerald-500/30'
                        : 'bg-[#005cf8] hover:bg-[#004ad1] text-white shadow-sm'
                    }`}
                  >
                    <Check className="w-4 h-4" strokeWidth={2.5} />
                    {savingTodayAttendance
                      ? 'Guardando...'
                      : todayCompleted
                      ? 'Día completado'
                      : 'Marcar día como hecho'}
                  </button>
                </section>
              )}
            </div>
          )
        )}
      </div>

      {/* Dedicated Print Output (off-screen on screen so PrintFitPage always measures true heights) */}
      <div className="print-staging">
        {(printScope === 'all' || isCoverActive) && (
          <PrintFitPage mode="print">
            <PlanCoverSheet
              client={client}
              cover={cover}
              routines={routines}
              sessionChecks={sessionChecks}
              isPrintClone
              showCoverTable
            />
          </PrintFitPage>
        )}
        {(printScope === 'all' ? routines : isCoverActive ? [] : activeDay ? [activeDay] : []).map(
          (day) => (
            <PrintFitPage key={day.id} mode="print">
              <DaySheetContent
                client={client}
                day={day}
                weightLogs={weightLogs}
                onSaveWeightRow={onSaveWeightRow}
                onOpenExercise={onOpenExercise}
                isPrintClone
                savingKey={null}
                lastSavedKey={null}
              />
            </PrintFitPage>
          ),
        )}
      </div>

      {/* Floating PDF Print Preview Modal */}
      {showPdfPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Vista previa para imprimir PDF"
          className="no-print fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-5"
          onClick={() => onClosePdfPreview?.()}
        >
          <div
            className="w-full max-w-5xl max-h-[94vh] bg-[#E5E7EB] border border-neutral-400 shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Bar directly above the preview pages */}
            <div className="bg-[#0A0A0C] text-white px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-white/15 shrink-0">
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="font-sheet italic text-base sm:text-lg font-extrabold uppercase tracking-wider">
                  Vista previa PDF
                </h3>
                <span className="text-[11px] font-mono text-neutral-400">
                  {(printScope === 'all' ? routines.length + 1 : 1)}{' '}
                  {(printScope === 'all' ? routines.length + 1 : 1) === 1 ? 'carilla A4' : 'carillas A4'} · 1 hoja por sección
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center bg-white/10 p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => onChangePrintScope('day')}
                    className={`px-2.5 py-1 font-medium transition-colors ${
                      printScope === 'day'
                        ? 'bg-white text-[#0A0A0C] font-semibold'
                        : 'text-neutral-300 hover:text-white'
                    }`}
                  >
                    Este día
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangePrintScope('all')}
                    className={`px-2.5 py-1 font-medium transition-colors ${
                      printScope === 'all'
                        ? 'bg-white text-[#0A0A0C] font-semibold'
                        : 'text-neutral-300 hover:text-white'
                    }`}
                  >
                    Semana completa
                  </button>
                </div>

                <button
                  type="button"
                  disabled={exportingPdf}
                  onClick={() => void handleDownloadPdf(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white text-[#0A0A0C] text-xs font-semibold hover:bg-neutral-200 transition-colors disabled:opacity-60"
                >
                  <Download className="w-3.5 h-3.5" />
                  {exportingPdf ? 'Generando...' : 'Descargar PDF'}
                </button>

                <button
                  type="button"
                  disabled={exportingPdf}
                  onClick={() => void handlePrintAction()}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-[#005cf8] text-white text-xs font-semibold hover:bg-[#004ad1] transition-colors disabled:opacity-60"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Imprimir
                </button>

                <button
                  type="button"
                  onClick={() => onClosePdfPreview?.()}
                  aria-label="Cerrar vista previa"
                  className="p-1.5 text-neutral-300 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {printNotice && (
              <div className="bg-[#EEF4FF] border-b border-[#005cf8]/25 px-4 sm:px-5 py-2 text-xs text-[#111315] flex items-center justify-between gap-3 shrink-0">
                <span>{printNotice}</span>
                <button
                  type="button"
                  onClick={() => setPrintNotice(null)}
                  className="text-neutral-500 hover:text-[#111315] text-[11px] font-medium shrink-0"
                >
                  Ocultar
                </button>
              </div>
            )}

            {/* Scrollable Paper Preview Area */}
            <div ref={previewScrollRef} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
              {(() => {
                const includeCover = printScope === 'all' || isCoverActive;
                const previewDays =
                  printScope === 'all'
                    ? routines
                    : isCoverActive
                    ? []
                    : activeDay
                    ? [activeDay]
                    : [];
                const totalPages = (includeCover ? 1 : 0) + previewDays.length;
                let pageNum = 0;

                return (
                  <>
                    {includeCover && (() => {
                      pageNum += 1;
                      return (
                        <div className="max-w-[773px] mx-auto space-y-1.5">
                          <p className="text-[11px] font-mono text-neutral-600 text-right">
                            Carilla {pageNum} de {totalPages} · Carátula y Entrada en calor
                          </p>
                          <PrintFitPage mode="preview">
                            <PlanCoverSheet
                              client={client}
                              cover={cover}
                              routines={routines}
                              sessionChecks={sessionChecks}
                              isPrintClone
                              showCoverTable
                            />
                          </PrintFitPage>
                        </div>
                      );
                    })()}

                    {previewDays.map((day) => {
                      pageNum += 1;
                      return (
                        <div key={`prev-${day.id}`} className="max-w-[773px] mx-auto space-y-1.5">
                          <p className="text-[11px] font-mono text-neutral-600 text-right">
                            Carilla {pageNum} de {totalPages} · {day.title}
                          </p>
                          <PrintFitPage mode="preview">
                            <DaySheetContent
                              client={client}
                              day={day}
                              weightLogs={weightLogs}
                              onSaveWeightRow={onSaveWeightRow}
                              onOpenExercise={onOpenExercise}
                              isPrintClone
                              savingKey={null}
                              lastSavedKey={null}
                            />
                          </PrintFitPage>
                        </div>
                      );
                    })}
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}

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
    </div>
  );
};

export interface PlanPdfPrintModalProps {
  client: ClientProfile;
  planTitle?: string;
  routines: RoutineDay[];
  cover?: PlanCoverData | null;
  weightLogs?: WeightLog[];
  initialScope?: string;
  onClose: () => void;
}

const noopSaveWeightRow = async () => {};
const noopOpenExercise = () => {};

export const PlanPdfPrintModal: React.FC<PlanPdfPrintModalProps> = ({
  client,
  planTitle,
  routines,
  cover: coverProp,
  weightLogs = [],
  initialScope = 'all',
  onClose,
}) => {
  const [scope, setScope] = useState<string>(initialScope);
  const previewScrollRef = useRef<HTMLDivElement | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [printNotice, setPrintNotice] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleDownloadPdf = async (autoFallback = false) => {
    if (!previewScrollRef.current || exportingPdf) return;
    setExportingPdf(true);
    setPrintNotice(null);
    try {
      const count = await exportPreviewPagesToPdf(
        previewScrollRef.current,
        `rutina_${client.fullName}_${scope === 'all' ? 'completa' : scope}`,
      );
      setPrintNotice(
        autoFallback
          ? `La vista integrada bloquea la impresión directa, así que descargamos el PDF (${count} ${count === 1 ? 'carilla' : 'carillas'} A4) para que lo imprimas.`
          : `PDF descargado (${count} ${count === 1 ? 'carilla' : 'carillas'} A4).`,
      );
    } catch {
      setPrintNotice(
        'No se pudo generar el PDF automático. Probá abriendo la app en una pestaña nueva para imprimir.',
      );
    } finally {
      setExportingPdf(false);
    }
  };

  const handlePrintAction = async () => {
    setPrintNotice(null);
    const printed = await tryBrowserPrint();
    if (!printed) {
      await handleDownloadPdf(true);
    }
  };

  const cover: PlanCoverData = useMemo(
    () =>
      coverProp
        ? { ...buildDefaultCover(client), ...coverProp, dni: client.dni }
        : buildDefaultCover(client),
    [client, coverProp],
  );

  const includeCover = scope === 'all' || scope === 'cover';
  const daysToPrint = useMemo(() => {
    if (scope === 'all') return routines;
    if (scope === 'cover') return [];
    const match = routines.find((d) => d.dayCode === scope);
    return match ? [match] : routines;
  }, [routines, scope]);

  const totalPages = (includeCover ? 1 : 0) + daysToPrint.length;
  let pageNum = 0;

  return (
    <>
      {/* Dedicated Print Output outside .no-print so PrintFitPage prints cleanly from Coach Panel */}
      <div className="print-staging">
        {includeCover && (
          <PrintFitPage mode="print">
            <PlanCoverSheet
              client={client}
              cover={cover}
              routines={routines}
              sessionChecks={{}}
              isPrintClone
              showCoverTable
            />
          </PrintFitPage>
        )}
        {daysToPrint.map((day) => (
          <PrintFitPage key={`coach-print-${day.id}`} mode="print">
            <DaySheetContent
              client={client}
              day={day}
              weightLogs={weightLogs}
              onSaveWeightRow={noopSaveWeightRow}
              onOpenExercise={noopOpenExercise}
              isPrintClone
              savingKey={null}
              lastSavedKey={null}
            />
          </PrintFitPage>
        ))}
      </div>

      {/* Floating PDF Print Preview Modal */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Vista previa para imprimir PDF"
        className="no-print fixed inset-0 z-[75] bg-black/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-5"
        onClick={onClose}
      >
        <div
          className="w-full max-w-5xl max-h-[94vh] bg-[#E5E7EB] border border-neutral-400 shadow-2xl flex flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="bg-[#0A0A0C] text-white px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-white/15 shrink-0">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="font-sheet italic text-base sm:text-lg font-extrabold uppercase tracking-wider">
                  Imprimir PDF
                </h3>
                <span className="text-[11px] font-mono text-neutral-400">
                  {totalPages} {totalPages === 1 ? 'carilla A4' : 'carillas A4'} · 1 hoja por sección
                </span>
              </div>
              <p className="text-[11px] text-neutral-400 truncate mt-0.5">
                {client.fullName}
                {planTitle ? ` · ${planTitle}` : ''}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap items-center bg-white/10 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setScope('all')}
                  className={`px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                    scope === 'all'
                      ? 'bg-white text-[#0A0A0C] font-semibold'
                      : 'text-neutral-300 hover:text-white'
                  }`}
                >
                  Semana completa
                </button>
                <button
                  type="button"
                  onClick={() => setScope('cover')}
                  className={`px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                    scope === 'cover'
                      ? 'bg-white text-[#0A0A0C] font-semibold'
                      : 'text-neutral-300 hover:text-white'
                  }`}
                >
                  Carátula
                </button>
                {routines.map((d) => (
                  <button
                    key={`scope-${d.dayCode}`}
                    type="button"
                    onClick={() => setScope(d.dayCode)}
                    className={`px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                      scope === d.dayCode
                        ? 'bg-white text-[#0A0A0C] font-semibold'
                        : 'text-neutral-300 hover:text-white'
                    }`}
                  >
                    Día {d.dayCode}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={exportingPdf}
                onClick={() => void handleDownloadPdf(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white text-[#0A0A0C] text-xs font-semibold hover:bg-neutral-200 transition-colors whitespace-nowrap disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" />
                {exportingPdf ? 'Generando...' : 'Descargar PDF'}
              </button>

              <button
                type="button"
                disabled={exportingPdf}
                onClick={() => void handlePrintAction()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-[#005cf8] text-white text-xs font-semibold hover:bg-[#004ad1] transition-colors whitespace-nowrap disabled:opacity-60"
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimir
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar vista previa"
                className="p-1.5 text-neutral-300 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {printNotice && (
            <div className="bg-[#EEF4FF] border-b border-[#005cf8]/25 px-4 sm:px-5 py-2 text-xs text-[#111315] flex items-center justify-between gap-3 shrink-0">
              <span>{printNotice}</span>
              <button
                type="button"
                onClick={() => setPrintNotice(null)}
                className="text-neutral-500 hover:text-[#111315] text-[11px] font-medium shrink-0"
              >
                Ocultar
              </button>
            </div>
          )}

          <div ref={previewScrollRef} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
            {includeCover && (() => {
              pageNum += 1;
              return (
                <div className="max-w-[773px] mx-auto space-y-1.5">
                  <p className="text-[11px] font-mono text-neutral-600 text-right">
                    Carilla {pageNum} de {totalPages} · Carátula y Entrada en calor
                  </p>
                  <PrintFitPage mode="preview">
                    <PlanCoverSheet
                      client={client}
                      cover={cover}
                      routines={routines}
                      sessionChecks={{}}
                      isPrintClone
                      showCoverTable
                    />
                  </PrintFitPage>
                </div>
              );
            })()}

            {daysToPrint.map((day) => {
              pageNum += 1;
              return (
                <div key={`coach-prev-${day.id}`} className="max-w-[773px] mx-auto space-y-1.5">
                  <p className="text-[11px] font-mono text-neutral-600 text-right">
                    Carilla {pageNum} de {totalPages} · {day.title}
                  </p>
                  <PrintFitPage mode="preview">
                    <DaySheetContent
                      client={client}
                      day={day}
                      weightLogs={weightLogs}
                      onSaveWeightRow={noopSaveWeightRow}
                      onOpenExercise={noopOpenExercise}
                      isPrintClone
                      savingKey={null}
                      lastSavedKey={null}
                    />
                  </PrintFitPage>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
};

