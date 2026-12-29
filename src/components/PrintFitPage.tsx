import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';

// A4 portrait (210 x 297 mm) with 8mm @page margins -> 194 x 281 mm printable area.
// We target 194 x 275 mm (~733 x 1038 px at 96 dpi) leaving a 6mm safety buffer
// so browsers never spill a trailing line onto an extra blank page.
export const A4_CONTENT_WIDTH_PX = 733;
export const A4_CONTENT_HEIGHT_PX = 1038;

interface PrintFitPageProps {
  children: React.ReactNode;
  /** 'print' renders at exact mm dimensions for @media print; 'preview' scales to fit parent width cleanly on screen. */
  mode: 'print' | 'preview';
  className?: string;
}

export const PrintFitPage: React.FC<PrintFitPageProps> = ({
  children,
  mode,
  className = '',
}) => {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const [contentScale, setContentScale] = useState(1);
  const [previewWidthScale, setPreviewWidthScale] = useState(1);

  const measure = useCallback(() => {
    const contentEl = contentRef.current;
    if (!contentEl) return;

    const naturalHeight = contentEl.scrollHeight || contentEl.offsetHeight;
    const naturalWidth = contentEl.scrollWidth || contentEl.offsetWidth || A4_CONTENT_WIDTH_PX;

    if (naturalHeight > 0) {
      const hScale = A4_CONTENT_HEIGHT_PX / naturalHeight;
      const wScale = A4_CONTENT_WIDTH_PX / naturalWidth;
      const next = Math.min(1, hScale, wScale);
      setContentScale(Math.max(0.45, Number(next.toFixed(4))));
    }

    if (mode === 'preview' && outerRef.current) {
      const availWidth = outerRef.current.clientWidth;
      if (availWidth > 0) {
        setPreviewWidthScale(Math.min(1, availWidth / (A4_CONTENT_WIDTH_PX + 40)));
      }
    }
  }, [mode]);

  useLayoutEffect(() => {
    measure();

    const contentEl = contentRef.current;
    const ro =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => measure()) : null;
    if (ro && contentEl) ro.observe(contentEl);
    if (ro && mode === 'preview' && outerRef.current) ro.observe(outerRef.current);

    window.addEventListener('beforeprint', measure);
    window.addEventListener('resize', measure);

    // Re-measure shortly after fonts/images settle
    const t = window.setTimeout(measure, 150);

    return () => {
      ro?.disconnect();
      window.removeEventListener('beforeprint', measure);
      window.removeEventListener('resize', measure);
      window.clearTimeout(t);
    };
  }, [measure, mode]);

  if (mode === 'preview') {
    const paperWidthPx = A4_CONTENT_WIDTH_PX + 40;
    const paperHeightPx = A4_CONTENT_HEIGHT_PX + 40;
    const paperScale = previewWidthScale;
    const offsetX = Math.max(0, (A4_CONTENT_WIDTH_PX - A4_CONTENT_WIDTH_PX * contentScale) / 2);

    return (
      <div
        ref={outerRef}
        className={`w-full overflow-hidden bg-white border border-neutral-300 shadow-lg ${className}`}
        style={{ height: `${Math.max(260, Math.round(paperHeightPx * paperScale))}px` }}
      >
        <div
          data-pdf-page="true"
          style={{
            width: `${paperWidthPx}px`,
            height: `${paperHeightPx}px`,
            padding: '20px',
            boxSizing: 'border-box',
            backgroundColor: '#ffffff',
            transform: `scale(${paperScale})`,
            transformOrigin: 'top left',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: `${A4_CONTENT_WIDTH_PX}px`,
              height: `${A4_CONTENT_HEIGHT_PX}px`,
              overflow: 'hidden',
            }}
          >
            <div
              ref={contentRef}
              style={{
                width: `${A4_CONTENT_WIDTH_PX}px`,
                transform: contentScale < 1 ? `translateX(${offsetX}px) scale(${contentScale})` : undefined,
                transformOrigin: 'top left',
              }}
            >
              {children}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Print mode: exact A4 printable box with auto-scaled single-page content
  return (
    <div className={`print-page-frame ${className}`}>
      <div
        ref={contentRef}
        className="print-page-content"
        style={{
          width: `${A4_CONTENT_WIDTH_PX}px`,
          transform: contentScale < 1 ? `scale(${contentScale})` : undefined,
          transformOrigin: 'top center',
        }}
      >
        {children}
      </div>
    </div>
  );
};
