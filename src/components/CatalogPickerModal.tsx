import React, { useMemo, useState } from 'react';
import { Check, Play, Search, Video, X } from 'lucide-react';
import { EXERCISE_CATEGORIES } from '../lib/adminStore';
import { CatalogExercise } from '../types';
import { VideoPreviewModal } from './VideoPreviewModal';

interface CatalogPickerModalProps {
  title?: string;
  catalog: CatalogExercise[];
  initialCategory?: string;
  defaultOnlyWithVideo?: boolean;
  onSelect: (exercise: CatalogExercise) => void;
  onClose: () => void;
}

export const CatalogPickerModal: React.FC<CatalogPickerModalProps> = ({
  title = 'Seleccionar ejercicio del catálogo',
  catalog,
  initialCategory = 'Todas',
  defaultOnlyWithVideo = false,
  onSelect,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(initialCategory);
  const [onlyWithVideo, setOnlyWithVideo] = useState(defaultOnlyWithVideo);
  const [previewEx, setPreviewEx] = useState<CatalogExercise | null>(null);

  const allCategories = useMemo(() => {
    const set = new Set<string>(EXERCISE_CATEGORIES);
    for (const ex of catalog) {
      if (ex.defaultCategory) set.add(ex.defaultCategory);
    }
    return ['Todas', ...Array.from(set)];
  }, [catalog]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog.filter((ex) => {
      if (onlyWithVideo && !ex.youtubeVideoId) return false;
      if (category !== 'Todas' && ex.defaultCategory.toLowerCase() !== category.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      return (
        ex.name.toLowerCase().includes(q) ||
        ex.defaultCategory.toLowerCase().includes(q) ||
        ex.targetMuscles.some((m) => m.toLowerCase().includes(q))
      );
    });
  }, [catalog, query, category, onlyWithVideo]);

  const grouped = useMemo(() => {
    const map = new Map<string, CatalogExercise[]>();
    for (const ex of filtered) {
      const key = ex.defaultCategory || 'General';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(ex);
    }
    return Array.from(map.entries());
  }, [filtered]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] bg-white border border-neutral-300 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#0A0A0C] text-white px-5 py-3.5 flex items-center justify-between gap-3">
          <div>
            <h3 className="font-sheet italic text-xl font-extrabold uppercase tracking-wide">
              {title}
            </h3>
            <p className="text-[11px] text-neutral-400">
              {filtered.length} ejercicios disponibles · Tocá &ldquo;Ver video&rdquo; para previsualizar
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar selector"
            className="p-1.5 text-neutral-300 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search + Filter Controls */}
        <div className="p-4 border-b border-neutral-200 space-y-3 bg-[#FAFAFA]">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar por nombre, músculo o categoría..."
                className="w-full h-10 pl-9 pr-3 border border-neutral-300 bg-white text-sm focus:outline-none focus:border-[#005cf8]"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-700 cursor-pointer shrink-0 select-none">
              <input
                type="checkbox"
                checked={onlyWithVideo}
                onChange={(e) => setOnlyWithVideo(e.target.checked)}
                className="w-4 h-4 accent-[#005cf8]"
              />
              <Video className="w-3.5 h-3.5 text-[#005cf8]" />
              Solo con video
            </label>
          </div>

          {/* Category filter row */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {allCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-2.5 py-1 text-[11px] font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                  category === cat
                    ? 'bg-[#005cf8] text-white border-[#005cf8]'
                    : 'bg-white text-neutral-600 border-neutral-300 hover:border-[#111315]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Grouped List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {grouped.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm font-medium text-[#111315]">
                No encontramos ejercicios con esos filtros.
              </p>
              {onlyWithVideo && (
                <button
                  type="button"
                  onClick={() => setOnlyWithVideo(false)}
                  className="text-xs font-semibold text-[#005cf8] hover:underline"
                >
                  Mostrar también ejercicios sin link fijo de video
                </button>
              )}
            </div>
          ) : (
            grouped.map(([groupName, items]) => (
              <div key={groupName} className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="h-3.5 w-1 bg-[#005cf8]" aria-hidden="true" />
                  <h4 className="font-sheet italic text-sm font-extrabold uppercase tracking-wider text-[#111315]">
                    {groupName} ({items.length})
                  </h4>
                </div>

                <div className="border border-neutral-200 divide-y divide-neutral-200">
                  {items.map((ex) => (
                    <div
                      key={ex.id}
                      className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-[#F8FAFF]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[#111315] truncate">
                            {ex.name}
                          </span>
                          {ex.youtubeVideoId && (
                            <span className="text-[10px] font-mono font-bold text-[#005cf8] shrink-0">
                              VIDEO
                            </span>
                          )}
                        </div>
                        {ex.targetMuscles.length > 0 && (
                          <p className="text-[11px] text-neutral-500 truncate">
                            {ex.targetMuscles.join(' · ')}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setPreviewEx(ex)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-neutral-300 bg-white text-xs font-medium text-neutral-700 hover:border-[#005cf8] hover:text-[#005cf8] whitespace-nowrap"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          Ver video
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onSelect(ex);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#005cf8] text-white text-xs font-semibold hover:bg-[#004ad1] whitespace-nowrap"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Elegir
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {previewEx && (
        <VideoPreviewModal
          title={previewEx.name}
          category={previewEx.defaultCategory}
          youtubeVideoId={previewEx.youtubeVideoId}
          youtubeSearchQuery={previewEx.youtubeSearchQuery}
          cue={previewEx.defaultCoachCue}
          onClose={() => setPreviewEx(null)}
        />
      )}
    </div>
  );
};
