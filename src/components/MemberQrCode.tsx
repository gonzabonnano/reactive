import React, { useMemo } from 'react';
import QRCode from 'qrcode';

interface MemberQrCodeProps {
  value: string;
  size?: 'sm' | 'lg';
}

export const MemberQrCode: React.FC<MemberQrCodeProps> = ({ value, size = 'sm' }) => {
  const { pathData, viewBoxSize } = useMemo(() => {
    const qr = QRCode.create(value, { errorCorrectionLevel: 'H' });
    const count = qr.modules.size;
    const parts: string[] = [];

    for (let r = 0; r < count; r += 1) {
      for (let c = 0; c < count; c += 1) {
        if (qr.modules.get(r, c)) {
          parts.push(`M${c} ${r}h1v1h-1z`);
        }
      }
    }

    return {
      pathData: parts.join(''),
      viewBoxSize: count,
    };
  }, [value]);

  const isLarge = size === 'lg';

  return (
    <div
      className={`relative inline-flex items-center justify-center bg-white ${
        isLarge ? 'w-56 h-56 sm:w-64 sm:h-64' : 'w-11 h-11 sm:w-12 sm:h-12'
      }`}
    >
      <svg
        viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
        className="w-full h-full block"
        shapeRendering="crispEdges"
        role="img"
        aria-label="Código QR de credencial de socio"
      >
        <rect width={viewBoxSize} height={viewBoxSize} fill="#FFFFFF" />
        <path d={pathData} fill="#0A0A0C" />
      </svg>

      {/* Center REACTIVE brand logo badge sized within Error Correction Level H tolerance */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-white flex items-center justify-center ${
          isLarge
            ? 'w-12 h-12 sm:w-14 sm:h-14 rounded-[5px] border-2 border-[#0A0A0C] p-1.5 shadow-sm'
            : 'w-4 h-4 rounded-[3px] border border-[#0A0A0C] p-0.5'
        }`}
      >
        <img
          src="/assets/brand/reactive_isotipo_dark.png"
          alt=""
          className="w-full h-full object-contain"
        />
      </div>
    </div>
  );
};
