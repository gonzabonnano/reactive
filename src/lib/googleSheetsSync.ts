import type ExcelJS from 'exceljs';
import {
  CashflowStatus,
  ClientProfile,
  ExpenseItem,
  MonthlyLedger,
  MonthlyLedgerEntry,
} from '../types';

export interface ParsedSheetRow {
  importKey: string;
  matchedClient: ClientProfile | null;
  clientName: string;
  dueDay: number;
  status: CashflowStatus;
  cashAmount: number;
  transferAmount: number;
  observations: string;
  modality: string;
  reminderSent: boolean;
}

export interface SheetImportPreview {
  tabTitle: string;
  rows: ParsedSheetRow[];
  matchedCount: number;
  unmatchedCount: number;
  expenses: ExpenseItem[];
  totalCash: number;
  totalTransfer: number;
  totalExpenses: number;
  paidCount: number;
  oweCount: number;
}

export interface SpreadsheetFileImportResult {
  fileName: string;
  tabs: Array<{ title: string; preview: SheetImportPreview }>;
  defaultTabTitle: string;
}

type ExcelJsModule = typeof import('exceljs') & { default?: typeof import('exceljs') };

async function createWorkbook(): Promise<ExcelJS.Workbook> {
  const mod = (await import('exceljs')) as ExcelJsModule;
  const WorkbookCtor = mod.Workbook || mod.default?.Workbook;
  if (!WorkbookCtor) {
    throw new Error('No se pudo inicializar el generador de planillas Excel.');
  }
  return new WorkbookCtor();
}

/**
 * Clean month tab name (e.g. "ENERO", "DICIEMBRE") matching the user's CUOTAS - REACTIVE workbook.
 */
export function getMonthTabTitle(ledger: Pick<MonthlyLedger, 'monthLabel' | 'monthKey'>): string {
  const raw = (ledger.monthLabel || ledger.monthKey || 'ENERO').trim().toUpperCase();
  // Excel sheet names cannot exceed 31 chars or contain \ / ? * [ ] :
  return raw.replace(/[\\/?*[\]:]/g, '').slice(0, 31) || 'CUOTAS';
}

export function normalizeNameForMatch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parses Argentine currency values like "$1.020.000", "198.700", "$20.000",
 * "$12.500,50", or plain numbers into numeric ARS values.
 */
export function parseArsAmount(raw: unknown): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? Math.max(0, Math.round(raw * 100) / 100) : 0;
  }
  if (typeof raw !== 'string') return 0;

  const cleaned = raw.replace(/[\$\s\u00A0]/g, '').trim();
  if (!cleaned) return 0;

  if (!/^-?[\d.,]+$/.test(cleaned)) {
    return 0;
  }

  let normalized = cleaned;
  const hasDot = cleaned.includes('.');
  const hasComma = cleaned.includes(',');

  if (hasDot && hasComma) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (hasDot) {
    if (/^-?\d{1,3}(\.\d{3})+$/.test(cleaned)) {
      normalized = cleaned.replace(/\./g, '');
    }
  } else if (hasComma) {
    if (/^-?\d{1,3}(,\d{3})+$/.test(cleaned)) {
      normalized = cleaned.replace(/,/g, '');
    } else {
      normalized = cleaned.replace(',', '.');
    }
  }

  const num = Number(normalized);
  return Number.isFinite(num) ? Math.max(0, num) : 0;
}

function parseCashflowStatus(raw: unknown, hasMoney: boolean): CashflowStatus | null {
  const norm = String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();

  if (!norm) {
    return hasMoney ? 'PAGO' : null;
  }
  if (norm === 'PAGO' || norm === 'PAGADO' || norm === 'OK' || norm === 'AL DIA') {
    return 'PAGO';
  }
  if (norm === 'DEBE' || norm === 'VENCIDO' || norm === 'IMPAGO') {
    return 'DEBE';
  }
  if (norm === 'SUSPENDE' || norm === 'SUSPENDIDO' || norm === 'BAJA') {
    return 'SUSPENDE';
  }
  if (norm === 'PENDIENTE' || norm === 'POR VENCER') {
    return hasMoney ? 'PAGO' : 'PENDIENTE';
  }
  return null;
}

function buildDeterministicSheetKey(name: string, usedKeys: Set<string>): string {
  const slug = normalizeNameForMatch(name).replace(/\s+/g, '_').slice(0, 36) || 'alumno';
  let candidate = `sheet_${slug}`;
  let suffix = 2;
  while (usedKeys.has(candidate)) {
    candidate = `sheet_${slug}_${suffix}`;
    suffix += 1;
  }
  usedKeys.add(candidate);
  return candidate;
}

/**
 * Parses rows from a "CUOTAS - REACTIVE 2026" style tab (A..F template)
 * into a structured preview ready to merge into Web Pagos.
 */
export function parseSheetRowsToImportPreview(
  tabTitle: string,
  rawRows: unknown[][],
  clients: ClientProfile[],
): SheetImportPreview {
  const rows = Array.isArray(rawRows) ? rawRows : [];

  const clientByDni = new Map<string, ClientProfile>();
  const clientByName = new Map<string, ClientProfile>();
  for (const c of clients) {
    clientByDni.set(c.dni.replace(/\D/g, ''), c);
    clientByName.set(normalizeNameForMatch(c.fullName), c);
  }

  let headerRowIdx = -1;
  let colReminder = 0;
  let colClient = 1;
  let colStatus = 2;
  let colCash = 3;
  let colTransfer = 4;
  let colObs = 5;
  let colDni = -1;

  for (let i = 0; i < Math.min(rows.length, 25); i += 1) {
    const r = rows[i] || [];
    const normCells = r.map((cell) => normalizeNameForMatch(String(cell ?? '')));
    const clientIdx = normCells.findIndex((c) => c === 'cliente' || c === 'alumno');
    const hasPaymentCol = normCells.some(
      (c) => c === 'estado' || c === 'efectivo' || c === 'transferencia',
    );
    if (clientIdx >= 0 && hasPaymentCol) {
      headerRowIdx = i;
      colClient = clientIdx;
      const idxDni = normCells.findIndex((c) => c === 'dni');
      const idxRem = r.findIndex((cell) => String(cell ?? '').includes('📲'));
      const idxStatus = normCells.findIndex((c) => c === 'estado');
      const idxCash = normCells.findIndex((c) => c.startsWith('efectivo'));
      const idxTransfer = normCells.findIndex((c) => c.startsWith('transferencia'));
      const idxObs = normCells.findIndex((c) => c.startsWith('observacion'));

      colDni = idxDni;
      colReminder = idxRem >= 0 ? idxRem : Math.max(0, clientIdx - 1);
      if (idxStatus >= 0) colStatus = idxStatus;
      if (idxCash >= 0) colCash = idxCash;
      if (idxTransfer >= 0) colTransfer = idxTransfer;
      if (idxObs >= 0) colObs = idxObs;
      break;
    }
  }

  let expensesHeaderIdx = -1;
  let expConceptCol = 0;
  let expAmountCol = 1;
  let expNotesCol = 2;

  for (let i = Math.max(0, headerRowIdx + 1); i < rows.length; i += 1) {
    const r = rows[i] || [];
    const normCells = r.map((cell) => normalizeNameForMatch(String(cell ?? '')));
    const gIdx = normCells.findIndex((c) => c === 'gastos' || c === 'concepto');
    const mIdx = normCells.findIndex((c) => c.startsWith('monto'));
    if (gIdx >= 0 && mIdx >= 0) {
      expensesHeaderIdx = i;
      expConceptCol = gIdx;
      expAmountCol = mIdx;
      const nIdx = normCells.findIndex((c) => c === 'notas' || c === 'nota');
      expNotesCol = nIdx >= 0 ? nIdx : mIdx + 1;
      break;
    }
  }

  const clientEndIdx = expensesHeaderIdx >= 0 ? expensesHeaderIdx : rows.length;
  const parsedRows: ParsedSheetRow[] = [];
  const usedKeys = new Set<string>();
  let currentDueDay = 10;

  if (headerRowIdx >= 0) {
    for (let i = headerRowIdx + 1; i < clientEndIdx; i += 1) {
      const r = rows[i] || [];
      const rawName = String(r[colClient] ?? '').trim();
      const rawStatus = r[colStatus];
      const cashAmount = parseArsAmount(r[colCash]);
      const transferAmount = parseArsAmount(r[colTransfer]);
      const observations = String(r[colObs] ?? '').trim();
      const rawReminder = String(r[colReminder] ?? '').trim();
      const rawDni = colDni >= 0 ? String(r[colDni] ?? '').replace(/\D/g, '') : '';

      if (!rawName) continue;

      const normName = normalizeNameForMatch(rawName);
      if (
        normName === 'clientes totales' ||
        normName === 'total clientes' ||
        normName === 'sin alumnos cargados en este mes'
      ) {
        continue;
      }

      const dateHeaderMatch = rawName.match(/(?:vence\s*)?(\d{1,2})\s*\/\s*\d{1,2}/i);
      if (dateHeaderMatch && !rawStatus && cashAmount === 0 && transferAmount === 0) {
        const d = parseInt(dateHeaderMatch[1], 10);
        if (d >= 1 && d <= 31) currentDueDay = d;
        continue;
      }

      const hasMoney = cashAmount > 0 || transferAmount > 0;
      const parsedStatus = parseCashflowStatus(rawStatus, hasMoney);

      if (!parsedStatus && !hasMoney && !observations && !rawDni) {
        continue;
      }

      const matchedClient =
        (rawDni ? clientByDni.get(rawDni) : undefined) ||
        clientByName.get(normName) ||
        null;

      const importKey = matchedClient
        ? matchedClient.dni
        : buildDeterministicSheetKey(rawName, usedKeys);
      usedKeys.add(importKey);

      const finalStatus: CashflowStatus =
        hasMoney ? 'PAGO' : parsedStatus || 'PENDIENTE';

      const reminderSent =
        rawReminder !== '' &&
        rawReminder !== '0' &&
        rawReminder.toLowerCase() !== 'false' &&
        rawReminder.toLowerCase() !== 'no';

      parsedRows.push({
        importKey,
        matchedClient,
        clientName: matchedClient?.fullName || rawName,
        dueDay: matchedClient?.dueDay || currentDueDay,
        status: finalStatus,
        cashAmount,
        transferAmount,
        observations,
        modality: '',
        reminderSent,
      });
    }
  }

  const expenses: ExpenseItem[] = [];
  if (expensesHeaderIdx >= 0) {
    for (let i = expensesHeaderIdx + 1; i < rows.length; i += 1) {
      const r = rows[i] || [];
      const concept = String(r[expConceptCol] ?? '').trim();
      const amount = parseArsAmount(r[expAmountCol]);
      const notes = String(r[expNotesCol] ?? '').trim();

      if (!concept && amount === 0) continue;

      const normConcept = normalizeNameForMatch(concept);
      if (
        normConcept === 'total' ||
        normConcept.startsWith('sobrante') ||
        normConcept === 'sin gastos registrados' ||
        normConcept === 'sin gastos cargados'
      ) {
        if (normConcept === 'total') break;
        continue;
      }

      if (amount <= 0 && !notes) {
        continue;
      }

      expenses.push({
        id: `exp_sheet_${i}_${normalizeNameForMatch(concept).replace(/\s+/g, '_').slice(0, 18)}`,
        concept,
        amount,
        ...(notes ? { notes } : {}),
      });
    }
  }

  const totalCash = parsedRows.reduce((sum, row) => sum + row.cashAmount, 0);
  const totalTransfer = parsedRows.reduce((sum, row) => sum + row.transferAmount, 0);
  const totalExpenses = expenses.reduce((sum, exp) => sum + exp.amount, 0);
  const paidCount = parsedRows.filter((row) => row.status === 'PAGO').length;
  const oweCount = parsedRows.filter((row) => row.status === 'DEBE').length;
  const matchedCount = parsedRows.filter((row) => row.matchedClient !== null).length;

  return {
    tabTitle,
    rows: parsedRows,
    matchedCount,
    unmatchedCount: parsedRows.length - matchedCount,
    expenses,
    totalCash,
    totalTransfer,
    totalExpenses,
    paidCount,
    oweCount,
  };
}

export function applyImportPreviewToLedger(
  preview: SheetImportPreview,
  targetLedger: MonthlyLedger,
  options: { includeUnmatched: boolean },
): MonthlyLedger {
  const nextEntries: Record<string, MonthlyLedgerEntry> = { ...targetLedger.entries };

  for (const row of preview.rows) {
    if (!row.matchedClient && !options.includeUnmatched) {
      continue;
    }
    const existing = nextEntries[row.importKey];
    nextEntries[row.importKey] = {
      dni: row.importKey,
      clientName: row.clientName,
      phone: existing?.phone || '',
      dueDay: existing?.dueDay || row.dueDay,
      status: row.status,
      cashAmount: row.cashAmount,
      transferAmount: row.transferAmount,
      observations: row.observations,
      reminderSent: row.reminderSent,
      manuallySet: true,
    };
  }

  return {
    monthKey: targetLedger.monthKey,
    monthLabel: targetLedger.monthLabel,
    entries: nextEntries,
    expenses: preview.expenses,
    excludedDnis: targetLedger.excludedDnis,
    updatedAt: new Date().toISOString(),
  };
}

function statusArgb(status: CashflowStatus): string {
  if (status === 'PAGO') return 'FF15803D';
  if (status === 'DEBE') return 'FFB91C1C';
  if (status === 'SUSPENDE') return 'FF6D28D9';
  return 'FF52525B';
}

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFD4D4D8' } },
  left: { style: 'thin', color: { argb: 'FFD4D4D8' } },
  bottom: { style: 'thin', color: { argb: 'FFD4D4D8' } },
  right: { style: 'thin', color: { argb: 'FFD4D4D8' } },
};

/**
 * Generates a formatted .xlsx workbook for the active month preserving the
 * exact REACTIVE aesthetic (dark KPI header, cobalt date banners, color-coded
 * status pills, lime cash, blue transfer, red observation alerts, and expenses)
 * ready to open directly in Google Sheets or Microsoft Excel.
 */
export async function buildMonthXlsxBuffer(
  ledger: MonthlyLedger,
  clients: ClientProfile[],
): Promise<ArrayBuffer> {
  const workbook = await createWorkbook();
  workbook.creator = 'REACTIVE Club de Entrenamiento';
  workbook.created = new Date();

  const tabTitle = getMonthTabTitle(ledger);
  const sheet = workbook.addWorksheet(tabTitle, {
    views: [{ state: 'frozen', ySplit: 4 }],
  });

  sheet.columns = [
    { key: 'reminder', width: 8 },
    { key: 'client', width: 32 },
    { key: 'status', width: 17 },
    { key: 'cash', width: 17 },
    { key: 'transfer', width: 19 },
    { key: 'obs', width: 36 },
  ];

  const clientMap = new Map(clients.map((c) => [c.dni, c]));
  const sortedEntries = Object.values(ledger.entries).sort((a, b) =>
    a.dueDay === b.dueDay
      ? a.clientName.localeCompare(b.clientName)
      : a.dueDay - b.dueDay,
  );
  const monthNum = (ledger.monthKey || '').split('-')[1] || '01';

  const totalCash = sortedEntries.reduce((s, e) => s + (Number(e.cashAmount) || 0), 0);
  const totalTransfer = sortedEntries.reduce((s, e) => s + (Number(e.transferAmount) || 0), 0);
  const paidCount = sortedEntries.filter((e) => e.status === 'PAGO').length;
  const oweCount = sortedEntries.filter((e) => e.status === 'DEBE').length;
  const totalExpenses = ledger.expenses.reduce((s, x) => s + (Number(x.amount) || 0), 0);
  const netCaja = totalCash + totalTransfer - totalExpenses;

  type BuiltBodyRow =
    | { kind: 'group'; label: string }
    | { kind: 'entry'; entry: MonthlyLedgerEntry };

  const bodyItems: BuiltBodyRow[] = [];
  let lastGroup = '';
  for (const entry of sortedEntries) {
    const client = clientMap.get(entry.dni);
    const dueDay = entry.dueDay || client?.dueDay || 10;
    const dd = String(dueDay).padStart(2, '0');
    const groupLabel = `Vence ${dd}/${monthNum}`;
    if (groupLabel !== lastGroup) {
      lastGroup = groupLabel;
      bodyItems.push({ kind: 'group', label: groupLabel });
    }
    bodyItems.push({ kind: 'entry', entry });
  }

  if (sortedEntries.length === 0) {
    bodyItems.push({ kind: 'group', label: 'Sin alumnos cargados en este mes' });
  }

  const entriesStartRow = 5;
  const entriesEndRow = entriesStartRow + bodyItems.length - 1;
  const summaryRowNum = entriesEndRow + 1;
  const expensesHeaderRowNum = summaryRowNum + 2;
  const expensesStartRowNum = expensesHeaderRowNum + 1;
  const expenseItems =
    ledger.expenses.length > 0
      ? ledger.expenses
      : [{ id: 'empty', concept: 'Sin gastos cargados', amount: 0, notes: '' }];
  const expensesEndRowNum = expensesStartRowNum + expenseItems.length - 1;
  const expensesTotalRowNum = expensesEndRowNum + 1;

  // Row 1: Dark KPI Bar
  const row1 = sheet.getRow(1);
  row1.height = 30;
  for (let col = 1; col <= 6; col += 1) {
    const cell = row1.getCell(col);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0A0A0C' } };
    cell.font = { name: 'Poppins', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  }
  row1.getCell(2).value = tabTitle;
  row1.getCell(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF005CF8' } };
  row1.getCell(2).font = { name: 'Poppins', size: 14, bold: true, italic: true, color: { argb: 'FFFFFFFF' } };

  row1.getCell(3).value = 'CAJA';
  row1.getCell(3).font = { name: 'Poppins', size: 10, bold: true, color: { argb: 'FF9CA3AF' } };
  row1.getCell(3).alignment = { vertical: 'middle', horizontal: 'right' };

  row1.getCell(4).value = {
    formula: `D3+E3-B${expensesTotalRowNum}`,
    result: netCaja,
  };
  row1.getCell(4).numFmt = '"$"#,##0';
  row1.getCell(4).font = { name: 'Poppins', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };

  row1.getCell(5).value = 'GASTOS';
  row1.getCell(5).font = { name: 'Poppins', size: 10, bold: true, color: { argb: 'FFF87171' } };
  row1.getCell(5).alignment = { vertical: 'middle', horizontal: 'right' };

  row1.getCell(6).value = {
    formula: `B${expensesTotalRowNum}`,
    result: totalExpenses,
  };
  row1.getCell(6).numFmt = '"$"#,##0';
  row1.getCell(6).font = { name: 'Poppins', size: 13, bold: true, color: { argb: 'FFF87171' } };

  // Row 2: Spacer
  sheet.getRow(2).height = 8;

  // Row 3: Totals Bar
  const row3 = sheet.getRow(3);
  row3.height = 24;
  row3.getCell(3).value = {
    formula: `COUNTIF(C${entriesStartRow}:C${entriesEndRow},"PAGO")&" ✅ | "&COUNTIF(C${entriesStartRow}:C${entriesEndRow},"DEBE")&" ❌"`,
    result: `${paidCount} ✅ | ${oweCount} ❌`,
  };
  row3.getCell(3).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F2937' } };
  row3.getCell(3).font = { name: 'Poppins', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
  row3.getCell(3).alignment = { vertical: 'middle', horizontal: 'center' };

  row3.getCell(4).value = {
    formula: `SUM(D${entriesStartRow}:D${entriesEndRow})`,
    result: totalCash,
  };
  row3.getCell(4).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF65A30D' } };
  row3.getCell(4).font = { name: 'Poppins', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
  row3.getCell(4).numFmt = '"$"#,##0';
  row3.getCell(4).alignment = { vertical: 'middle', horizontal: 'right' };

  row3.getCell(5).value = {
    formula: `SUM(E${entriesStartRow}:E${entriesEndRow})`,
    result: totalTransfer,
  };
  row3.getCell(5).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF005CF8' } };
  row3.getCell(5).font = { name: 'Poppins', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
  row3.getCell(5).numFmt = '"$"#,##0';
  row3.getCell(5).alignment = { vertical: 'middle', horizontal: 'right' };

  // Row 4: Table Headers
  const row4 = sheet.getRow(4);
  row4.height = 24;
  const headers = ['📲', 'CLIENTE', 'ESTADO', 'EFECTIVO', 'TRANSFERENCIA', 'OBSERVACIONES'];
  headers.forEach((title, idx) => {
    const col = idx + 1;
    const cell = row4.getCell(col);
    cell.value = title;
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: col === 4 ? 'FF4D7C0F' : col === 5 ? 'FF005CF8' : 'FF0A0A0C' },
    };
    cell.font = { name: 'Poppins', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = {
      vertical: 'middle',
      horizontal: col === 1 || col === 3 ? 'center' : col === 4 || col === 5 ? 'right' : 'left',
    };
    cell.border = THIN_BORDER;
  });

  // Body Rows (5 .. entriesEndRow)
  bodyItems.forEach((item, idx) => {
    const r = sheet.getRow(entriesStartRow + idx);
    if (item.kind === 'group') {
      r.height = 20;
      for (let col = 1; col <= 6; col += 1) {
        const c = r.getCell(col);
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF005CF8' } };
        c.font = { name: 'Poppins', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
        c.alignment = { vertical: 'middle', horizontal: 'left' };
        c.border = THIN_BORDER;
      }
      r.getCell(2).value = item.label;
      return;
    }

    const e = item.entry;
    r.height = 21;
    const cashVal = Number(e.cashAmount) || 0;
    const transferVal = Number(e.transferAmount) || 0;
    const obs = e.observations || '';
    const obsAlert = /falta|debe|atras/i.test(obs);

    const cRem = r.getCell(1);
    cRem.value = e.reminderSent ? '✓' : '';
    cRem.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF121417' } };
    cRem.font = { name: 'Poppins', size: 10, bold: true, color: { argb: 'FF4ADE80' } };
    cRem.alignment = { vertical: 'middle', horizontal: 'center' };
    cRem.border = THIN_BORDER;

    const cName = r.getCell(2);
    cName.value = e.clientName;
    cName.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF121417' } };
    cName.font = { name: 'Poppins', size: 10, color: { argb: 'FFFFFFFF' } };
    cName.alignment = { vertical: 'middle', horizontal: 'left' };
    cName.border = THIN_BORDER;

    const cStatus = r.getCell(3);
    cStatus.value = e.status;
    cStatus.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: statusArgb(e.status) } };
    cStatus.font = { name: 'Poppins', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cStatus.alignment = { vertical: 'middle', horizontal: 'center' };
    cStatus.border = THIN_BORDER;
    cStatus.dataValidation = {
      type: 'list',
      allowBlank: false,
      formulae: ['"PAGO,DEBE,SUSPENDE,PENDIENTE"'],
    };

    const cCash = r.getCell(4);
    cCash.value = cashVal > 0 ? cashVal : null;
    cCash.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFCCB' } };
    cCash.font = { name: 'Poppins', size: 10, bold: true, color: { argb: 'FF111315' } };
    cCash.numFmt = '"$"#,##0';
    cCash.alignment = { vertical: 'middle', horizontal: 'right' };
    cCash.border = THIN_BORDER;

    const cTransfer = r.getCell(5);
    cTransfer.value = transferVal > 0 ? transferVal : null;
    cTransfer.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } };
    cTransfer.font = { name: 'Poppins', size: 10, bold: true, color: { argb: 'FF111315' } };
    cTransfer.numFmt = '"$"#,##0';
    cTransfer.alignment = { vertical: 'middle', horizontal: 'right' };
    cTransfer.border = THIN_BORDER;

    const cObs = r.getCell(6);
    cObs.value = obs;
    cObs.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: obsAlert ? 'FFEF4444' : 'FFF3F4F6' },
    };
    cObs.font = {
      name: 'Poppins',
      size: 10,
      bold: obsAlert,
      color: { argb: obsAlert ? 'FFFFFFFF' : 'FF111315' },
    };
    cObs.alignment = { vertical: 'middle', horizontal: 'left' };
    cObs.border = THIN_BORDER;
  });

  // Summary Row
  const sumRow = sheet.getRow(summaryRowNum);
  sumRow.height = 23;
  for (let col = 1; col <= 6; col += 1) {
    const c = sumRow.getCell(col);
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4F5F7' } };
    c.font = { name: 'Poppins', size: 10, bold: true, color: { argb: 'FF0A0A0C' } };
    c.alignment = { vertical: 'middle', horizontal: col === 3 ? 'center' : col === 4 || col === 5 ? 'right' : 'left' };
    c.border = THIN_BORDER;
  }
  sumRow.getCell(2).value = 'Clientes totales';
  sumRow.getCell(3).value = {
    formula: `COUNTIF(C${entriesStartRow}:C${entriesEndRow},"PAGO")`,
    result: paidCount,
  };
  sumRow.getCell(4).value = {
    formula: `SUM(D${entriesStartRow}:D${entriesEndRow})`,
    result: totalCash,
  };
  sumRow.getCell(4).numFmt = '"$"#,##0';
  sumRow.getCell(5).value = {
    formula: `SUM(E${entriesStartRow}:E${entriesEndRow})`,
    result: totalTransfer,
  };
  sumRow.getCell(5).numFmt = '"$"#,##0';

  // Expenses Header
  const expHeaderRow = sheet.getRow(expensesHeaderRowNum);
  expHeaderRow.height = 22;
  ['GASTOS', 'MONTO', 'NOTAS'].forEach((label, idx) => {
    const col = idx + 1;
    const c = expHeaderRow.getCell(col);
    c.value = label;
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFB91C1C' } };
    c.font = { name: 'Poppins', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    c.alignment = { vertical: 'middle', horizontal: col === 2 ? 'right' : 'left' };
    c.border = THIN_BORDER;
  });

  // Expense Rows
  expenseItems.forEach((exp, idx) => {
    const r = sheet.getRow(expensesStartRowNum + idx);
    r.height = 20;
    const cConcept = r.getCell(1);
    cConcept.value = exp.concept;
    cConcept.font = { name: 'Poppins', size: 10, color: { argb: 'FF111315' } };
    cConcept.border = THIN_BORDER;

    const cAmt = r.getCell(2);
    cAmt.value = Number(exp.amount) || 0;
    cAmt.numFmt = '"$"#,##0';
    cAmt.font = { name: 'Poppins', size: 10, bold: true, color: { argb: 'FF111315' } };
    cAmt.alignment = { vertical: 'middle', horizontal: 'right' };
    cAmt.border = THIN_BORDER;

    const cNotes = r.getCell(3);
    cNotes.value = exp.notes || '';
    cNotes.font = { name: 'Poppins', size: 10, color: { argb: 'FF52525B' } };
    cNotes.border = THIN_BORDER;
  });

  // Expenses Total Row
  const expTotalRow = sheet.getRow(expensesTotalRowNum);
  expTotalRow.height = 22;
  for (let col = 1; col <= 3; col += 1) {
    const c = expTotalRow.getCell(col);
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0A0A0C' } };
    c.font = { name: 'Poppins', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    c.alignment = { vertical: 'middle', horizontal: col === 2 ? 'right' : 'left' };
    c.border = THIN_BORDER;
  }
  expTotalRow.getCell(1).value = 'TOTAL';
  expTotalRow.getCell(2).value = {
    formula: `SUM(B${expensesStartRowNum}:B${expensesEndRowNum})`,
    result: totalExpenses,
  };
  expTotalRow.getCell(2).numFmt = '"$"#,##0';

  const buffer = await workbook.xlsx.writeBuffer();
  return buffer as ArrayBuffer;
}

export async function downloadMonthXlsx(
  ledger: MonthlyLedger,
  clients: ClientProfile[],
): Promise<{ filename: string; tabTitle: string; rowCount: number }> {
  const buffer = await buildMonthXlsxBuffer(ledger, clients);
  const tabTitle = getMonthTabTitle(ledger);
  const filename = `CUOTAS - REACTIVE - ${tabTitle}.xlsx`;

  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);

  return {
    filename,
    tabTitle,
    rowCount: Object.keys(ledger.entries).length,
  };
}

function parseCsvTextToRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  const text = csvText.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function extractExcelCellValue(val: ExcelJS.CellValue): string | number {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number' || typeof val === 'string') return val;
  if (typeof val === 'boolean') return val ? '✓' : '';
  if (val instanceof Date) return val.toLocaleDateString('es-AR');

  if (typeof val === 'object') {
    if ('result' in val && val.result !== undefined && val.result !== null) {
      return extractExcelCellValue(val.result as ExcelJS.CellValue);
    }
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map((part) => part.text || '').join('');
    }
    if ('text' in val && typeof val.text === 'string') {
      return val.text;
    }
  }
  return '';
}

export async function parseSpreadsheetFileToImportPreview(
  file: File,
  clients: ClientProfile[],
  preferredTabTitle: string,
): Promise<SpreadsheetFileImportResult> {
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.csv')) {
    const csvText = await file.text();
    const rawRows = parseCsvTextToRows(csvText);
    const title = preferredTabTitle || file.name.replace(/\.csv$/i, '').toUpperCase();
    const preview = parseSheetRowsToImportPreview(title, rawRows, clients);
    return {
      fileName: file.name,
      tabs: [{ title, preview }],
      defaultTabTitle: title,
    };
  }

  const buffer = await file.arrayBuffer();
  const workbook = await createWorkbook();
  await workbook.xlsx.load(buffer);

  const tabs: Array<{ title: string; preview: SheetImportPreview }> = [];
  for (const worksheet of workbook.worksheets) {
    const rawRows: unknown[][] = [];
    const maxRow = Math.min(worksheet.rowCount || 0, 1000);
    for (let r = 1; r <= maxRow; r += 1) {
      const rowObj = worksheet.getRow(r);
      const rowArr: unknown[] = [];
      for (let c = 1; c <= 10; c += 1) {
        rowArr.push(extractExcelCellValue(rowObj.getCell(c).value));
      }
      rawRows.push(rowArr);
    }
    const preview = parseSheetRowsToImportPreview(worksheet.name, rawRows, clients);
    tabs.push({ title: worksheet.name, preview });
  }

  if (tabs.length === 0) {
    throw new Error('El archivo no contiene hojas legibles.');
  }

  const desired = preferredTabTitle.trim().toLowerCase();
  const matchedTab =
    tabs.find((t) => t.title.trim().toLowerCase() === desired) ||
    tabs.find((t) => t.preview.rows.length > 0) ||
    tabs[0];

  return {
    fileName: file.name,
    tabs,
    defaultTabTitle: matchedTab.title,
  };
}
