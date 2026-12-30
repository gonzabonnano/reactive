import React, { useState } from 'react';
import { Play, VideoOff, X } from 'lucide-react';

interface CatalogShortMediaProps {
  title: string;
  youtubeVideoId?: string;
  isPlaying: boolean;
  onPlay: () => void;
  onStop: () => void;
}

export const CatalogShortMedia: React.FC<CatalogShortMediaProps> = ({
  title,
  youtubeVideoId,
  isPlaying,
  onPlay,
  onStop,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const hasVideo = Boolean(youtubeVideoId);

  if (isPlaying && youtubeVideoId) {
    return (
      <div className="relative w-full aspect-[9/16] bg-black overflow-hidden">
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${youtubeVideoId}?autoplay=1&rel=0&modestbranding=1&playsinline=1&loop=1&playlist=${youtubeVideoId}`}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className="w-full h-full border-0"
        />
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onStop();
          }}
          aria-label={`Cerrar video de ${title}`}
          title="Volver a miniatura"
          className="absolute top-2 right-2 w-7 h-7 bg-black/55 hover:bg-black/80 backdrop-blur-[2px] border border-white/25 text-white flex items-center justify-center transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="relative w-full aspect-[9/16] bg-[#14171D] overflow-hidden group">
      {hasVideo && !imgFailed ? (
        <button
          type="button"
          onClick={onPlay}
          aria-label={`Reproducir video de ${title}`}
          className="relative w-full h-full block text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#005cf8]"
        >
          <img
            src={`https://i.ytimg.com/vi/${youtubeVideoId}/hqdefault.jpg`}
            alt={title}
            loading="lazy"
            decoding="async"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
          />
          <span
            aria-hidden="true"
            className="absolute inset-0 bg-black/10 group-hover:bg-black/20 transition-colors"
          />
          {/* Semi-transparent translucent play button so the exercise stays clearly visible */}
          <span
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center"
          >
            <span className="w-11 h-11 rounded-full bg-black/25 group-hover:bg-black/45 backdrop-blur-[2px] border border-white/45 flex items-center justify-center text-white/85 group-hover:text-white transition-colors">
              <Play className="w-5 h-5 fill-current ml-0.5 opacity-90" />
            </span>
          </span>
        </button>
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-neutral-400 px-3 text-center">
          <VideoOff className="w-5 h-5 opacity-70" />
          <span className="text-[11px] font-medium">Sin video</span>
        </div>
      )}
    </div>
  );
};
