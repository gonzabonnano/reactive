import React, { useMemo, useState } from 'react';
import { ArrowLeft, Check, Pencil, Play, Plus, Search, Video, X } from 'lucide-react';
import { EXERCISE_CATEGORIES, extractYouTubeId } from '../lib/adminStore';
import { CatalogExercise } from '../types';
import { VideoPreviewModal } from './VideoPreviewModal';

interface CatalogPickerModalProps {
  title?: string;
  catalog: CatalogExercise[];
  initialCategory?: string;
  defaultOnlyWithVideo?: boolean;
  onSelect: (exercise: CatalogExercise) => void;
  onChangeCatalog?: (next: CatalogExercise[]) => void;
  onClose: () => void;
}

export const CatalogPickerModal: React.FC<CatalogPickerModalProps> = ({
  title = 'Seleccionar ejercicio del catálogo',
  catalog,
  initialCategory = 'Todas',
  defaultOnlyWithVideo = false,
  onSelect,
  onChangeCatalog,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(initialCategory);
  const [onlyWithVideo, setOnlyWithVideo] = useState(defaultOnlyWithVideo);
  const [previewEx, setPreviewEx] = useState<CatalogExercise | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Inline create / edit catalog form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingEx, setEditingEx] = useState<CatalogExercise | null>(null);
  const [name, setName] = useState('');
  const [defaultCategory, setDefaultCategory] = useState('Fuerza base');
  const [youtubeInput, setYoutubeInput] = useState('');
  const [tempo, setTempo] = useState('2-1-1-0');
  const [defaultCoachCue, setDefaultCoachCue] = useState('');
  const [musclesText, setMusclesText] = useState('');
  const [stepsText, setStepsText] = useState('');

  const allCategories = useMemo(() => {
    const set = new Set<string>(EXERCISE_CATEGORIES);
    for (const ex of catalog) {
      if (ex.defaultCategory) set.add(ex.defaultCategory);
    }
    return ['Todas', ...Array.from(set)];
  }, [catalog]);

  const selectableCategories = useMemo(
    () => allCategories.filter((c) => c !== 'Todas'),
    [allCategories],
  );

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

  const openCreateForm = (presetName = '') => {
    setEditingEx(null);
    setName(presetName);
    setDefaultCategory(category !== 'Todas' ? category : 'Fuerza base');
    setYoutubeInput('');
    setTempo('2-1-1-0');
    setDefaultCoachCue('');
    setMusclesText('');
    setStepsText('');
    setNotice(null);
    setFormOpen(true);
  };

  const openEditForm = (ex: CatalogExercise) => {
    setEditingEx(ex);
    setName(ex.name);
    setDefaultCategory(ex.defaultCategory || 'Fuerza base');
    setYoutubeInput(
      ex.youtubeVideoId ? `https://www.youtube.com/watch?v=${ex.youtubeVideoId}` : '',
    );
    setTempo(ex.tempo || '');
    setDefaultCoachCue(ex.defaultCoachCue || '');
    setMusclesText(ex.targetMuscles.join(', '));
    setStepsText(ex.steps.join('\n'));
    setNotice(null);
    setFormOpen(true);
  };

  const buildSavedExercise = (): CatalogExercise | null => {
    const cleanName = name.trim();
    if (!cleanName) return null;

    const ytId = extractYouTubeId(youtubeInput);
    const id =
      editingEx?.id ||
      `ex_${cleanName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')
        .slice(0, 40)}_${Date.now().toString().slice(-3)}`;

    return {
      id,
      name: cleanName,
      defaultCategory: defaultCategory.trim() || 'Fuerza base',
      visualId: editingEx?.visualId || 'squat',
      youtubeVideoId: ytId,
      youtubeTitle: ytId ? `${cleanName} · Tutorial` : undefined,
      youtubeSearchQuery: `${cleanName} tecnica correcta español`,
      tempo: tempo.trim() || undefined,
      defaultCoachCue: defaultCoachCue.trim() || undefined,
      targetMuscles: musclesText
        .split(',')
        .map((m) => m.trim())
        .filter(Boolean),
      steps: stepsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      commonMistakes: editingEx?.commonMistakes || [
        'Mantener control postural en todo el recorrido.',
      ],
    };
  };

  const saveToCatalog = (andSelect: boolean) => {
    const item = buildSavedExercise();
    if (!item || !onChangeCatalog) return;

    const next = editingEx
      ? catalog.map((c) => (c.id === editingEx.id ? item : c))
      : [item, ...catalog];

    onChangeCatalog(next);

    if (andSelect) {
      onSelect(item);
      onClose();
      return;
    }

    setFormOpen(false);
    setEditingEx(null);
    setCategory(item.defaultCategory);
    setQuery(item.name);
    setNotice(
      editingEx
        ? `"${item.name}" actualizado en el catálogo.`
        : `"${item.name}" agregado al catálogo.`,
    );
  };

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
          <div className="min-w-0">
            <h3 className="font-sheet italic text-xl font-extrabold uppercase tracking-wide truncate">
              {formOpen
                ? editingEx
                  ? `Modificar: ${editingEx.name}`
                  : 'Nuevo ejercicio en catálogo'
                : title}
            </h3>
            <p className="text-[11px] text-neutral-400">
              {formOpen
                ? 'Los cambios se guardan directo en tu catálogo sin salir de la rutina'
                : `${filtered.length} ejercicios disponibles · Podés elegir, modificar o crear uno nuevo`}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!formOpen && onChangeCatalog && (
              <button
                type="button"
                onClick={() => openCreateForm(query.trim())}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#005cf8] text-white text-xs font-semibold hover:bg-[#004ad1] transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Nuevo ejercicio
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar selector"
              className="p-1.5 text-neutral-300 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {formOpen ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveToCatalog(true);
            }}
            className="flex-1 overflow-y-auto p-5 space-y-4 bg-white"
          >
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                setEditingEx(null);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 hover:text-[#111315]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Volver a la lista del catálogo
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2">
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Nombre del ejercicio
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej: Dominadas asistidas con banda"
                  className="w-full h-10 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-[#005cf8]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Categoría
                </label>
                <select
                  value={defaultCategory}
                  onChange={(e) => setDefaultCategory(e.target.value)}
                  className="w-full h-10 px-3 border border-neutral-300 text-sm bg-white focus:outline-none focus:border-[#005cf8]"
                >
                  {selectableCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2 lg:col-span-2">
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Link o ID de video de YouTube
                </label>
                <input
                  type="text"
                  value={youtubeInput}
                  onChange={(e) => setYoutubeInput(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=... o youtu.be/..."
                  className="w-full h-10 px-3 border border-neutral-300 text-xs font-mono focus:outline-none focus:border-[#005cf8]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">Tempo</label>
                <input
                  type="text"
                  value={tempo}
                  onChange={(e) => setTempo(e.target.value)}
                  placeholder="2-1-1-0"
                  className="w-full h-10 px-3 border border-neutral-300 text-sm font-mono focus:outline-none focus:border-[#005cf8]"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Músculos implicados (separados por coma)
                </label>
                <input
                  type="text"
                  value={musclesText}
                  onChange={(e) => setMusclesText(e.target.value)}
                  placeholder="Glúteos, Isquiotibiales, Core"
                  className="w-full h-10 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-[#005cf8]"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Nota técnica por defecto (debajo del ejercicio)
                </label>
                <input
                  type="text"
                  value={defaultCoachCue}
                  onChange={(e) => setDefaultCoachCue(e.target.value)}
                  placeholder="Ej: Mantener escápulas firmes y bajar controlado"
                  className="w-full h-10 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-[#005cf8]"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Pasos de ejecución (uno por línea)
                </label>
                <textarea
                  rows={3}
                  value={stepsText}
                  onChange={(e) => setStepsText(e.target.value)}
                  className="w-full p-3 border border-neutral-300 text-sm focus:outline-none focus:border-[#005cf8]"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-neutral-200 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  setEditingEx(null);
                }}
                className="px-4 py-2 text-xs font-medium text-neutral-600 hover:text-[#111315]"
              >
                Cancelar
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!name.trim()}
                  onClick={() => saveToCatalog(false)}
                  className="px-4 py-2 border border-neutral-300 bg-white text-xs font-semibold text-[#111315] hover:border-[#111315] disabled:opacity-50"
                >
                  {editingEx ? 'Guardar cambios' : 'Guardar en catálogo'}
                </button>
                <button
                  type="submit"
                  disabled={!name.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#005cf8] text-white text-xs font-semibold hover:bg-[#004ad1] disabled:opacity-50"
                >
                  <Check className="w-3.5 h-3.5" />
                  Guardar y elegir
                </button>
              </div>
            </div>
          </form>
        ) : (
          <>
            {/* Search + Filter Controls */}
            <div className="p-4 border-b border-neutral-200 space-y-3 bg-[#FAFAFA]">
              {notice && (
                <div className="px-3 py-2 bg-[#F0FDF4] border border-[#BBF7D0] text-xs font-medium text-[#15803D]">
                  {notice}
                </div>
              )}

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
                <div className="py-10 text-center space-y-3">
                  <p className="text-sm font-medium text-[#111315]">
                    No encontramos ejercicios con esos filtros.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    {onlyWithVideo && (
                      <button
                        type="button"
                        onClick={() => setOnlyWithVideo(false)}
                        className="text-xs font-semibold text-[#005cf8] hover:underline"
                      >
                        Mostrar también ejercicios sin link fijo de video
                      </button>
                    )}
                    {onChangeCatalog && (
                      <button
                        type="button"
                        onClick={() => openCreateForm(query.trim())}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#005cf8] text-white text-xs font-semibold hover:bg-[#004ad1]"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {query.trim()
                          ? `Crear "${query.trim()}" en el catálogo`
                          : 'Crear nuevo ejercicio en el catálogo'}
                      </button>
                    )}
                  </div>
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
                            {onChangeCatalog && (
                              <button
                                type="button"
                                onClick={() => openEditForm(ex)}
                                aria-label={`Modificar ${ex.name} en el catálogo`}
                                title="Modificar en el catálogo"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-neutral-300 bg-white text-xs font-medium text-neutral-700 hover:border-[#111315] hover:text-[#111315] whitespace-nowrap"
                              >
                                <Pencil className="w-3 h-3" />
                                Modificar
                              </button>
                            )}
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
          </>
        )}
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
