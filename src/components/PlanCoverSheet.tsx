import React, { useMemo, useState } from 'react';
import { Check, Play } from 'lucide-react';
import { loadExerciseCatalog } from '../lib/adminStore';
import {
  ClientProfile,
  PlanCoverSheet as PlanCoverData,
  PrepExerciseRef,
  RoutineDay,
} from '../types';
import { VideoPreviewModal } from './VideoPreviewModal';

interface PlanCoverSheetProps {
  client: ClientProfile;
  cover: PlanCoverData;
  routines: RoutineDay[];
  sessionChecks: Record<string, boolean>;
  onToggleCheck?: (key: string) => void;
  onSelectDay?: (dayCode: string) => void;
  isPrintClone?: boolean;
  showCoverTable?: boolean;
  embedded?: boolean;
}

const WEEKS = ['S1', 'S2', 'S3', 'S4'] as const;

export const PlanCoverSheet: React.FC<PlanCoverSheetProps> = ({
  client,
  cover,
  routines,
  sessionChecks,
  onToggleCheck,
  onSelectDay,
  isPrintClone = false,
  showCoverTable,
  embedded = false,
}) => {
  const dayCodes =
    routines.length > 0 ? routines.map((r) => r.dayCode) : ['A', 'B', 'C'];
  const daysRangeLabel = dayCodes.join('-');
  const shouldShowCover = showCoverTable ?? isPrintClone;

  const [selectedVideo, setSelectedVideo] = useState<{
    title: string;
    category: string;
    youtubeVideoId?: string;
    youtubeSearchQuery?: string;
    cue?: string;
  } | null>(null);

  const catalog = useMemo(() => loadExerciseCatalog(), []);

  const resolvePrepEntry = (
    label: string,
    entries?: PrepExerciseRef[],
    idx?: number,
  ) => {
    const entry =
      entries?.[idx ?? -1] ||
      entries?.find((e) => e.label.trim().toLowerCase() === label.trim().toLowerCase());
    if (entry?.youtubeVideoId || entry?.youtubeSearchQuery) {
      const catMatch = entry.catalogId ? catalog.find((c) => c.id === entry.catalogId) : undefined;
      return {
        youtubeVideoId: entry.youtubeVideoId || catMatch?.youtubeVideoId,
        youtubeSearchQuery:
          entry.youtubeSearchQuery ||
          catMatch?.youtubeSearchQuery ||
          `${label.replace(/^\d+\s*[-.)]\s*/, '')} tecnica movilidad`,
        cue: catMatch?.defaultCoachCue,
      };
    }

    const clean = label.replace(/^\d+\s*[-.)]\s*/, '').trim().toLowerCase();
    const matched = catalog.find((c) => {
      const cName = c.name.toLowerCase();
      return cName.includes(clean.slice(0, 12)) || clean.includes(cName.slice(0, 12));
    });
    return {
      youtubeVideoId: matched?.youtubeVideoId,
      youtubeSearchQuery:
        matched?.youtubeSearchQuery || `${clean || label} tecnica movilidad`,
      cue: matched?.defaultCoachCue,
    };
  };

  return (
    <article
      className={`bg-white print-sheet ${
        isPrintClone
          ? 'p-0 border-0 shadow-none'
          : embedded
          ? 'border border-[#005cf8]/30 rounded-xl shadow-sm p-4 sm:p-5'
          : 'border border-neutral-300 shadow-sm p-5 sm:p-8 lg:p-10'
      }`}
    >
      {/* Top PDF Cover Table (shown in PDF export; hidden on web view per preference) */}
      {shouldShowCover && (
        <>
          <div className={`border border-neutral-900 text-[#111315] ${isPrintClone ? 'text-[12px]' : 'text-xs sm:text-[13px] overflow-hidden'}`}>
            {/* Black Name Header Row */}
            <div className={`bg-[#0A0A0C] text-white flex items-center justify-between gap-3 ${isPrintClone ? 'px-3 py-2' : 'px-3 sm:px-4 py-2.5'}`}>
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 min-w-0">
                <span className="font-bold text-xs shrink-0">Nombre:</span>
                <span className="uppercase tracking-wide font-semibold text-sm truncate">
                  {client.fullName}
                </span>
              </div>
              <img
                src="/assets/brand/reactive_logo_white.png"
                alt="REACTIVE Club de Entrenamiento"
                className="h-4 w-auto object-contain shrink-0"
              />
            </div>

            {/* Antropometría Row */}
            <div className={`grid border-t border-neutral-900 ${isPrintClone ? 'grid-cols-12' : 'grid-cols-1 sm:grid-cols-12'}`}>
              <div className={`px-3 font-bold border-neutral-900 bg-[#FAFAFA] ${isPrintClone ? 'col-span-2 py-1.5 border-r' : 'sm:col-span-2 py-2 border-b sm:border-b-0 sm:border-r'}`}>
                Antropometría:
              </div>
              <div className={`grid grid-cols-3 divide-x divide-neutral-400 ${isPrintClone ? 'col-span-10' : 'sm:col-span-10'}`}>
                <div className={`px-2.5 flex flex-wrap items-center gap-1.5 ${isPrintClone ? 'py-1.5' : 'sm:px-3 py-2'}`}>
                  <span className="text-[11px] font-semibold">PESO:</span>
                  <span className="font-mono tabular-nums font-bold text-[#111315]">
                    {cover.weightKg ? `${cover.weightKg} kg` : '____ kg'}
                  </span>
                </div>
                <div className={`px-2.5 flex flex-wrap items-center gap-1.5 ${isPrintClone ? 'py-1.5' : 'sm:px-3 py-2'}`}>
                  <span className="text-[11px] font-semibold">M. MUSCULAR:</span>
                  <span className="font-mono tabular-nums font-bold text-[#111315]">
                    {cover.musclePct ? `${cover.musclePct} %` : '____ %'}
                  </span>
                </div>
                <div className={`px-2.5 flex flex-wrap items-center gap-1.5 ${isPrintClone ? 'py-1.5' : 'sm:px-3 py-2'}`}>
                  <span className="text-[11px] font-semibold">T. ADIPOSO:</span>
                  <span className="font-mono tabular-nums font-bold text-[#111315]">
                    {cover.adiposePct ? `${cover.adiposePct} %` : '____ %'}
                  </span>
                </div>
              </div>
            </div>

            {/* Notas Row */}
            <div className={`grid border-t border-neutral-900 ${isPrintClone ? 'grid-cols-12' : 'grid-cols-1 sm:grid-cols-12'}`}>
              <div className={`px-3 font-bold border-neutral-900 bg-[#FAFAFA] ${isPrintClone ? 'col-span-2 py-1.5 border-r' : 'sm:col-span-2 py-2 border-b sm:border-b-0 sm:border-r'}`}>
                Notas:
              </div>
              <div className={`px-3 text-neutral-700 italic ${isPrintClone ? 'col-span-10 py-1.5 min-h-[26px]' : 'sm:col-span-10 py-2 min-h-[34px]'}`}>
                {cover.notes || '—'}
              </div>
            </div>

            {/* Etapa del proceso Row */}
            <div className={`grid border-t border-neutral-900 ${isPrintClone ? 'grid-cols-12' : 'grid-cols-1 sm:grid-cols-12'}`}>
              <div className={`px-3 font-bold border-neutral-900 bg-[#FAFAFA] ${isPrintClone ? 'col-span-2 py-1.5 border-r' : 'sm:col-span-2 py-2 border-b sm:border-b-0 sm:border-r'}`}>
                Etapa del proceso:
              </div>
              <div className={`px-3 font-bold uppercase tracking-wide ${isPrintClone ? 'col-span-10 py-1.5' : 'sm:col-span-10 py-2'}`}>
                {cover.stageLabel}
              </div>
            </div>

            {/* Frecuencia Row + Day links */}
            <div className={`grid border-t border-neutral-900 ${isPrintClone ? 'grid-cols-12' : 'grid-cols-1 sm:grid-cols-12'}`}>
              <div className={`px-3 font-bold border-neutral-900 bg-[#FAFAFA] flex items-center ${isPrintClone ? 'col-span-2 py-1.5 border-r' : 'sm:col-span-2 py-2 border-b sm:border-b-0 sm:border-r'}`}>
                Frecuencia
              </div>
              <div className={`flex flex-col ${isPrintClone ? 'col-span-10' : 'sm:col-span-10'}`}>
                <div className={`px-3 border-b border-neutral-900 font-medium ${isPrintClone ? 'py-1' : 'py-1.5'}`}>
                  {cover.frequencyText}
                </div>
                <div
                  className="grid divide-x divide-neutral-900"
                  style={{
                    gridTemplateColumns: `repeat(${Math.max(dayCodes.length, 3)}, minmax(0, 1fr))`,
                  }}
                >
                  {dayCodes.map((code) => (
                    <div key={code} className={`px-2 text-center ${isPrintClone ? 'py-1' : 'py-1.5'}`}>
                      {onSelectDay && !isPrintClone ? (
                        <button
                          type="button"
                          onClick={() => onSelectDay(code)}
                          className="text-xs font-semibold hover:underline"
                        >
                          Día <span className="text-[#005cf8] font-extrabold">{code}</span>
                        </button>
                      ) : (
                        <span className="text-xs font-semibold">
                          Día <span className="text-[#005cf8] font-extrabold">{code}</span>
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Programa Nº & Fecha de inicio */}
            <div className={`grid border-t border-neutral-900 ${isPrintClone ? 'grid-cols-12' : 'grid-cols-2 sm:grid-cols-12'}`}>
              <div className={`px-3 font-bold border-r border-neutral-900 bg-[#FAFAFA] ${isPrintClone ? 'col-span-2 py-1.5' : 'sm:col-span-2 py-2'}`}>
                Programa Nº
              </div>
              <div className={`px-3 font-mono tabular-nums font-bold border-r border-neutral-900 ${isPrintClone ? 'col-span-4 py-1.5' : 'sm:col-span-4 py-2 border-r-0 sm:border-r'}`}>
                {cover.programNumber || client.planNumber}
              </div>
              <div className={`px-3 font-bold border-r border-neutral-900 bg-[#FAFAFA] ${isPrintClone ? 'col-span-2 py-1.5' : 'sm:col-span-2 py-2 border-t sm:border-t-0'}`}>
                Fecha de inicio:
              </div>
              <div className={`px-3 font-mono tabular-nums border-neutral-900 ${isPrintClone ? 'col-span-4 py-1.5' : 'sm:col-span-4 py-2 border-t sm:border-t-0'}`}>
                {cover.startDate || '—'}
              </div>
            </div>

            {/* Distribución de sesiones header */}
            <div className="border-t border-neutral-900 bg-[#EBECEF] px-3 py-1 text-center font-bold italic uppercase tracking-wide text-[11px]">
              Distribución de las sesiones en la semana (S)
            </div>

            {/* S1 - S4 Checklist */}
            <div className={`border-t border-neutral-900 ${isPrintClone ? '' : 'overflow-x-auto'}`}>
              <table className={`w-full border-collapse ${isPrintClone ? '' : 'min-w-[460px]'}`}>
                <thead>
                  <tr className="border-b border-neutral-900 bg-white">
                    {WEEKS.map((w) => (
                      <th
                        key={w}
                        colSpan={dayCodes.length}
                        className="py-1 text-center font-bold text-[11px] border-r last:border-r-0 border-neutral-900"
                      >
                        {w}
                      </th>
                    ))}
                  </tr>
                  <tr className="bg-[#0A0A0C] text-white">
                    {WEEKS.map((w) =>
                      dayCodes.map((code, idx) => (
                        <th
                          key={`${w}_${code}`}
                          className={`py-1 text-center font-bold text-[11px] ${
                            idx === dayCodes.length - 1
                              ? 'border-r last:border-r-0 border-white/40'
                              : ''
                          }`}
                        >
                          {code}
                        </th>
                      )),
                    )}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    {WEEKS.map((w) =>
                      dayCodes.map((code, idx) => {
                        const key = `${w}_${code}`;
                        const checked = Boolean(sessionChecks[key]);
                        return (
                          <td
                            key={key}
                            className={`py-2 text-center border-r border-neutral-400 last:border-r-0 ${
                              idx === dayCodes.length - 1 ? 'border-r-neutral-900' : ''
                            }`}
                          >
                            {isPrintClone ? (
                              <span
                                className={`inline-flex items-center justify-center w-4 h-4 rounded-full border ${
                                  checked
                                    ? 'bg-[#005cf8] border-[#005cf8] text-white'
                                    : 'border-neutral-600'
                                }`}
                              >
                                {checked && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
                              </span>
                            ) : (
                              <button
                                type="button"
                                aria-label={`Marcar sesión ${w} día ${code} como completada`}
                                aria-pressed={checked}
                                onClick={() => onToggleCheck?.(key)}
                                className={`inline-flex items-center justify-center w-5 h-5 rounded-full border transition-colors ${
                                  checked
                                    ? 'bg-[#005cf8] border-[#005cf8] text-white'
                                    : 'border-neutral-500 hover:border-[#005cf8] bg-white'
                                }`}
                              >
                                {checked && <Check className="w-3 h-3" strokeWidth={3} />}
                              </button>
                            )}
                          </td>
                        );
                      }),
                    )}
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Fecha de fin Row */}
            <div className={`grid border-t border-neutral-900 ${isPrintClone ? 'grid-cols-12' : 'grid-cols-1 sm:grid-cols-12'}`}>
              <div className={`px-3 font-bold border-neutral-900 bg-[#FAFAFA] ${isPrintClone ? 'col-span-2 py-1.5 border-r' : 'sm:col-span-2 py-2 border-b sm:border-b-0 sm:border-r'}`}>
                Fecha de fin:
              </div>
              <div className={`px-3 font-mono tabular-nums ${isPrintClone ? 'col-span-10 py-1.5' : 'sm:col-span-10 py-2'}`}>
                {cover.endDate || '—'}
              </div>
            </div>
          </div>

          {/* Subtle Brand Watermark matching the PDF */}
          <div
            aria-hidden="true"
            className={`flex flex-col items-center justify-center opacity-15 select-none pointer-events-none ${isPrintClone ? 'my-4' : 'my-7'}`}
          >
            <img
              src="/assets/brand/reactive_logo_dark.png"
              alt=""
              className={isPrintClone ? 'h-8 w-auto object-contain' : 'h-9 sm:h-11 w-auto object-contain'}
            />
          </div>
        </>
      )}

      {/* PREPARACIÓN PARA EL MOVIMIENTO Section (Blue Block) */}
      <section className="print-avoid-break">
        <h2 className={`text-center font-sheet italic font-extrabold uppercase tracking-wider text-[#005cf8] ${isPrintClone ? 'text-xl' : 'text-xl sm:text-2xl'}`}>
          {cover.prepTitle || 'PREPARACIÓN PARA EL MOVIMIENTO'}
        </h2>
        <p className={`mt-1.5 max-w-2xl mx-auto text-center italic text-neutral-600 leading-snug ${isPrintClone ? 'text-[11px]' : 'text-xs sm:text-[13px] leading-relaxed'}`}>
          {cover.prepDescription}
        </p>

        {/* Mobility & Activators Table in Blue (#005cf8) matching user's request */}
        <div className={`border border-[#005cf8] flex items-stretch ${isPrintClone ? 'mt-3.5' : 'mt-5 overflow-hidden'}`}>
          <div className={`flex-1 min-w-0 grid ${isPrintClone ? 'grid-cols-12' : 'grid-cols-1 md:grid-cols-12'}`}>
            {/* Left Blue Isotipo + DÍA A-B-C Column */}
            <div className={`border-[#005cf8]/40 flex ${isPrintClone ? 'col-span-2 border-r flex-col' : 'md:col-span-2 border-b md:border-b-0 md:border-r md:flex-col'}`}>
              <div className={`bg-[#005cf8] flex items-center justify-center shrink-0 ${isPrintClone ? 'w-full py-2.5' : 'w-20 md:w-full py-2.5 md:py-3'}`}>
                <img
                  src="/assets/brand/reactive_isotipo_white.png"
                  alt=""
                  className="h-5 w-auto object-contain"
                />
              </div>
              <div className={`flex-1 bg-[#EEF4FF] flex items-center justify-center px-2 py-2.5 text-center ${isPrintClone ? 'flex-col gap-1' : 'flex-row md:flex-col gap-2 md:gap-1'}`}>
                <span className="font-sheet italic text-base font-extrabold text-[#111315] tracking-wider">
                  DÍA
                </span>
                <span className="font-sheet italic text-base font-extrabold text-[#005cf8] tracking-wider">
                  {daysRangeLabel}
                </span>
              </div>
            </div>

            {/* Middle Column: Movilidad Articular */}
            <div className={`border-[#005cf8]/30 flex flex-col ${isPrintClone ? 'col-span-5 border-r' : 'md:col-span-5 border-b md:border-b-0 md:border-r'}`}>
              <div className={`bg-[#005cf8] text-white text-center font-sheet italic font-bold uppercase tracking-wider px-3 ${isPrintClone ? 'text-sm py-2' : 'text-sm sm:text-base py-2.5'}`}>
                Movilidad Articular
              </div>
              <ul className={`text-[#111315] flex-1 bg-white ${isPrintClone ? 'p-3.5 space-y-2 text-[12px]' : 'p-4 sm:p-5 space-y-2.5 text-xs sm:text-[13px]'} font-medium`}>
                {cover.prepMobilityItems.map((item, idx) => {
                  const info = resolvePrepEntry(item, cover.prepMobilityEntries, idx);
                  return (
                    <li
                      key={idx}
                      className="flex items-start justify-between gap-2 leading-snug"
                    >
                      <span>{item}</span>
                      {!isPrintClone && item.trim() && (
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedVideo({
                              title: item.replace(/^\d+\s*[-.)]\s*/, ''),
                              category: 'Movilidad Articular',
                              youtubeVideoId: info.youtubeVideoId,
                              youtubeSearchQuery: info.youtubeSearchQuery,
                              cue: info.cue,
                            })
                          }
                          aria-label={`Ver video de ${item}`}
                          title="Ver video del ejercicio"
                          className="no-print inline-flex items-center justify-center w-7 h-7 rounded-md text-[#005cf8] bg-[#EEF4FF] border border-[#005cf8]/30 hover:bg-[#005cf8] hover:text-white transition-colors shrink-0"
                        >
                          <Play className="w-3 h-3 fill-current" />
                        </button>
                      )}
                    </li>
                  );
                })}
                {cover.prepMobilityItems.length === 0 && (
                  <li className="text-neutral-400 italic">Sin ejercicios cargados</li>
                )}
              </ul>
            </div>

            {/* Right Column: Activadores / Conectores */}
            <div className={`flex flex-col ${isPrintClone ? 'col-span-5' : 'md:col-span-5'}`}>
              <div className={`bg-[#005cf8] text-white text-center font-sheet italic font-bold uppercase tracking-wider px-3 ${isPrintClone ? 'text-sm py-2' : 'text-sm sm:text-base py-2.5'}`}>
                Activadores/Conectores
              </div>
              <ul className={`text-[#111315] flex-1 bg-white ${isPrintClone ? 'p-3.5 space-y-2 text-[12px]' : 'p-4 sm:p-5 space-y-2.5 text-xs sm:text-[13px]'} font-medium`}>
                {cover.prepActivatorItems.map((item, idx) => {
                  const info = resolvePrepEntry(item, cover.prepActivatorEntries, idx);
                  return (
                    <li
                      key={idx}
                      className="flex items-start justify-between gap-2 leading-snug"
                    >
                      <span>{item}</span>
                      {!isPrintClone && item.trim() && (
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedVideo({
                              title: item.replace(/^\d+\s*[-.)]\s*/, ''),
                              category: 'Activadores / Conectores',
                              youtubeVideoId: info.youtubeVideoId,
                              youtubeSearchQuery: info.youtubeSearchQuery,
                              cue: info.cue,
                            })
                          }
                          aria-label={`Ver video de ${item}`}
                          title="Ver video del ejercicio"
                          className="no-print inline-flex items-center justify-center w-7 h-7 rounded-md text-[#005cf8] bg-[#EEF4FF] border border-[#005cf8]/30 hover:bg-[#005cf8] hover:text-white transition-colors shrink-0"
                        >
                          <Play className="w-3 h-3 fill-current" />
                        </button>
                      )}
                    </li>
                  );
                })}
                {cover.prepActivatorItems.length === 0 && (
                  <li className="text-neutral-400 italic">Sin ejercicios cargados</li>
                )}
              </ul>
            </div>
          </div>

          {/* Signature Solid Blue Right Accent Bar */}
          <div
            aria-hidden="true"
            className={`${isPrintClone ? 'block w-4' : 'hidden sm:block w-5'} shrink-0 bg-[#005cf8]`}
          />
        </div>
      </section>

      {selectedVideo && (
        <VideoPreviewModal
          title={selectedVideo.title}
          category={selectedVideo.category}
          youtubeVideoId={selectedVideo.youtubeVideoId}
          youtubeSearchQuery={selectedVideo.youtubeSearchQuery}
          cue={selectedVideo.cue}
          onClose={() => setSelectedVideo(null)}
        />
      )}
    </article>
  );
};
