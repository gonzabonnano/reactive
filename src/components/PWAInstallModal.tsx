import React, { useEffect } from 'react';
import { MoreVertical, PlusSquare, Share, Smartphone, X } from 'lucide-react';

interface PWAInstallModalProps {
  isOpen: boolean;
  isIOS: boolean;
  isInIframe: boolean;
  onClose: () => void;
}

export const PWAInstallModal: React.FC<PWAInstallModalProps> = ({
  isOpen,
  isIOS,
  isInIframe,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Descargar REACTIVE como app"
      className="no-print fixed inset-0 z-[90] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4 font-sans"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-[#0A0A0C] text-white border-t sm:border border-white/15 rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-gradient-to-r from-[#005cf8] via-white/30 to-[#C2184C]"
        />

        <div className="p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <img
                src="/pwa-192x192.png"
                alt="REACTIVE App"
                className="w-11 h-11 rounded-xl border border-white/15 object-cover shrink-0"
              />
              <div>
                <h3 className="text-base font-bold text-white leading-tight">
                  Instalar REACTIVE en tu teléfono
                </h3>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Acceso directo desde tu pantalla de inicio
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-neutral-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {isInIframe && (
            <div className="rounded-xl border border-[#005cf8]/40 bg-[#005cf8]/10 p-3 text-xs text-neutral-200 leading-relaxed">
              Si estás viendo la app dentro de una vista previa embebida, abrila primero en{' '}
              <span className="font-semibold text-white">Safari</span> (iPhone) o{' '}
              <span className="font-semibold text-white">Chrome</span> (Android) para crear el
              acceso directo.
            </div>
          )}

          {isIOS ? (
            <ol className="space-y-3 text-xs text-neutral-200">
              <li className="flex items-start gap-3 bg-[#111318] border border-white/10 rounded-xl p-3">
                <span className="w-6 h-6 rounded-full bg-[#005cf8]/20 text-[#6EA8FF] font-bold flex items-center justify-center shrink-0">
                  1
                </span>
                <div className="leading-relaxed">
                  Abrí esta web en <span className="font-semibold text-white">Safari</span> y tocá el
                  botón <span className="font-semibold text-white inline-flex items-center gap-1">Compartir <Share className="w-3.5 h-3.5 inline text-[#6EA8FF]" /></span> en la barra inferior.
                </div>
              </li>
              <li className="flex items-start gap-3 bg-[#111318] border border-white/10 rounded-xl p-3">
                <span className="w-6 h-6 rounded-full bg-[#005cf8]/20 text-[#6EA8FF] font-bold flex items-center justify-center shrink-0">
                  2
                </span>
                <div className="leading-relaxed">
                  Deslizá hacia abajo y elegí{' '}
                  <span className="font-semibold text-white inline-flex items-center gap-1">
                    Agregar a pantalla de inicio <PlusSquare className="w-3.5 h-3.5 inline text-[#6EA8FF]" />
                  </span>
                  .
                </div>
              </li>
              <li className="flex items-start gap-3 bg-[#111318] border border-white/10 rounded-xl p-3">
                <span className="w-6 h-6 rounded-full bg-[#005cf8]/20 text-[#6EA8FF] font-bold flex items-center justify-center shrink-0">
                  3
                </span>
                <div className="leading-relaxed">
                  Tocá <span className="font-semibold text-white">Agregar</span> arriba a la derecha
                  y ya te queda el ícono de REACTIVE en tu inicio.
                </div>
              </li>
            </ol>
          ) : (
            <ol className="space-y-3 text-xs text-neutral-200">
              <li className="flex items-start gap-3 bg-[#111318] border border-white/10 rounded-xl p-3">
                <span className="w-6 h-6 rounded-full bg-[#005cf8]/20 text-[#6EA8FF] font-bold flex items-center justify-center shrink-0">
                  1
                </span>
                <div className="leading-relaxed">
                  En <span className="font-semibold text-white">Chrome</span> o el navegador de tu
                  celular, tocá el menú{' '}
                  <span className="font-semibold text-white inline-flex items-center gap-0.5">
                    <MoreVertical className="w-3.5 h-3.5 inline text-[#6EA8FF]" /> arriba a la derecha
                  </span>
                  .
                </div>
              </li>
              <li className="flex items-start gap-3 bg-[#111318] border border-white/10 rounded-xl p-3">
                <span className="w-6 h-6 rounded-full bg-[#005cf8]/20 text-[#6EA8FF] font-bold flex items-center justify-center shrink-0">
                  2
                </span>
                <div className="leading-relaxed">
                  Elegí <span className="font-semibold text-white">Instalar aplicación</span> o{' '}
                  <span className="font-semibold text-white">Agregar a la pantalla principal</span>.
                </div>
              </li>
              <li className="flex items-start gap-3 bg-[#111318] border border-white/10 rounded-xl p-3">
                <span className="w-6 h-6 rounded-full bg-[#005cf8]/20 text-[#6EA8FF] font-bold flex items-center justify-center shrink-0">
                  3
                </span>
                <div className="leading-relaxed">
                  Confirmá en <span className="font-semibold text-white">Instalar</span> para abrir
                  REACTIVE en pantalla completa sin barras del navegador.
                </div>
              </li>
            </ol>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full h-11 rounded-xl bg-[#005cf8] hover:bg-[#004ad1] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Smartphone className="w-4 h-4" />
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
};
