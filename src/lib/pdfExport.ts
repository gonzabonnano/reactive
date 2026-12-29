import { toJpeg } from 'html-to-image';
import { jsPDF } from 'jspdf';

/**
 * Captures every A4 page element ([data-pdf-page="true"]) inside `container`
 * and exports a multi-page A4 portrait PDF file (1 sheet per page).
 */
export async function exportPreviewPagesToPdf(
  container: HTMLElement,
  filename: string,
): Promise<number> {
  const pageEls = Array.from(
    container.querySelectorAll<HTMLElement>('[data-pdf-page="true"]'),
  );
  if (pageEls.length === 0) {
    throw new Error('No hay carillas disponibles para exportar.');
  }

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready.catch(() => undefined);
  }

  // Ensure every image inside the pages has decoded
  const imgs = Array.from(container.querySelectorAll<HTMLImageElement>('img'));
  await Promise.all(
    imgs.map((img) => {
      if (img.complete) return Promise.resolve();
      return new Promise<void>((resolve) => {
        img.addEventListener('load', () => resolve(), { once: true });
        img.addEventListener('error', () => resolve(), { once: true });
      });
    }),
  );

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageW = pdf.internal.pageSize.getWidth(); // 210mm
  const pageH = pdf.internal.pageSize.getHeight(); // 297mm

  for (let i = 0; i < pageEls.length; i += 1) {
    const el = pageEls[i];
    const width = el.offsetWidth || 773;
    const height = el.offsetHeight || 1078;

    const captureOpts = {
      width,
      height,
      pixelRatio: 2,
      quality: 0.94,
      backgroundColor: '#ffffff',
      style: {
        transform: 'none',
        margin: '0',
      },
    };

    let dataUrl: string;
    try {
      dataUrl = await toJpeg(el, captureOpts);
    } catch {
      // Fallback if external Google Fonts CSS throws CORS SecurityError during foreignObject capture
      dataUrl = await toJpeg(el, {
        ...captureOpts,
        skipFonts: true,
      });
    }

    if (i > 0) {
      pdf.addPage('a4', 'portrait');
    }

    // Preserve exact aspect ratio centered on A4 portrait
    const ratio = Math.min(pageW / width, pageH / height);
    const drawW = width * ratio;
    const drawH = height * ratio;
    const offsetX = (pageW - drawW) / 2;
    const offsetY = (pageH - drawH) / 2;

    pdf.addImage(dataUrl, 'JPEG', offsetX, offsetY, drawW, drawH, undefined, 'FAST');
  }

  const safeName = filename
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  pdf.save(safeName.endsWith('.pdf') ? safeName : `${safeName || 'rutina'}.pdf`);

  return pageEls.length;
}

/**
 * Attempts native browser `window.print()`.
 * Detects when the browser/iframe silently ignores `window.print()` (e.g., sandboxed iframe without `allow-modals`)
 * by monitoring `beforeprint` and execution duration.
 * Returns `true` if native printing triggered, `false` if blocked.
 */
export function tryBrowserPrint(): Promise<boolean> {
  return new Promise((resolve) => {
    let triggered = false;
    const onBeforePrint = () => {
      triggered = true;
    };
    window.addEventListener('beforeprint', onBeforePrint, { once: true });

    const startedAt = performance.now();
    try {
      window.print();
    } catch {
      window.removeEventListener('beforeprint', onBeforePrint);
      resolve(false);
      return;
    }
    const elapsed = performance.now() - startedAt;

    if (triggered || elapsed > 200) {
      window.removeEventListener('beforeprint', onBeforePrint);
      resolve(true);
      return;
    }

    window.setTimeout(() => {
      window.removeEventListener('beforeprint', onBeforePrint);
      resolve(triggered);
    }, 300);
  });
}
