import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPaste,
  FileText,
  Loader2,
  MessageSquarePlus,
  Sparkles,
  X,
} from 'lucide-react';
import {
  ParsedWhatsAppPaymentLine,
  parseWhatsAppPaymentMessages,
} from '../lib/whatsappPaymentsParser';
import { formatCurrency } from '../lib/utils';
import { CashflowStatus, ClientProfile, MonthlyLedger } from '../types';

export interface WhatsAppImportApplyItem {
  dni: string;
  status: CashflowStatus;
  cashAmount: number;
  transferAmount: number;
  observations: string;
}

interface WhatsAppImportModalProps {
  monthLabel: string;
  clients: ClientProfile[];
  currentLedger: MonthlyLedger;
  onClose: () => void;
  onApplyPayments: (
    items: WhatsAppImportApplyItem[],
    addToExisting: boolean,
  ) => Promise<void>;
}

const SAMPLE_CHAT_SNIPPET = [
  '[18:10, 29/12/2026] Gonza: Laila Lerner 60mil efectivo, Juan Marcó 65mil transferencia',
  '[18:15, 29/12/2026] Amigo: Sandra Caunedo 40mil efectivo 25mil transferencia',
  '[18:22, 29/12/2026] Gonza: Tatiana 60.000 transf faltan 5mil',
  '[18:25, 29/12/2026] Amigo: Martina Laitan Ferro suspende trabajo en Miramar',
].join('\n');

export const WhatsAppImportModal: React.FC<WhatsAppImportModalProps> = ({
  monthLabel,
  clients,
  currentLedger,
  onClose,
  onApplyPayments,
}) => {
  const [rawText, setRawText] = useState('');
  const [lines, setLines] = useState<ParsedWhatsAppPaymentLine[]>([]);
  const [addToExisting, setAddToExisting] = useState(false);
  const [clipboardNotice, setClipboardNotice] = useState<string | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [applying, setApplying] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!rawText.trim()) {
      setLines([]);
      return;
    }
    setLines(parseWhatsAppPaymentMessages(rawText, clients, currentLedger));
  }, [rawText, clients, currentLedger]);

  const clientByDni = useMemo(() => {
    const map = new Map<string, ClientProfile>();
    for (const c of clients) {
      map.set(c.dni, c);
    }
    return map;
  }, [clients]);

  const sortedClients = useMemo(
    () => [...clients].sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [clients],
  );

  const readyLines = useMemo(
    () => lines.filter((l) => l.selected && Boolean(l.matchedDni)),
    [lines],
  );

  const unmatchedCount = useMemo(
    () => lines.filter((l) => l.selected && !l.matchedDni).length,
    [lines],
  );

  const totalPreviewCash = useMemo(
    () => readyLines.reduce((sum, l) => sum + (Number(l.cashAmount) || 0), 0),
    [readyLines],
  );

  const totalPreviewTransfer = useMemo(
    () => readyLines.reduce((sum, l) => sum + (Number(l.transferAmount) || 0), 0),
    [readyLines],
  );

  const handlePasteFromClipboard = async () => {
    setClipboardNotice(null);
    if (!navigator.clipboard?.readText) {
      setClipboardNotice(
        'Tu navegador no permite leer el portapapeles directo. Hacé clic en el cuadro y pegá con Ctrl+V (o Cmd+V).',
      );
      return;
    }
    try {
      const clip = await navigator.clipboard.readText();
      if (!clip.trim()) {
        setClipboardNotice('El portapapeles está vacío.');
        return;
      }
      setRawText((prev) => (prev.trim() ? `${prev.trim()}\n${clip}` : clip));
    } catch {
      setClipboardNotice(
        'Permiso de portapapeles bloqueado. Hacé clic en el cuadro de texto y pegá con Ctrl+V (o Cmd+V).',
      );
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setClipboardNotice(null);
    try {
      const content = await file.text();
      setRawText(content);
    } catch {
      setClipboardNotice('No se pudo leer el archivo seleccionado.');
    }
  };

  const updateLine = (
    id: string,
    patch: Partial<ParsedWhatsAppPaymentLine>,
  ) => {
    setLines((prev) =>
      prev.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    );
  };

  const handleClientSelect = (lineId: string, dni: string) => {
    const existingEntry = dni ? currentLedger.entries[dni] : undefined;
    const alreadyPaidInLedger = Boolean(
      existingEntry &&
        (existingEntry.status === 'PAGO' ||
          (Number(existingEntry.cashAmount) || 0) +
            (Number(existingEntry.transferAmount) || 0) >
            0),
    );
    updateLine(lineId, {
      matchedDni: dni || null,
      alreadyPaidInLedger,
      selected: Boolean(dni),
    });
  };

  const handleAmountChange = (
    lineId: string,
    field: 'cashAmount' | 'transferAmount',
    value: number,
  ) => {
    const clean = Math.max(0, Number.isFinite(value) ? value : 0);
    setLines((prev) =>
      prev.map((row) => {
        if (row.id !== lineId) return row;
        const nextCash = field === 'cashAmount' ? clean : row.cashAmount;
        const nextTransfer =
          field === 'transferAmount' ? clean : row.transferAmount;
        const nextStatus: CashflowStatus =
          nextCash + nextTransfer > 0 && row.status !== 'SUSPENDE'
            ? 'PAGO'
            : row.status;
        return {
          ...row,
          [field]: clean,
          status: nextStatus,
        };
      }),
    );
  };

  const handleSubmit = async () => {
    if (readyLines.length === 0 || applying) return;
    setApplyError(null);
    setApplying(true);

    // Combine multiple lines targeting the same student within this paste batch
    const grouped = new Map<string, WhatsAppImportApplyItem>();
    for (const row of readyLines) {
      if (!row.matchedDni) continue;
      const prev = grouped.get(row.matchedDni);
      if (!prev) {
        grouped.set(row.matchedDni, {
          dni: row.matchedDni,
          status: row.status,
          cashAmount: Number(row.cashAmount) || 0,
          transferAmount: Number(row.transferAmount) || 0,
          observations: row.observations.trim(),
        });
      } else {
        const mergedCash = prev.cashAmount + (Number(row.cashAmount) || 0);
        const mergedTransfer =
          prev.transferAmount + (Number(row.transferAmount) || 0);
        const obsParts = [prev.observations, row.observations.trim()].filter(
          Boolean,
        );
        grouped.set(row.matchedDni, {
          dni: row.matchedDni,
          status:
            mergedCash + mergedTransfer > 0
              ? 'PAGO'
              : row.status || prev.status,
          cashAmount: mergedCash,
          transferAmount: mergedTransfer,
          observations: Array.from(new Set(obsParts)).join(' · '),
        });
      }
    }

    try {
      await onApplyPayments(Array.from(grouped.values()), addToExisting);
      onClose();
    } catch {
      setApplyError(
        'Ocurrió un error al guardar algunos pagos. Verificá tu conexión e intentá de nuevo.',
      );
      setApplying(false);
    }
  };

  const statusSelectClasses = (st: CashflowStatus) => {
    if (st === 'PAGO') return 'bg-[#15803D] text-white border-[#15803D]';
    if (st === 'DEBE') return 'bg-[#B91C1C] text-white border-[#B91C1C]';
    if (st === 'SUSPENDE') return 'bg-[#6D28D9] text-white border-[#6D28D9]';
    return 'bg-[#52525B] text-white border-[#52525B]';
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Cargar pagos desde WhatsApp para ${monthLabel}`}
      className="fixed inset-0 z-[75] bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      onClick={() => {
        if (!applying) onClose();
      }}
    >
      <div
        className="w-full max-w-5xl max-h-[92vh] bg-white border border-neutral-900 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#0A0A0C] text-white px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 bg-[#15803D] flex items-center justify-center shrink-0">
              <MessageSquarePlus className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <h3 className="font-sheet italic text-lg sm:text-xl font-extrabold uppercase tracking-wide truncate">
                Cargar pagos desde WhatsApp · {monthLabel}
              </h3>
              <p className="text-[11px] text-neutral-400">
                Pegá los mensajes del chat o subí el archivo exportado (.txt) y revisá antes de aplicar.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={applying}
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="text-neutral-300 hover:text-white disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
          {/* Input controls */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="whatsapp-paste-input"
                className="text-xs font-bold uppercase tracking-wider text-neutral-700"
              >
                Mensajes del chat de WhatsApp
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handlePasteFromClipboard}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534]"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  Pegar del portapapeles
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-neutral-300 bg-white text-xs font-semibold text-neutral-800 hover:border-[#111315]"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Subir chat (.txt)
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,text/plain"
                  onChange={handleFileChange}
                  className="hidden"
                />

                {rawText.trim() ? (
                  <button
                    type="button"
                    onClick={() => setRawText('')}
                    className="px-2.5 py-1.5 border border-neutral-300 bg-white text-xs font-medium text-neutral-600 hover:text-red-600 hover:border-red-300"
                  >
                    Limpiar
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setRawText(SAMPLE_CHAT_SNIPPET)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-neutral-300 bg-neutral-50 text-xs font-medium text-neutral-700 hover:border-[#005cf8] hover:text-[#005cf8]"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Ver ejemplo
                  </button>
                )}
              </div>
            </div>

            <textarea
              id="whatsapp-paste-input"
              rows={4}
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
                if (clipboardNotice) setClipboardNotice(null);
              }}
              placeholder={
                'Pegá acá mensajes de WhatsApp, por ejemplo:\npepito 60mil efectivo, fulano 65mil transferencia\n[18:24, 29/12/2026] Gonza: Sandra Caunedo 40mil efectivo 25mil transferencia\nTatiana 60.000 transf faltan 5mil'
              }
              className="w-full p-3 border border-neutral-300 bg-neutral-50 text-xs sm:text-sm font-mono text-[#111315] placeholder:text-neutral-400 focus:outline-none focus:bg-white focus:border-[#005cf8]"
            />

            {clipboardNotice && (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 px-3 py-2">
                {clipboardNotice}
              </p>
            )}
          </div>

          {/* Options + Live KPI summary */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-neutral-50 border border-neutral-200 p-3">
            <label className="inline-flex items-start gap-2 cursor-pointer text-xs text-neutral-700">
              <input
                type="checkbox"
                checked={addToExisting}
                onChange={(e) => setAddToExisting(e.target.checked)}
                className="mt-0.5 accent-[#005cf8]"
              />
              <span>
                <strong className="text-[#111315]">
                  Sumar a montos ya cargados en {monthLabel}
                </strong>
                <span className="block text-[11px] text-neutral-500">
                  {addToExisting
                    ? 'Se sumará sobre lo que ya figure en efectivo/transferencia.'
                    : 'Por defecto reemplaza el monto de la fila (evita duplicar si pegás dos veces).'}
                </span>
              </span>
            </label>

            {lines.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono shrink-0">
                <span className="px-2 py-1 bg-white border border-neutral-300 font-semibold text-neutral-800">
                  Detectados: {lines.length}
                </span>
                <span className="px-2 py-1 bg-emerald-50 border border-emerald-300 font-bold text-emerald-800">
                  Listos: {readyLines.length}
                </span>
                {unmatchedCount > 0 && (
                  <span className="px-2 py-1 bg-amber-50 border border-amber-300 font-bold text-amber-800">
                    Sin alumno: {unmatchedCount}
                  </span>
                )}
                <span className="px-2 py-1 bg-[#ECFCCB] border border-[#84CC16] font-bold text-[#365314]">
                  Efvo: {formatCurrency(totalPreviewCash, 'ARS')}
                </span>
                <span className="px-2 py-1 bg-[#DBEAFE] border border-[#60A5FA] font-bold text-[#1E3A8A]">
                  Transf: {formatCurrency(totalPreviewTransfer, 'ARS')}
                </span>
              </div>
            )}
          </div>

          {/* Preview Table */}
          {rawText.trim() && lines.length === 0 ? (
            <div className="border border-neutral-200 p-6 text-center text-xs text-neutral-500">
              No se detectaron líneas de pago todavía. Probá incluir nombre y monto o estado (ej:{' '}
              <span className="font-mono text-neutral-700">
                Laila Lerner 60mil efectivo
              </span>
              ,{' '}
              <span className="font-mono text-neutral-700">
                Juan Marcó 65k transf
              </span>
              ).
            </div>
          ) : lines.length > 0 ? (
            <div className="border border-neutral-300 overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[820px] text-xs">
                <thead>
                  <tr className="bg-[#0A0A0C] text-white text-[11px] font-bold uppercase tracking-wider">
                    <th className="py-2 px-2 w-10 text-center">Incluir</th>
                    <th className="py-2 px-3 min-w-[200px]">Mensaje detectado</th>
                    <th className="py-2 px-2 min-w-[210px]">Alumno en sistema</th>
                    <th className="py-2 px-2 w-28 text-center">Estado</th>
                    <th className="py-2 px-2 w-28 text-right bg-[#4D7C0F]/90">
                      Efectivo
                    </th>
                    <th className="py-2 px-2 w-28 text-right bg-[#005cf8]">
                      Transfer.
                    </th>
                    <th className="py-2 px-2 min-w-[140px]">Observaciones</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((line) => {
                    const candidateSet = new Set(line.candidateDnis);
                    const candidateClients = line.candidateDnis
                      .map((dni) => clientByDni.get(dni))
                      .filter((c): c is ClientProfile => Boolean(c));
                    const remainingClients = sortedClients.filter(
                      (c) => !candidateSet.has(c.dni),
                    );
                    const isAmbiguous =
                      Boolean(line.matchedDni) &&
                      line.matchConfidence === 'partial' &&
                      line.candidateDnis.length > 1;

                    return (
                      <tr
                        key={line.id}
                        className={`border-b border-neutral-200 ${
                          line.selected ? 'bg-white' : 'bg-neutral-50 opacity-60'
                        }`}
                      >
                        <td className="py-2 px-2 text-center">
                          <input
                            type="checkbox"
                            checked={line.selected}
                            onChange={(e) =>
                              updateLine(line.id, { selected: e.target.checked })
                            }
                            aria-label={`Incluir ${line.extractedName}`}
                            className="accent-[#005cf8] cursor-pointer"
                          />
                        </td>

                        <td className="py-2 px-3 align-top">
                          <div className="font-medium text-[#111315] break-words">
                            {line.rawLine}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            {!line.matchedDni ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-red-700 bg-red-50 border border-red-200 px-1.5 py-0.5">
                                <AlertTriangle className="w-3 h-3" />
                                Elegir alumno manualmente
                              </span>
                            ) : line.alreadyPaidInLedger ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-300 px-1.5 py-0.5">
                                <AlertTriangle className="w-3 h-3" />
                                Ya figura PAGO en {monthLabel}
                              </span>
                            ) : isAmbiguous ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-800 bg-blue-50 border border-blue-200 px-1.5 py-0.5">
                                Verificar ({line.candidateDnis.length} similares)
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5">
                                <CheckCircle2 className="w-3 h-3" />
                                Coincidencia{' '}
                                {line.matchConfidence === 'exact'
                                  ? 'exacta'
                                  : 'sugerida'}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-2 px-2 align-top">
                          <select
                            value={line.matchedDni || ''}
                            onChange={(e) =>
                              handleClientSelect(line.id, e.target.value)
                            }
                            aria-label={`Alumno para ${line.extractedName}`}
                            className={`w-full h-8 px-2 text-xs border bg-white focus:outline-none focus:border-[#005cf8] ${
                              !line.matchedDni && line.selected
                                ? 'border-red-400 bg-red-50/40'
                                : 'border-neutral-300'
                            }`}
                          >
                            <option value="">— Seleccionar alumno —</option>
                            {candidateClients.length > 0 && (
                              <optgroup label="Coincidencias sugeridas">
                                {candidateClients.map((c) => (
                                  <option key={`cand_${c.dni}`} value={c.dni}>
                                    {c.fullName}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            <optgroup label="Todos los alumnos">
                              {remainingClients.map((c) => (
                                <option key={`all_${c.dni}`} value={c.dni}>
                                  {c.fullName}
                                </option>
                              ))}
                            </optgroup>
                          </select>
                        </td>

                        <td className="py-2 px-2 align-top">
                          <select
                            value={line.status}
                            onChange={(e) =>
                              updateLine(line.id, {
                                status: e.target.value as CashflowStatus,
                              })
                            }
                            className={`w-full h-8 px-1.5 text-[11px] font-bold uppercase border rounded-none cursor-pointer focus:outline-none ${statusSelectClasses(line.status)}`}
                          >
                            <option
                              value="PAGO"
                              className="bg-white text-[#15803D]"
                            >
                              PAGO
                            </option>
                            <option
                              value="DEBE"
                              className="bg-white text-[#B91C1C]"
                            >
                              DEBE
                            </option>
                            <option
                              value="SUSPENDE"
                              className="bg-white text-[#6D28D9]"
                            >
                              SUSPENDE
                            </option>
                            <option
                              value="PENDIENTE"
                              className="bg-white text-[#52525B]"
                            >
                              PENDIENTE
                            </option>
                          </select>
                        </td>

                        <td className="p-0 bg-[#ECFCCB] border-l border-neutral-200 align-top">
                          <input
                            type="number"
                            min={0}
                            value={line.cashAmount || ''}
                            onChange={(e) =>
                              handleAmountChange(
                                line.id,
                                'cashAmount',
                                Number(e.target.value) || 0,
                              )
                            }
                            placeholder="—"
                            className="w-full h-10 px-2 text-right font-mono tabular-nums font-semibold text-[#111315] bg-transparent focus:outline-none focus:bg-[#D9F99D]"
                          />
                        </td>

                        <td className="p-0 bg-[#DBEAFE] border-l border-neutral-200 align-top">
                          <input
                            type="number"
                            min={0}
                            value={line.transferAmount || ''}
                            onChange={(e) =>
                              handleAmountChange(
                                line.id,
                                'transferAmount',
                                Number(e.target.value) || 0,
                              )
                            }
                            placeholder="—"
                            className="w-full h-10 px-2 text-right font-mono tabular-nums font-semibold text-[#111315] bg-transparent focus:outline-none focus:bg-[#BFDBFE]"
                          />
                        </td>

                        <td className="p-0 bg-[#F3F4F6] border-l border-neutral-200 align-top">
                          <input
                            type="text"
                            value={line.observations}
                            onChange={(e) =>
                              updateLine(line.id, {
                                observations: e.target.value,
                              })
                            }
                            placeholder="Notas..."
                            className="w-full h-10 px-2 text-xs text-[#111315] bg-transparent focus:outline-none focus:bg-white"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : null}

          {applyError && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2">
              {applyError}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-neutral-50 border-t border-neutral-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <p className="text-[11px] text-neutral-500">
            Al aplicar se guarda en la tabla, actualiza la ficha del alumno y sincroniza Google Sheets si está activo.
          </p>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              disabled={applying}
              onClick={onClose}
              className="px-4 py-2 border border-neutral-300 bg-white text-xs font-semibold text-neutral-700 hover:border-[#111315] disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={readyLines.length === 0 || applying}
              onClick={handleSubmit}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#15803D] text-white text-xs font-semibold hover:bg-[#166534] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {applying ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Aplicando...
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Aplicar {readyLines.length} pago(s) a {monthLabel}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
