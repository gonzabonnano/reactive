import React, { useEffect, useState } from 'react';
import { ExternalLink, Play } from 'lucide-react';
import { ExerciseItem } from '../types';
import { CatalogShortMedia } from './CatalogShortMedia';

interface ExerciseMediaPanelProps {
  exercise: ExerciseItem;
  accentHex: string;
}

export const ExerciseMediaPanel: React.FC<ExerciseMediaPanelProps> = ({
  exercise,
  accentHex,
}) => {
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    setIsPlaying(false);
  }, [exercise.id, exercise.youtubeVideoId]);

  const hasVideo = Boolean(exercise.youtubeVideoId);

  const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
    exercise.youtubeSearchQuery || `${exercise.name} tecnica correcta español`,
  )}`;
  const watchUrl = hasVideo
    ? `https://www.youtube.com/watch?v=${exercise.youtubeVideoId}`
    : searchUrl;

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#111315]">Video de referencia</span>
        <a
          href={watchUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs font-medium text-[#005cf8] hover:underline whitespace-nowrap shrink-0"
        >
          <span>{hasVideo ? 'Abrir en YouTube' : 'Buscar en YouTube'}</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {hasVideo ? (
        <div className="w-full max-w-[260px] mx-auto border border-neutral-200 bg-white overflow-hidden">
          <CatalogShortMedia
            title={exercise.youtubeTitle || exercise.name}
            youtubeVideoId={exercise.youtubeVideoId}
            isPlaying={isPlaying}
            onPlay={() => setIsPlaying(true)}
            onStop={() => setIsPlaying(false)}
          />
          <div className="px-3 py-2 bg-[#FAFAFA] border-t border-neutral-200">
            <p className="text-xs font-semibold text-[#111315] leading-snug line-clamp-2">
              {exercise.name}
            </p>
            {exercise.coachCue && (
              <p className="mt-1 text-[11px] italic text-neutral-600 leading-snug">
                {exercise.coachCue}
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="border border-neutral-200 bg-[#F8F9FA] p-6 text-center space-y-3">
          <div
            className="w-12 h-12 mx-auto flex items-center justify-center text-white"
            style={{ backgroundColor: accentHex }}
          >
            <Play className="w-5 h-5 fill-current ml-0.5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-[#111315]">
              Video tutorial disponible en YouTube
            </p>
            <p className="mt-1 text-xs text-neutral-600 max-w-sm mx-auto">
              Abrí la búsqueda directa en YouTube para ver la demostración técnica de este ejercicio.
            </p>
          </div>
          <div className="pt-1">
            <a
              href={searchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#005cf8] text-white text-xs font-semibold hover:bg-[#004ad1] transition-colors"
            >
              Ver videos en YouTube
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      )}
    </div>
  );
};
