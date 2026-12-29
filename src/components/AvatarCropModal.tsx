import React, { useEffect, useRef, useState } from 'react';
import { Trash2, Upload, X, ZoomIn, ZoomOut } from 'lucide-react';

interface AvatarCropModalProps {
  currentAvatar: string | null;
  fullName: string;
  onSave: (dataUrl: string | null) => void;
  onClose: () => void;
}

const CROP_SIZE = 240;
const MAX_AVATAR_PX = 250;
const AVATAR_QUALITY = 0.7;

function compressCanvasToBase64(canvas: HTMLCanvasElement): string {
  const webp = canvas.toDataURL('image/webp', AVATAR_QUALITY);
  if (webp.startsWith('data:image/webp;base64,')) {
    return webp;
  }
  return canvas.toDataURL('image/jpeg', AVATAR_QUALITY);
}

function resizeImageFileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxSide = Math.max(img.naturalWidth, img.naturalHeight) || 1;
        const scale = Math.min(1, MAX_AVATAR_PX / maxSide);
        const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
        const targetH = Math.max(1, Math.round(img.naturalHeight * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo procesar la imagen.'));
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve(compressCanvasToBase64(canvas));
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('No se pudo leer la imagen seleccionada.'));
    };
    img.src = objectUrl;
  });
}

export const AvatarCropModal: React.FC<AvatarCropModalProps> = ({
  currentAvatar,
  fullName,
  onSave,
  onClose,
}) => {
  const [imageSrc, setImageSrc] = useState<string | null>(currentAvatar);
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const draggingRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!imageSrc) {
      setImgEl(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      setImgEl(img);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
    };
    img.src = imageSrc;
  }, [imageSrc]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const compressedBase64 = await resizeImageFileToBase64(file);
      setImageSrc(compressedBase64);
    } catch {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setImageSrc(reader.result);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!imgEl) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    draggingRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    const dx = e.clientX - draggingRef.current.startX;
    const dy = e.clientY - draggingRef.current.startY;
    setOffset({
      x: Math.max(-140, Math.min(140, draggingRef.current.origX + dx)),
      y: Math.max(-140, Math.min(140, draggingRef.current.origY + dy)),
    });
  };

  const handlePointerUp = () => {
    draggingRef.current = null;
  };

  const getBaseScale = (img: HTMLImageElement) => {
    return Math.max(CROP_SIZE / img.naturalWidth, CROP_SIZE / img.naturalHeight);
  };

  const handleApplyCrop = () => {
    if (!imgEl) {
      onSave(null);
      onClose();
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = MAX_AVATAR_PX;
    canvas.height = MAX_AVATAR_PX;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const factor = MAX_AVATAR_PX / CROP_SIZE;
    const scale = getBaseScale(imgEl) * zoom * factor;
    const drawW = imgEl.naturalWidth * scale;
    const drawH = imgEl.naturalHeight * scale;
    const drawX = (MAX_AVATAR_PX - drawW) / 2 + offset.x * factor;
    const drawY = (MAX_AVATAR_PX - drawH) / 2 + offset.y * factor;

    ctx.fillStyle = '#0A0A0C';
    ctx.fillRect(0, 0, MAX_AVATAR_PX, MAX_AVATAR_PX);
    ctx.drawImage(imgEl, drawX, drawY, drawW, drawH);

    const dataUrl = compressCanvasToBase64(canvas);
    onSave(dataUrl);
    onClose();
  };

  const previewStyle = imgEl
    ? (() => {
        const s = getBaseScale(imgEl) * zoom;
        return {
          width: `${imgEl.naturalWidth * s}px`,
          height: `${imgEl.naturalHeight * s}px`,
          transform: `translate(${offset.x}px, ${offset.y}px)`,
        };
      })()
    : undefined;

  return (
    <div
      className="no-print fixed inset-0 z-[80] flex items-center justify-center bg-black/60 backdrop-blur-[2px] px-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Ajustar foto de perfil"
    >
      <div
        className="w-full max-w-md bg-white border border-neutral-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-[#111315]">Foto de perfil</h2>
            <p className="text-xs text-neutral-500">{fullName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-9 h-9 flex items-center justify-center text-neutral-500 hover:text-[#111315] hover:bg-neutral-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 flex flex-col items-center gap-5">
          {/* Interactive circular crop viewport */}
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ width: CROP_SIZE, height: CROP_SIZE }}
            className="relative rounded-full overflow-hidden bg-[#111315] border-4 border-[#005cf8]/20 flex items-center justify-center select-none touch-none cursor-grab active:cursor-grabbing"
          >
            {imgEl && previewStyle ? (
              <img
                src={imageSrc || ''}
                alt="Vista previa"
                draggable={false}
                style={previewStyle}
                className="max-w-none pointer-events-none select-none"
              />
            ) : (
              <div className="text-center px-6">
                <Upload className="w-7 h-7 mx-auto text-neutral-400 mb-2" />
                <p className="text-xs text-neutral-300">
                  Subí una foto para encuadrarla en tu credencial
                </p>
              </div>
            )}
          </div>

          {imgEl && (
            <div className="w-full space-y-2">
              <div className="flex items-center justify-between text-xs text-neutral-600">
                <span className="inline-flex items-center gap-1">
                  <ZoomOut className="w-3.5 h-3.5" /> Zoom
                </span>
                <span className="font-mono tabular-nums">{Math.round(zoom * 100)}%</span>
                <span className="inline-flex items-center gap-1">
                  <ZoomIn className="w-3.5 h-3.5" /> Arrastrá para mover
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={zoom}
                onChange={(e) => setZoom(parseFloat(e.target.value))}
                className="w-full accent-[#005cf8]"
              />
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />

          <div className="w-full flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-200">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-neutral-300 bg-white text-xs font-semibold text-[#111315] hover:border-[#111315]"
              >
                <Upload className="w-3.5 h-3.5" />
                {imgEl ? 'Cambiar foto' : 'Elegir foto'}
              </button>
              {imgEl && (
                <button
                  type="button"
                  onClick={() => setImageSrc(null)}
                  className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-[#B91C1C] hover:bg-red-50"
                  title="Quitar foto"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Quitar
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleApplyCrop}
              className="px-4 py-2 bg-[#005cf8] text-white text-xs font-semibold hover:bg-[#004ad1] transition-colors"
            >
              Guardar foto
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
