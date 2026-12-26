import React, { useEffect } from 'react';
import { ExternalLink, Play, X } from 'lucide-react';

interface VideoPreviewModalProps {
  title: string;
  category?: string;
  youtubeVideoId?: string;
  youtubeSearchQuery?: string;
  cue?: string;
  onClose: () => void;
}

export const VideoPreviewModal: React.FC<VideoPreviewModalProps> = ({
  title,
  category,
  youtubeVideoId,
  youtubeSearchQuery,
  cue,
  onClose,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const hasVideo = Boolean(youtubeVideoId);
  const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
    youtubeSearchQuery || `${title} tecnica correcta español`,
  )}`;
  const watchUrl = hasVideo
    ? `https://www.youtube.com/watch?v=${youtubeVideoId}`
    : searchUrl;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Video de ${title}`}
      className="no-print fixed inset-0 z-[70] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white border border-neutral-300 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#0A0A0C] text-white px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            {category && (
              <p className="text-[10px] font-mono uppercase tracking-wider text-[#6EA8FF]">
                {category}
              </p>
            )}
            <h3 className="text-sm sm:text-base font-bold truncate">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar video"
            className="p-1.5 text-neutral-300 hover:text-white shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-3">
          {hasVideo ? (
            <div className="relative w-full aspect-video bg-black border border-neutral-200 overflow-hidden">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${youtubeVideoId}?rel=0&modestbranding=1`}
                title={title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="w-full h-full border-0"
              />
            </div>
          ) : (
            <div className="border border-neutral-200 bg-[#F8F9FA] p-6 text-center space-y-3">
              <div className="w-12 h-12 mx-auto bg-[#005cf8] text-white flex items-center justify-center">
                <Play className="w-5 h-5 fill-current ml-0.5" />
              </div>
              <p className="text-xs text-neutral-600 max-w-sm mx-auto">
                Todavía no tiene un link fijo asignado. Podés buscar la demostración directa en
                YouTube o agregar el enlace desde el Catálogo de ejercicios.
              </p>
              <a
                href={searchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#005cf8] text-white text-xs font-semibold hover:bg-[#004ad1]"
              >
                Buscar video en YouTube
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}

          {cue && (
            <p className="text-xs italic text-neutral-600 bg-[#FAFAFA] border border-neutral-200 px-3 py-2">
              {cue}
            </p>
          )}

          <div className="flex items-center justify-between pt-1">
            <a
              href={watchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#005cf8] hover:underline"
            >
              {hasVideo ? 'Abrir en YouTube' : 'Buscar en YouTube'}
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 border border-neutral-300 text-xs font-medium text-[#111315] hover:border-[#111315]"
            >
              Cerrar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
