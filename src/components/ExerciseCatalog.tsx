import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Search,
  Trash2,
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

interface ExerciseCatalogProps {
  catalog: CatalogExercise[];
  onChangeCatalog: (next: CatalogExercise[]) => void;
}

const LEVEL_STYLES: Record<ExerciseLevel, string> = {
  Inicial: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  Intermedio: 'text-[#005cf8] bg-[#EFF6FF] border-[#BFDBFE]',
  Avanzado: 'text-rose-700 bg-rose-50 border-rose-200',
};

export const ExerciseCatalog: React.FC<ExerciseCatalogProps> = ({
  catalog,
  onChangeCatalog,
}) => {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Todas');
  const [selectedLevel, setSelectedLevel] = useState<'Todos' | ExerciseLevel>('Todos');
  const [onlyWithVideo, setOnlyWithVideo] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);

  const [editing, setEditing] = useState<CatalogExercise | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  // Form fields
  const [name, setName] = useState('');
  const [englishName, setEnglishName] = useState('');
  const [defaultCategory, setDefaultCategory] = useState('Fuerza base');
  const [level, setLevel] = useState<ExerciseLevel | ''>('');
  const [youtubeInput, setYoutubeInput] = useState('');
  const [tempo, setTempo] = useState('2-1-1-0');
  const [defaultCoachCue, setDefaultCoachCue] = useState('');
  const [musclesText, setMusclesText] = useState('');
  const [stepsText, setStepsText] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const formRef = useRef<HTMLFormElement | null>(null);
  const carouselRefs = useRef<Record<string, HTMLDivElement | null>>({});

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
      if (
        selectedCategory !== 'Todas' &&
        ex.defaultCategory.toLowerCase() !== selectedCategory.toLowerCase()
      ) {
        return false;
      }
      if (selectedLevel !== 'Todos' && ex.level !== selectedLevel) {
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
  }, [catalog, query, selectedCategory, selectedLevel, onlyWithVideo]);

  const grouped = useMemo(() => {
    const map = new Map<string, CatalogExercise[]>();
    for (const ex of filtered) {
      const key = ex.defaultCategory || 'General';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(ex);
    }
    if (
      selectedCategory !== 'Todas' &&
      !map.has(selectedCategory) &&
      !query.trim() &&
      selectedLevel === 'Todos'
    ) {
      map.set(selectedCategory, []);
    }
    return Array.from(map.entries());
  }, [filtered, selectedCategory, selectedLevel, query]);

  const openNewForm = (presetCategory?: string) => {
    setEditing(null);
    setIsCreating(true);
    setName('');
    setEnglishName('');
    setDefaultCategory(
      presetCategory || (selectedCategory === 'Todas' ? 'Fuerza base' : selectedCategory),
    );
    setLevel(selectedLevel === 'Todos' ? 'Intermedio' : selectedLevel);
    setYoutubeInput('');
    setTempo('2-1-1-0');
    setDefaultCoachCue('');
    setMusclesText('');
    setStepsText('');
    setNotice(null);
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  const openEditForm = (ex: CatalogExercise) => {
    setEditing(ex);
    setIsCreating(true);
    setName(ex.name);
    setEnglishName(ex.englishName || '');
    setDefaultCategory(ex.defaultCategory);
    setLevel(ex.level || '');
    setYoutubeInput(
      ex.youtubeVideoId ? `https://youtube.com/shorts/${ex.youtubeVideoId}` : '',
    );
    setTempo(ex.tempo || '');
    setDefaultCoachCue(ex.defaultCoachCue || '');
    setMusclesText(ex.targetMuscles.join(', '));
    setStepsText(ex.steps.join('\n'));
    setNotice(null);
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  const scrollCarousel = (groupName: string, direction: 'prev' | 'next') => {
    const container = carouselRefs.current[groupName];
    if (!container) return;
    const distance = Math.max(240, Math.round(container.clientWidth * 0.8));
    container.scrollBy({
      left: direction === 'next' ? distance : -distance,
      behavior: 'smooth',
    });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const ytId = extractYouTubeId(youtubeInput);
    const id =
      editing?.id ||
      `ex_${name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')
        .slice(0, 40)}_${Date.now().toString().slice(-3)}`;

    const cleanName = name.trim();
    const cleanEnglish = englishName.trim();
    const item: CatalogExercise = {
      id,
      name: cleanName,
      englishName: cleanEnglish || undefined,
      defaultCategory: defaultCategory.trim() || 'Fuerza base',
      level: level || undefined,
      visualId: editing?.visualId || 'squat',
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
      commonMistakes: editing?.commonMistakes || [],
    };

    const next = editing
      ? catalog.map((c) => (c.id === editing.id ? item : c))
      : [item, ...catalog];

    onChangeCatalog(next);
    setIsCreating(false);
    setEditing(null);
    setNotice(
      editing
        ? `"${item.name}" actualizado en el catálogo.`
        : `"${item.name}" agregado al catálogo en ${item.defaultCategory}.`,
    );
  };

  const handleSwapNames = (ex: CatalogExercise) => {
    const alt = ex.englishName?.trim();
    if (!alt) return;
    const swapped: CatalogExercise = {
      ...ex,
      name: alt,
      englishName: ex.name,
      youtubeTitle: ex.youtubeVideoId ? `${alt} (${ex.name})` : ex.youtubeTitle,
    };
    onChangeCatalog(catalog.map((c) => (c.id === ex.id ? swapped : c)));
    setNotice(`Nombre cambiado a "${alt}".`);
  };

  const handleDelete = (ex: CatalogExercise) => {
    if (playingId === ex.id) setPlayingId(null);
    onChangeCatalog(catalog.filter((c) => c.id !== ex.id));
    setNotice(`"${ex.name}" eliminado del catálogo.`);
  };

  const withVideoCount = catalog.filter((c) => Boolean(c.youtubeVideoId)).length;

  return (
    <div className="space-y-5">
      <section className="bg-white border border-neutral-200 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-sheet italic text-2xl font-extrabold uppercase tracking-wide text-[#111315]">
              Catálogo de ejercicios
            </h3>
            <p className="text-xs text-neutral-500 mt-0.5">
              {catalog.length} ejercicios ({withVideoCount} Shorts con video) · Tocá la miniatura para reproducir directamente.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar ejercicio..."
                className="h-9 pl-8 pr-3 border border-neutral-300 text-xs focus:outline-none focus:border-[#005cf8] w-44 sm:w-56"
              />
            </div>

            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-700 cursor-pointer px-2 select-none">
              <input
                type="checkbox"
                checked={onlyWithVideo}
                onChange={(e) => setOnlyWithVideo(e.target.checked)}
                className="w-3.5 h-3.5 accent-[#005cf8]"
              />
              <Video className="w-3.5 h-3.5 text-[#005cf8]" />
              Solo con video
            </label>

            <button
              type="button"
              onClick={() => openNewForm()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#005cf8] text-white text-xs font-semibold hover:bg-[#004ad1] transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Nuevo ejercicio
            </button>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-2 border-t border-neutral-100">
          {allCategories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                selectedCategory === cat
                  ? 'bg-[#0A0A0C] text-white border-[#0A0A0C]'
                  : 'bg-white text-neutral-600 border-neutral-300 hover:border-[#0A0A0C]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Level Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 mr-1">
            Nivel:
          </span>
          {(['Todos', ...EXERCISE_LEVELS] as const).map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setSelectedLevel(lvl)}
              className={`px-2.5 py-1 text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                selectedLevel === lvl
                  ? 'bg-[#005cf8] text-white border-[#005cf8]'
                  : 'bg-white text-neutral-600 border-neutral-300 hover:border-[#005cf8]'
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>
      </section>

      {notice && (
        <div className="px-4 py-2.5 bg-[#F0FDF4] border border-[#BBF7D0] text-xs font-medium text-[#15803D]">
          {notice}
        </div>
      )}

      {isCreating && (
        <form
          ref={formRef}
          onSubmit={handleSave}
          className="bg-white border border-neutral-900 p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-[#111315]">
              {editing ? `Editar: ${editing.name}` : `Cargar nuevo ejercicio en ${defaultCategory}`}
            </h4>
            <button
              type="button"
              onClick={() => {
                setIsCreating(false);
                setEditing(null);
              }}
              className="text-neutral-500 hover:text-[#111315]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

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

          <div className="flex items-center gap-2 pt-2">
            <button
              type="submit"
              className="px-4 py-2 bg-[#005cf8] text-white text-xs font-semibold hover:bg-[#004ad1]"
            >
              Guardar en catálogo
            </button>
            <button
              type="button"
              onClick={() => {
                setIsCreating(false);
                setEditing(null);
              }}
              className="px-4 py-2 text-xs font-medium text-neutral-600 hover:text-[#111315]"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      {/* Grouped by Category — Horizontal 9:16 Shorts Carousel */}
      <div className="space-y-5">
        {grouped.length === 0 ? (
          <div className="bg-white border border-neutral-200 p-8 text-center text-xs text-neutral-500">
            No encontramos ejercicios con esos filtros.
          </div>
        ) : (
          grouped.map(([groupName, items]) => (
            <section
              key={groupName}
              className="bg-white border border-neutral-200 overflow-hidden"
            >
              {/* Category Header */}
              <div className="px-4 py-2.5 bg-[#0A0A0C] text-white flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h4 className="font-sheet italic text-sm sm:text-base font-extrabold uppercase tracking-wider">
                    {groupName}
                  </h4>
                  <span className="text-[11px] font-mono text-neutral-400">
                    ({items.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => openNewForm(groupName)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#005cf8] text-white text-[11px] font-semibold hover:bg-[#004ad1] transition-colors"
                    title={`Agregar ejercicio rápido en ${groupName}`}
                  >
                    <Plus className="w-3 h-3" />
                    Agregar rápido
                  </button>
                </div>

                {items.length > 3 && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => scrollCarousel(groupName, 'prev')}
                      aria-label={`Anterior en ${groupName}`}
                      className="p-1 bg-white/10 text-white hover:bg-white/25 transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollCarousel(groupName, 'next')}
                      aria-label={`Siguiente en ${groupName}`}
                      className="p-1 bg-white/10 text-white hover:bg-white/25 transition-colors"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              {items.length === 0 ? (
                <div className="p-6 text-center text-xs text-neutral-500">
                  Todavía no hay ejercicios en <strong className="text-[#111315]">{groupName}</strong>.
                </div>
              ) : (
                <div
                  ref={(el) => {
                    carouselRefs.current[groupName] = el;
                  }}
                  className="p-4 flex gap-3.5 overflow-x-auto snap-x snap-mandatory scroll-smooth"
                >
                  {items.map((ex) => {
                    const isPlaying = playingId === ex.id;
                    return (
                      <article
                        key={ex.id}
                        className="w-[62%] sm:w-[215px] lg:w-[225px] shrink-0 snap-start border border-neutral-200 bg-white hover:border-[#005cf8] transition-colors flex flex-col overflow-hidden"
                      >
                        {/* Vertical 9:16 Short thumbnail / inline player */}
                        <CatalogShortMedia
                          title={ex.name}
                          youtubeVideoId={ex.youtubeVideoId}
                          isPlaying={isPlaying}
                          onPlay={() => setPlayingId(ex.id)}
                          onStop={() => setPlayingId(null)}
                        />

                        {/* Bottom strip ("zócalo") with name, English subtitle, level & edit actions */}
                        <div className="flex-1 p-3 bg-[#FAFAFA] border-t border-neutral-200 flex flex-col justify-between gap-2.5">
                          <div className="min-w-0 space-y-0.5">
                            <h5
                              className="text-xs font-bold text-[#111315] leading-snug line-clamp-2"
                              title={ex.name}
                            >
                              {ex.name}
                            </h5>
                            {ex.englishName && (
                              <p
                                className="text-[11px] italic text-neutral-500 leading-tight line-clamp-1"
                                title={ex.englishName}
                              >
                                {ex.englishName}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-neutral-200/80">
                            {ex.level ? (
                              <span
                                className={`px-1.5 py-0.5 text-[10px] font-semibold border leading-none whitespace-nowrap ${LEVEL_STYLES[ex.level]}`}
                              >
                                {ex.level}
                              </span>
                            ) : (
                              <span className="text-[10px] text-neutral-400">Sin nivel</span>
                            )}

                            <div className="flex items-center gap-0.5">
                              {ex.englishName && (
                                <button
                                  type="button"
                                  onClick={() => handleSwapNames(ex)}
                                  title={`Usar "${ex.englishName}" como principal`}
                                  aria-label={`Intercambiar nombre de ${ex.name}`}
                                  className="p-1 text-neutral-500 hover:text-[#005cf8] transition-colors"
                                >
                                  <ArrowLeftRight className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openEditForm(ex)}
                                aria-label={`Editar ${ex.name}`}
                                title="Editar ejercicio"
                                className="p-1 text-neutral-500 hover:text-[#111315] transition-colors"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(ex)}
                                aria-label={`Eliminar ${ex.name}`}
                                title="Eliminar ejercicio"
                                className="p-1 text-neutral-400 hover:text-[#B91C1C] transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          ))
        )}
      </div>
    </div>
  );
};
