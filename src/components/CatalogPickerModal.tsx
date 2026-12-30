import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  Check,
  Pencil,
  Plus,
  Search,
  Video,
  X,
} from 'lucide-react';
import {
  EXERCISE_CATEGORIES,
  EXERCISE_LEVELS,
  extractYouTubeId,
} from '../lib/adminStore';
import { CatalogExercise, ExerciseLevel } from '../types';
import { CatalogShortMedia } from './CatalogShortMedia';

interface CatalogPickerModalProps {
  title?: string;
  catalog: CatalogExercise[];
  initialCategory?: string;
  defaultOnlyWithVideo?: boolean;
  onSelect: (exercise: CatalogExercise) => void;
  onChangeCatalog?: (next: CatalogExercise[]) => void;
  onClose: () => void;
}

const LEVEL_STYLES: Record<ExerciseLevel, string> = {
  Inicial: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  Intermedio: 'text-[#005cf8] bg-[#EFF6FF] border-[#BFDBFE]',
  Avanzado: 'text-rose-700 bg-rose-50 border-rose-200',
};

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
  const [levelFilter, setLevelFilter] = useState<'Todos' | ExerciseLevel>('Todos');
  const [onlyWithVideo, setOnlyWithVideo] = useState(defaultOnlyWithVideo);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Inline create / edit catalog form state
  const [formOpen, setFormOpen] = useState(false);
  const [editingEx, setEditingEx] = useState<CatalogExercise | null>(null);
  const [name, setName] = useState('');
  const [englishName, setEnglishName] = useState('');
  const [defaultCategory, setDefaultCategory] = useState('Fuerza base');
  const [level, setLevel] = useState<ExerciseLevel | ''>('');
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
      if (levelFilter !== 'Todos' && ex.level !== levelFilter) {
        return false;
      }
      if (!q) return true;
      return (
        ex.name.toLowerCase().includes(q) ||
        (ex.englishName || '').toLowerCase().includes(q) ||
        (ex.level || '').toLowerCase().includes(q) ||
        ex.defaultCategory.toLowerCase().includes(q) ||
        ex.targetMuscles.some((m) => m.toLowerCase().includes(q))
      );
    });
  }, [catalog, query, category, levelFilter, onlyWithVideo]);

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
    setEnglishName('');
    setDefaultCategory(category !== 'Todas' ? category : 'Fuerza base');
    setLevel(levelFilter === 'Todos' ? 'Intermedio' : levelFilter);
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
    setEnglishName(ex.englishName || '');
    setDefaultCategory(ex.defaultCategory || 'Fuerza base');
    setLevel(ex.level || '');
    setYoutubeInput(
      ex.youtubeVideoId ? `https://youtube.com/shorts/${ex.youtubeVideoId}` : '',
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

    const cleanEnglish = englishName.trim();
    return {
      id,
      name: cleanName,
      englishName: cleanEnglish || undefined,
      defaultCategory: defaultCategory.trim() || 'Fuerza base',
      level: level || undefined,
      visualId: editingEx?.visualId || 'squat',
      youtubeVideoId: ytId,
      youtubeTitle: ytId
        ? cleanEnglish
          ? `${cleanName} (${cleanEnglish})`
          : `${cleanName} · Tutorial`
        : undefined,
      youtubeSearchQuery: cleanEnglish
        ? `${cleanEnglish} exercise technique`
        : `${cleanName} tecnica correcta español`,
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
      commonMistakes: editingEx?.commonMistakes || [],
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
        className="w-full max-w-5xl max-h-[90vh] bg-white border border-neutral-300 shadow-2xl flex flex-col overflow-hidden"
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
                : `${filtered.length} Shorts disponibles · Tocá la miniatura para ver o + para agregar al bloque`}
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

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Nombre del ejercicio
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej: Sentadilla landmine"
                  className="w-full h-10 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-[#005cf8]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Nombre alternativo / en inglés
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={englishName}
                    onChange={(e) => setEnglishName(e.target.value)}
                    placeholder="Ej: Landmine Squat"
                    className="w-full h-10 px-3 border border-neutral-300 text-sm focus:outline-none focus:border-[#005cf8]"
                  />
                  {englishName.trim() && (
                    <button
                      type="button"
                      onClick={() => {
                        const prevName = name;
                        setName(englishName);
                        setEnglishName(prevName);
                      }}
                      title="Intercambiar nombre principal y alternativo"
                      aria-label="Intercambiar nombres"
                      className="h-10 px-2.5 border border-neutral-300 bg-neutral-50 hover:border-[#005cf8] hover:text-[#005cf8] shrink-0 transition-colors"
                    >
                      <ArrowLeftRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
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

              <div>
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Nivel
                </label>
                <select
                  value={level}
                  onChange={(e) => setLevel(e.target.value as ExerciseLevel | '')}
                  className="w-full h-10 px-3 border border-neutral-300 text-sm bg-white focus:outline-none focus:border-[#005cf8]"
                >
                  <option value="">Sin definir</option>
                  {EXERCISE_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label className="block text-xs font-medium text-neutral-600 mb-1">
                  Link o ID de video de YouTube (Short o normal)
                </label>
                <input
                  type="text"
                  value={youtubeInput}
                  onChange={(e) => setYoutubeInput(e.target.value)}
                  placeholder="https://youtube.com/shorts/... o watch?v=..."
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

              <div className="sm:col-span-2 lg:col-span-4">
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

              <div className="sm:col-span-2 lg:col-span-4">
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

              <div className="sm:col-span-2 lg:col-span-4">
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
            {/* Search + Category + Level Filter Controls */}
            <div className="p-4 border-b border-neutral-200 space-y-2.5 bg-[#FAFAFA]">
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
                    placeholder="Buscar por nombre (ES/EN), músculo o categoría..."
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
                        ? 'bg-[#0A0A0C] text-white border-[#0A0A0C]'
                        : 'bg-white text-neutral-600 border-neutral-300 hover:border-[#111315]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {/* Level filter row */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 mr-1">
                  Nivel:
                </span>
                {(['Todos', ...EXERCISE_LEVELS] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setLevelFilter(lvl)}
                    className={`px-2.5 py-0.5 text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                      levelFilter === lvl
                        ? 'bg-[#005cf8] text-white border-[#005cf8]'
                        : 'bg-white text-neutral-600 border-neutral-300 hover:border-[#005cf8]'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            {/* Grouped 9:16 Shorts Grid */}
            <div className="flex-1 overflow-y-auto p-4 space-y-6">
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
                  <div key={groupName} className="space-y-2.5">
                    <div className="flex items-center gap-2">
                      <span className="h-3.5 w-1 bg-[#005cf8]" aria-hidden="true" />
                      <h4 className="font-sheet italic text-sm font-extrabold uppercase tracking-wider text-[#111315]">
                        {groupName} ({items.length})
                      </h4>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                      {items.map((ex) => {
                        const isPlaying = playingId === ex.id;
                        return (
                          <article
                            key={ex.id}
                            className="border border-neutral-200 bg-white hover:border-[#005cf8] transition-colors flex flex-col overflow-hidden"
                          >
                            <CatalogShortMedia
                              title={ex.name}
                              youtubeVideoId={ex.youtubeVideoId}
                              isPlaying={isPlaying}
                              onPlay={() => setPlayingId(ex.id)}
                              onStop={() => setPlayingId(null)}
                            />

                            {/* Bottom strip ("zócalo") */}
                            <div className="flex-1 p-2.5 bg-[#FAFAFA] border-t border-neutral-200 flex flex-col justify-between gap-2">
                              <div className="flex items-start justify-between gap-1.5">
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <h5
                                    className="text-xs font-bold text-[#111315] leading-snug line-clamp-2"
                                    title={ex.name}
                                  >
                                    {ex.name}
                                  </h5>
                                  {ex.englishName && (
                                    <p
                                      className="text-[10px] italic text-neutral-500 leading-tight line-clamp-1"
                                      title={ex.englishName}
                                    >
                                      {ex.englishName}
                                    </p>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  onClick={() => {
                                    onSelect(ex);
                                    onClose();
                                  }}
                                  aria-label={`Agregar ${ex.name} al bloque`}
                                  title="Agregar al bloque"
                                  className="w-7 h-7 shrink-0 bg-[#005cf8] hover:bg-[#004ad1] text-white flex items-center justify-center transition-colors"
                                >
                                  <Plus className="w-4 h-4" strokeWidth={2.5} />
                                </button>
                              </div>

                              <div className="flex items-center justify-between gap-1 pt-1.5 border-t border-neutral-200/80">
                                {ex.level ? (
                                  <span
                                    className={`px-1.5 py-0.5 text-[10px] font-semibold border leading-none whitespace-nowrap ${LEVEL_STYLES[ex.level]}`}
                                  >
                                    {ex.level}
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-neutral-400">Sin nivel</span>
                                )}

                                {onChangeCatalog && (
                                  <button
                                    type="button"
                                    onClick={() => openEditForm(ex)}
                                    aria-label={`Modificar ${ex.name} en el catálogo`}
                                    title="Modificar en el catálogo"
                                    className="p-1 text-neutral-500 hover:text-[#111315] transition-colors"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
