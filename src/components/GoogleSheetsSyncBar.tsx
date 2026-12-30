import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Sheet,
  Upload,
  X,
} from 'lucide-react';
import {
  applyImportPreviewToLedger,
  downloadMonthXlsx,
  getMonthTabTitle,
  parseSpreadsheetFileToImportPreview,
  SheetImportPreview,
  SpreadsheetFileImportResult,
} from '../lib/googleSheetsSync';
import { formatCurrency } from '../lib/utils';
import { ClientProfile, MonthlyLedger } from '../types';

interface GoogleSheetsSyncBarProps {
  ledger: MonthlyLedger;
  clients: ClientProfile[];
  /** Kept for compatibility with MonthlyCashflowSheet state tracking. */
  changeVersion?: number;
  onImportFromSheet: (
    importedLedger: MonthlyLedger,
    preview: SheetImportPreview,
  ) => Promise<void>;
  onSelectMonthKey?: (monthKey: string) => void;
}

export const GoogleSheetsSyncBar: React.FC<GoogleSheetsSyncBarProps> = ({
  ledger,
  clients,
  onImportFromSheet,
}) => {
  const [downloading, setDownloading] = useState(false);
  const [readingFile, setReadingFile] = useState(false);
  const [statusState, setStatusState] = useState<'idle' | 'ok' | 'error'>('idle');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // File import preview modal state
  const [importData, setImportData] = useState<SpreadsheetFileImportResult | null>(null);
  const [selectedTabTitle, setSelectedTabTitle] = useState<string>('');
  const [includeUnmatched, setIncludeUnmatched] = useState(true);
  const [applyingImport, setApplyingImport] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const monthTab = getMonthTabTitle(ledger);

  const handleDownloadMonth = async () => {
    if (downloading) return;
    setDownloading(true);
    setStatusMessage(null);
    setStatusState('idle');
    try {
      const result = await downloadMonthXlsx(ledger, clients);
      setStatusState('ok');
      setStatusMessage(
        `Descargado "${result.filename}" (${result.rowCount} alumnos). Abrilo en Google Sheets o Excel conservando el formato REACTIVE.`,
      );
    } catch (error) {
      setStatusState('error');
      setStatusMessage(
        error instanceof Error
          ? error.message.slice(0, 180)
          : 'No se pudo generar el archivo descargable del mes.',
      );
    } finally {
      setDownloading(false);
    }
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setReadingFile(true);
    setStatusMessage(null);
    setStatusState('idle');
    setImportError(null);
    try {
      const parsed = await parseSpreadsheetFileToImportPreview(file, clients, monthTab);
      setImportData(parsed);
      setSelectedTabTitle(parsed.defaultTabTitle);
    } catch (error) {
      setStatusState('error');
      setStatusMessage(
        error instanceof Error
          ? error.message.slice(0, 180)
          : 'No se pudo leer el archivo (.xlsx o .csv).',
      );
    } finally {
      setReadingFile(false);
    }
  };

  const activePreview: SheetImportPreview | null =
    importData?.tabs.find((t) => t.title === selectedTabTitle)?.preview ||
    importData?.tabs[0]?.preview ||
    null;

  const handleConfirmImport = async () => {
    if (!activePreview || applyingImport) return;
    setApplyingImport(true);
    setImportError(null);
    try {
      const mergedLedger = applyImportPreviewToLedger(activePreview, ledger, {
        includeUnmatched,
      });
      await onImportFromSheet(mergedLedger, activePreview);
      setImportData(null);
      setStatusState('ok');
      setStatusMessage(
        `Importados ${
          includeUnmatched ? activePreview.rows.length : activePreview.matchedCount
        } alumnos y ${activePreview.expenses.length} gastos desde "${activePreview.tabTitle}" hacia ${monthTab}.`,
      );
    } catch (error) {
      setImportError(
        error instanceof Error
          ? error.message.slice(0, 180)
          : 'No se pudieron aplicar los datos del archivo.',
      );
    } finally {
      setApplyingImport(false);
    }
  };

  return (
    <>
      <section className="rounded-2xl bg-white border border-neutral-200/90 p-4 shadow-xs font-sans">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
          {/* Left: Icon + Title + Explanation */}
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
              <Sheet className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h4 className="text-sm font-bold text-[#111315]">
                  Google Sheets · Pagos y Caja
                </h4>
                <span className="text-xs font-mono font-semibold text-[#005cf8]">
                  · Solapa {monthTab}
                </span>
              </div>
              <p className="text-xs text-neutral-500 mt-0.5">
                Descargá la planilla de <strong className="text-neutral-700">{monthTab}</strong> (.xlsx) con el diseño, fórmulas y colores de REACTIVE lista para subir a Google Sheets o abrir en Excel.
              </p>
            </div>
          </div>

          {/* Right: Month Download + File Import */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleDownloadMonth()}
              disabled={downloading}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold shadow-xs transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              {downloading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              {downloading ? 'Generando...' : `Descargar ${monthTab} (.xlsx)`}
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={readingFile}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl border border-neutral-300 bg-white hover:border-[#005cf8] hover:text-[#005cf8] text-xs font-semibold text-[#111315] transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              {readingFile ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              Importar (.xlsx / .csv)
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              onChange={(e) => void handleUploadFile(e)}
              className="hidden"
            />
          </div>
        </div>

        {/* Inline feedback */}
        {statusMessage && (
          <div
            className={`mt-3 pt-2.5 border-t border-neutral-100 flex items-center gap-2 text-xs font-medium ${
              statusState === 'error'
                ? 'text-red-600'
                : statusState === 'ok'
                ? 'text-emerald-700'
                : 'text-neutral-600'
            }`}
          >
            {statusState === 'error' ? (
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            ) : statusState === 'ok' ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            ) : null}
            <span>{statusMessage}</span>
          </div>
        )}
      </section>

      {/* Import from Spreadsheet File Modal */}
      {importData && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Importar planilla de pagos"
          className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 font-sans"
          onClick={() => !applyingImport && setImportData(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-[#0E1014] text-white border border-white/15 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              aria-hidden="true"
              className="h-[2px] w-full bg-gradient-to-r from-[#005cf8] via-white/30 to-[#C2184C]"
            />
            <div className="p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-xl bg-[#005cf8]/20 border border-[#005cf8]/40 text-[#8FB9FF] flex items-center justify-center shrink-0">
                    <FileSpreadsheet className="w-4 h-4" />
                  </span>
                  <div>
                    <h3 className="text-base font-bold text-white">
                      Importar planilla a {monthTab}
                    </h3>
                    <p className="text-xs text-neutral-400 mt-0.5 truncate max-w-[300px]">
                      {importData.fileName}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => !applyingImport && setImportData(null)}
                  aria-label="Cerrar"
                  className="w-8 h-8 rounded-full flex items-center justify-center text-neutral-400 hover:text-white hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {importData.tabs.length > 1 && (
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-neutral-400 mb-1.5">
                    Solapa del archivo
                  </label>
                  <select
                    value={selectedTabTitle}
                    onChange={(e) => setSelectedTabTitle(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-[#161920] border border-white/15 text-xs font-semibold text-white focus:outline-none focus:border-[#005cf8]"
                  >
                    {importData.tabs.map((t) => (
                      <option key={t.title} value={t.title} className="bg-[#0E1014]">
                        {t.title} ({t.preview.rows.length} alumnos)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {activePreview && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    <div className="rounded-xl bg-[#161920] border border-white/10 p-3">
                      <span className="text-[10px] uppercase tracking-wider text-neutral-400">
                        Alumnos detectados
                      </span>
                      <p className="text-lg font-bold font-mono tabular-nums text-white mt-0.5">
                        {activePreview.rows.length}
                      </p>
                      <p className="text-[11px] text-neutral-400">
                        {activePreview.matchedCount} vinculados · {activePreview.unmatchedCount} nuevos
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#65A30D]/20 border border-[#65A30D]/40 p-3">
                      <span className="text-[10px] uppercase tracking-wider text-lime-300">
                        Efectivo
                      </span>
                      <p className="text-base font-bold font-mono tabular-nums text-white mt-0.5">
                        {formatCurrency(activePreview.totalCash, 'ARS')}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#005cf8]/20 border border-[#005cf8]/40 p-3">
                      <span className="text-[10px] uppercase tracking-wider text-[#8FB9FF]">
                        Transferencia
                      </span>
                      <p className="text-base font-bold font-mono tabular-nums text-white mt-0.5">
                        {formatCurrency(activePreview.totalTransfer, 'ARS')}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl bg-white/[0.04] border border-white/10 px-3.5 py-2.5 text-xs text-neutral-300 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Estado: <strong className="text-emerald-400">{activePreview.paidCount} ✓</strong> ·{' '}
                      <strong className="text-red-400">{activePreview.oweCount} ✕</strong>
                    </span>
                    <span>
                      Gastos:{' '}
                      <strong className="text-red-400">
                        {activePreview.expenses.length} ítems ({formatCurrency(activePreview.totalExpenses, 'ARS')})
                      </strong>
                    </span>
                  </div>

                  {activePreview.unmatchedCount > 0 && (
                    <label className="flex items-start gap-2.5 rounded-xl bg-white/[0.03] border border-white/10 p-3 text-xs text-neutral-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeUnmatched}
                        onChange={(e) => setIncludeUnmatched(e.target.checked)}
                        className="mt-0.5 rounded border-white/30 bg-black text-[#005cf8] focus:ring-[#005cf8]"
                      />
                      <span>
                        Incluir también los{' '}
                        <strong className="text-white">{activePreview.unmatchedCount} nombres</strong>{' '}
                        de la planilla que todavía no coinciden con la lista de alumnos.
                      </span>
                    </label>
                  )}
                </div>
              )}

              {importError && (
                <div className="rounded-xl bg-red-500/10 border border-red-500/35 px-3.5 py-2.5 text-xs text-red-300">
                  {importError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setImportData(null)}
                  disabled={applyingImport}
                  className="h-10 px-4 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-neutral-200 transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmImport()}
                  disabled={
                    applyingImport || !activePreview || activePreview.rows.length === 0
                  }
                  className="h-10 px-4 rounded-xl bg-[#005cf8] hover:bg-[#004ad1] text-xs font-semibold text-white transition-colors disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  {applyingImport ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Importando...
                    </>
                  ) : (
                    `Aplicar a ${monthTab}`
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
