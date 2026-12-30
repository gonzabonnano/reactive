import {
  CashflowStatus,
  ClientProfile,
  ExpenseItem,
  MonthlyLedger,
  MonthlyLedgerEntry,
} from '../types';

const SHEET_CONFIG_STORAGE_KEY = 'rtc_google_sheet_config_v1';
const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

export interface GoogleSheetConfig {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  autoSync: boolean;
  lastSyncedAt?: string;
}

export interface SpreadsheetTabMeta {
  sheetId: number;
  title: string;
  index: number;
}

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

export class SheetsAuthError extends Error {
  constructor(message = 'Tu sesión de Google expiró. Volvé a conectar tu cuenta.') {
    super(message);
    this.name = 'SheetsAuthError';
  }
}

export class SheetRangeNotFoundError extends Error {
  constructor(message = 'La solapa todavía no existe en Google Sheets.') {
    super(message);
    this.name = 'SheetRangeNotFoundError';
  }
}

export function loadSheetConfig(): GoogleSheetConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SHEET_CONFIG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GoogleSheetConfig>;
    if (!parsed.spreadsheetId) return null;
    return {
      spreadsheetId: parsed.spreadsheetId,
      spreadsheetUrl:
        parsed.spreadsheetUrl ||
        `https://docs.google.com/spreadsheets/d/${parsed.spreadsheetId}/edit`,
      title: parsed.title || 'REACTIVE · Pagos y Caja',
      autoSync: Boolean(parsed.autoSync),
      lastSyncedAt: parsed.lastSyncedAt,
    };
  } catch {
    return null;
  }
}

export function saveSheetConfig(config: GoogleSheetConfig | null) {
  if (typeof window === 'undefined') return;
  try {
    if (!config) {
      localStorage.removeItem(SHEET_CONFIG_STORAGE_KEY);
    } else {
      localStorage.setItem(SHEET_CONFIG_STORAGE_KEY, JSON.stringify(config));
    }
  } catch {
    // Ignore storage errors
  }
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch?.[1]) return urlMatch[1];
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) return trimmed;
  return null;
}

/**
 * Uses the clean month tab name (e.g. "ENERO", "DICIEMBRE") so a single
 * production spreadsheet can hold one solapa per month cleanly.
 */
export function getMonthTabTitle(ledger: Pick<MonthlyLedger, 'monthLabel' | 'monthKey'>): string {
  return (ledger.monthLabel || ledger.monthKey || 'ENERO').trim().toUpperCase();
}

function escapeSheetTitle(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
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

  // Reject formula errors or non-numeric labels
  if (!/^-?[\d.,]+$/.test(cleaned)) {
    return 0;
  }

  let normalized = cleaned;
  const hasDot = cleaned.includes('.');
  const hasComma = cleaned.includes(',');

  if (hasDot && hasComma) {
    // e.g. 1.250,50 -> 1250.50 (dot = thousands, comma = decimal)
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (hasDot) {
    // e.g. 1.020.000 or 198.700 or 20.000 -> thousands separator in es-AR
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
 * Parses rows from a "CUOTAS - REACTIVE 2026" style tab (7-col template or
 * variants with a DNI column) into a structured preview ready to merge into Web Pagos.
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

  // Locate main table header row: requires CLIENTE + at least one payment/status header
  let headerRowIdx = -1;
  let colReminder = 0;
  let colClient = 1;
  let colStatus = 2;
  let colCash = 3;
  let colTransfer = 4;
  let colObs = 5;
  let colModality = 6;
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
      const idxMod = normCells.findIndex((c) => c.startsWith('modalidad') || c === 'plan');

      colDni = idxDni;
      colReminder = idxRem >= 0 ? idxRem : Math.max(0, clientIdx - 1);
      if (idxStatus >= 0) colStatus = idxStatus;
      if (idxCash >= 0) colCash = idxCash;
      if (idxTransfer >= 0) colTransfer = idxTransfer;
      if (idxObs >= 0) colObs = idxObs;
      if (idxMod >= 0) colModality = idxMod;
      break;
    }
  }

  // Locate GASTOS section header row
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
      const modality = String(r[colModality] ?? '').trim();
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

      // Detect due-day group header like "10/01" or "Vence 10/12"
      const dateHeaderMatch = rawName.match(/(?:vence\s*)?(\d{1,2})\s*\/\s*\d{1,2}/i);
      if (dateHeaderMatch && !rawStatus && cashAmount === 0 && transferAmount === 0) {
        const d = parseInt(dateHeaderMatch[1], 10);
        if (d >= 1 && d <= 31) currentDueDay = d;
        continue;
      }

      const hasMoney = cashAmount > 0 || transferAmount > 0;
      const parsedStatus = parseCashflowStatus(rawStatus, hasMoney);

      // Skip group banner rows (e.g. "VAN A LA FIESTA") with no status, no money, no notes
      if (!parsedStatus && !hasMoney && !observations && !modality && !rawDni) {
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
        modality:
          modality ||
          (matchedClient
            ? matchedClient.planName.toLowerCase().includes('funcional')
              ? 'Funcional grupal'
              : 'Semipersonalizado 3x'
            : ''),
        reminderSent,
      });
    }
  }

  // Parse Expenses block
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

      // Skip pure category headers like FIJOS / OTROS / ALQUILER / QUINCHO or blank $0 lines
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
      modality: row.modality || existing?.modality || '',
      reminderSent: row.reminderSent,
      manuallySet: true,
    };
  }

  return {
    monthKey: targetLedger.monthKey,
    monthLabel: targetLedger.monthLabel,
    entries: nextEntries,
    expenses: preview.expenses,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Deterministic fingerprint of ledger entries & expenses (ignoring volatile IDs/timestamps)
 * so two-way auto-sync only applies genuine user edits without ping-pong loops.
 */
export function computeLedgerSyncFingerprint(
  ledger: Pick<MonthlyLedger, 'entries' | 'expenses'>,
): string {
  const entryKeys = Object.keys(ledger.entries || {}).sort();
  const normalizedEntries = entryKeys.map((key) => {
    const e = ledger.entries[key];
    return [
      key,
      (e.clientName || '').trim(),
      Number(e.dueDay) || 10,
      e.status,
      Math.round((Number(e.cashAmount) || 0) * 100) / 100,
      Math.round((Number(e.transferAmount) || 0) * 100) / 100,
      (e.observations || '').trim(),
      (e.modality || '').trim(),
      Boolean(e.reminderSent),
    ];
  });

  const normalizedExpenses = [...(ledger.expenses || [])]
    .map((exp) => [
      (exp.concept || '').trim(),
      Math.round((Number(exp.amount) || 0) * 100) / 100,
      (exp.notes || '').trim(),
    ])
    .sort((a, b) => String(a[0]).localeCompare(String(b[0])) || Number(a[1]) - Number(b[1]));

  return JSON.stringify({ e: normalizedEntries, x: normalizedExpenses });
}

async function sheetsFetch<T>(
  accessToken: string,
  url: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  if (res.status === 401) {
    throw new SheetsAuthError();
  }

  if (!res.ok) {
    let message = `Error de Google Sheets (${res.status}).`;
    try {
      const errJson = (await res.json()) as { error?: { message?: string } };
      if (errJson?.error?.message) {
        message = errJson.error.message;
      }
    } catch {
      // Ignore parse error
    }
    if (res.status === 400 && /unable to parse range/i.test(message)) {
      throw new SheetRangeNotFoundError(message);
    }
    throw new Error(message);
  }

  return (await res.json()) as T;
}

interface SpreadsheetMetaResponse {
  spreadsheetId: string;
  spreadsheetUrl: string;
  properties: { title: string };
  sheets: Array<{
    properties: SpreadsheetTabMeta;
  }>;
}

interface EntryRowStyleMeta {
  rowNumber: number; // 1-based
  kind: 'group' | 'entry';
  status?: CashflowStatus;
  obsAlert?: boolean;
}

function buildMonthSheetValues(
  ledger: MonthlyLedger,
  clients: ClientProfile[],
): {
  values: (string | number)[][];
  entriesStartRow: number;
  entriesEndRow: number;
  rowMeta: EntryRowStyleMeta[];
  summaryRow: number;
  expensesHeaderRow: number;
  expensesStartRow: number;
  expensesEndRow: number;
  expensesTotalRow: number;
} {
  const clientMap = new Map(clients.map((c) => [c.dni, c]));
  const sortedEntries = Object.values(ledger.entries).sort((a, b) =>
    a.dueDay === b.dueDay
      ? a.clientName.localeCompare(b.clientName)
      : a.dueDay - b.dueDay,
  );

  const monthTitle = getMonthTabTitle(ledger);
  const monthNum = (ledger.monthKey || '').split('-')[1] || '01';
  const entriesStartRow = 5;

  const bodyRows: (string | number)[][] = [];
  const rowMeta: EntryRowStyleMeta[] = [];

  let lastDueGroup = '';
  for (const entry of sortedEntries) {
    const client = clientMap.get(entry.dni);
    const dueDay = entry.dueDay || client?.dueDay || 10;
    const dd = String(dueDay).padStart(2, '0');
    const groupLabel = `Vence ${dd}/${monthNum}`;

    if (groupLabel !== lastDueGroup) {
      lastDueGroup = groupLabel;
      const rowNumber = entriesStartRow + bodyRows.length;
      bodyRows.push(['', groupLabel, '', '', '', '', '']);
      rowMeta.push({ rowNumber, kind: 'group' });
    }

    const rowNumber = entriesStartRow + bodyRows.length;
    const cashVal = Number(entry.cashAmount) || 0;
    const transferVal = Number(entry.transferAmount) || 0;
    const obs = entry.observations || '';
    const modality =
      entry.modality ||
      (client
        ? client.planName.toLowerCase().includes('funcional')
          ? 'Funcional grupal'
          : 'Semipersonalizado 3x'
        : '');

    bodyRows.push([
      entry.reminderSent ? '✓' : '',
      entry.clientName,
      entry.status,
      cashVal > 0 ? cashVal : '',
      transferVal > 0 ? transferVal : '',
      obs,
      modality,
    ]);
    rowMeta.push({
      rowNumber,
      kind: 'entry',
      status: entry.status,
      obsAlert: /falta|debe|atras/i.test(obs),
    });
  }

  if (sortedEntries.length === 0) {
    bodyRows.push(['', 'Sin alumnos cargados en este mes', '', '', '', '', '']);
    rowMeta.push({ rowNumber: entriesStartRow, kind: 'group' });
  }

  const entriesEndRow = entriesStartRow + bodyRows.length - 1;
  const summaryRow = entriesEndRow + 1;
  const expensesHeaderRow = summaryRow + 2;
  const expensesStartRow = expensesHeaderRow + 1;

  const expenseRows: (string | number)[][] =
    ledger.expenses.length > 0
      ? ledger.expenses.map((exp) => [
          exp.concept,
          Number(exp.amount) || 0,
          exp.notes || '',
          '',
          '',
          '',
          '',
        ])
      : [['Sin gastos cargados', 0, '', '', '', '', '']];

  const expensesEndRow = expensesStartRow + expenseRows.length - 1;
  const expensesTotalRow = expensesEndRow + 1;

  const cashSumFormula = `=SUM(D${entriesStartRow}:D${entriesEndRow})`;
  const transferSumFormula = `=SUM(E${entriesStartRow}:E${entriesEndRow})`;
  const expensesSumFormula = `=SUM(B${expensesStartRow}:B${expensesEndRow})`;
  const netCajaFormula = `=D3+E3-B${expensesTotalRow}`;
  const paidOweFormula = `=COUNTIF(C${entriesStartRow}:C${entriesEndRow},"PAGO")&" ✅ | "&COUNTIF(C${entriesStartRow}:C${entriesEndRow},"DEBE")&" ❌"`;

  const syncStamp = new Date().toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  // Exact 7-column CUOTAS - REACTIVE 2026 structure (A..G)
  const values: (string | number)[][] = [
    ['', monthTitle, 'CAJA', netCajaFormula, 'GASTOS', `=B${expensesTotalRow}`, `Sync ${syncStamp}`],
    ['', '', '', '', '', '', ''],
    ['', '', paidOweFormula, cashSumFormula, transferSumFormula, '', ''],
    ['📲', 'CLIENTE', 'ESTADO', 'EFECTIVO', 'TRANSFERENCIA', 'OBSERVACIONES', 'MODALIDAD'],
    ...bodyRows,
    [
      '',
      'Clientes totales',
      `=COUNTIF(C${entriesStartRow}:C${entriesEndRow},"PAGO")`,
      cashSumFormula,
      transferSumFormula,
      '',
      '',
    ],
    ['', '', '', '', '', '', ''],
    ['GASTOS', 'MONTO', 'NOTAS', '', '', '', ''],
    ...expenseRows,
    ['TOTAL', expensesSumFormula, '', '', '', '', ''],
  ];

  return {
    values,
    entriesStartRow,
    entriesEndRow,
    rowMeta,
    summaryRow,
    expensesHeaderRow,
    expensesStartRow,
    expensesEndRow,
    expensesTotalRow,
  };
}

function rgb(hex: string) {
  const clean = hex.replace('#', '');
  return {
    red: parseInt(clean.slice(0, 2), 16) / 255,
    green: parseInt(clean.slice(2, 4), 16) / 255,
    blue: parseInt(clean.slice(4, 6), 16) / 255,
  };
}

function statusFillHex(status?: CashflowStatus): string {
  if (status === 'PAGO') return '#15803D';
  if (status === 'DEBE') return '#B91C1C';
  if (status === 'SUSPENDE') return '#6D28D9';
  return '#52525B';
}

async function formatMonthSheet(
  accessToken: string,
  spreadsheetId: string,
  sheetId: number,
  meta: {
    entriesStartRow: number;
    entriesEndRow: number;
    rowMeta: EntryRowStyleMeta[];
    summaryRow: number;
    expensesHeaderRow: number;
    expensesStartRow: number;
    expensesEndRow: number;
    expensesTotalRow: number;
  },
) {
  const dark = rgb('#0A0A0C');
  const darkRow = rgb('#121417');
  const slate = rgb('#1F2937');
  const white = rgb('#FFFFFF');
  const cobalt = rgb('#005cf8');
  const limeHeader = rgb('#4D7C0F');
  const limeTotal = rgb('#65A30D');
  const limeSoft = rgb('#ECFCCB');
  const blueSoft = rgb('#DBEAFE');
  const obsSoft = rgb('#F3F4F6');
  const obsAlertBg = rgb('#EF4444');
  const red = rgb('#B91C1C');
  const redText = rgb('#F87171');
  const mutedGray = rgb('#9CA3AF');
  const softGray = rgb('#F4F5F7');
  const borderColor = rgb('#D4D4D8');

  const borderEdge = { style: 'SOLID', width: 1, color: borderColor };

  const requests: Record<string, unknown>[] = [
    // Reset background & font defaults on working grid
    {
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: 0,
          endRowIndex: meta.expensesTotalRow + 5,
          startColumnIndex: 0,
          endColumnIndex: 7,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: white,
            textFormat: { fontFamily: 'Poppins', fontSize: 10, foregroundColor: dark },
            verticalAlignment: 'MIDDLE',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,verticalAlignment)',
      },
    },
    // Row 1: Dark KPI Summary Bar (Month / CAJA / GASTOS)
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 7 },
        cell: {
          userEnteredFormat: {
            backgroundColor: dark,
            textFormat: { fontFamily: 'Poppins', bold: true, fontSize: 11, foregroundColor: white },
            verticalAlignment: 'MIDDLE',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,verticalAlignment)',
      },
    },
    // B1: Month badge in REACTIVE Cobalt Blue
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 1, endColumnIndex: 2 },
        cell: {
          userEnteredFormat: {
            backgroundColor: cobalt,
            textFormat: {
              fontFamily: 'Poppins',
              bold: true,
              italic: true,
              fontSize: 14,
              foregroundColor: white,
            },
            horizontalAlignment: 'CENTER',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment)',
      },
    },
    // C1 ("CAJA") & E1 ("GASTOS") labels
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 2, endColumnIndex: 3 },
        cell: {
          userEnteredFormat: {
            horizontalAlignment: 'RIGHT',
            textFormat: { fontFamily: 'Poppins', bold: true, fontSize: 10, foregroundColor: mutedGray },
          },
        },
        fields: 'userEnteredFormat(horizontalAlignment,textFormat)',
      },
    },
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 4, endColumnIndex: 5 },
        cell: {
          userEnteredFormat: {
            horizontalAlignment: 'RIGHT',
            textFormat: { fontFamily: 'Poppins', bold: true, fontSize: 10, foregroundColor: redText },
          },
        },
        fields: 'userEnteredFormat(horizontalAlignment,textFormat)',
      },
    },
    // D1 (CAJA Neta value)
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 3, endColumnIndex: 4 },
        cell: {
          userEnteredFormat: {
            numberFormat: { type: 'CURRENCY', pattern: '"$"#,##0' },
            textFormat: { fontFamily: 'Poppins', bold: true, fontSize: 13, foregroundColor: white },
            horizontalAlignment: 'CENTER',
          },
        },
        fields: 'userEnteredFormat(numberFormat,textFormat,horizontalAlignment)',
      },
    },
    // F1 (GASTOS value)
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 5, endColumnIndex: 6 },
        cell: {
          userEnteredFormat: {
            numberFormat: { type: 'CURRENCY', pattern: '"$"#,##0' },
            textFormat: { fontFamily: 'Poppins', bold: true, fontSize: 13, foregroundColor: redText },
            horizontalAlignment: 'CENTER',
          },
        },
        fields: 'userEnteredFormat(numberFormat,textFormat,horizontalAlignment)',
      },
    },
    // G1 (Sync timestamp)
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 6, endColumnIndex: 7 },
        cell: {
          userEnteredFormat: {
            textFormat: { fontFamily: 'Poppins', bold: false, fontSize: 9, foregroundColor: mutedGray },
            horizontalAlignment: 'RIGHT',
          },
        },
        fields: 'userEnteredFormat(textFormat,horizontalAlignment)',
      },
    },
    // Row 3: C3 (✅ | ❌)
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 2, endRowIndex: 3, startColumnIndex: 2, endColumnIndex: 3 },
        cell: {
          userEnteredFormat: {
            backgroundColor: slate,
            textFormat: { fontFamily: 'Poppins', bold: true, fontSize: 10, foregroundColor: white },
            horizontalAlignment: 'CENTER',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment)',
      },
    },
    // Row 3: D3 (Total Efectivo - lime green)
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 2, endRowIndex: 3, startColumnIndex: 3, endColumnIndex: 4 },
        cell: {
          userEnteredFormat: {
            backgroundColor: limeTotal,
            numberFormat: { type: 'CURRENCY', pattern: '"$"#,##0' },
            textFormat: { fontFamily: 'Poppins', bold: true, fontSize: 11, foregroundColor: white },
            horizontalAlignment: 'RIGHT',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,numberFormat,textFormat,horizontalAlignment)',
      },
    },
    // Row 3: E3 (Total Transferencia - cobalt blue)
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 2, endRowIndex: 3, startColumnIndex: 4, endColumnIndex: 5 },
        cell: {
          userEnteredFormat: {
            backgroundColor: cobalt,
            numberFormat: { type: 'CURRENCY', pattern: '"$"#,##0' },
            textFormat: { fontFamily: 'Poppins', bold: true, fontSize: 11, foregroundColor: white },
            horizontalAlignment: 'RIGHT',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,numberFormat,textFormat,horizontalAlignment)',
      },
    },
    // Row 4: Main 7-column Header (📲 | CLIENTE | ESTADO | EFECTIVO | TRANSFERENCIA | OBSERVACIONES | MODALIDAD)
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 3, endRowIndex: 4, startColumnIndex: 0, endColumnIndex: 7 },
        cell: {
          userEnteredFormat: {
            backgroundColor: dark,
            textFormat: { fontFamily: 'Poppins', bold: true, fontSize: 10, foregroundColor: white },
            horizontalAlignment: 'LEFT',
            verticalAlignment: 'MIDDLE',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)',
      },
    },
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 3, endRowIndex: 4, startColumnIndex: 0, endColumnIndex: 1 },
        cell: { userEnteredFormat: { horizontalAlignment: 'CENTER' } },
        fields: 'userEnteredFormat(horizontalAlignment)',
      },
    },
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 3, endRowIndex: 4, startColumnIndex: 2, endColumnIndex: 3 },
        cell: { userEnteredFormat: { horizontalAlignment: 'CENTER' } },
        fields: 'userEnteredFormat(horizontalAlignment)',
      },
    },
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 3, endRowIndex: 4, startColumnIndex: 3, endColumnIndex: 4 },
        cell: { userEnteredFormat: { backgroundColor: limeHeader, horizontalAlignment: 'RIGHT' } },
        fields: 'userEnteredFormat(backgroundColor,horizontalAlignment)',
      },
    },
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 3, endRowIndex: 4, startColumnIndex: 4, endColumnIndex: 5 },
        cell: { userEnteredFormat: { backgroundColor: cobalt, horizontalAlignment: 'RIGHT' } },
        fields: 'userEnteredFormat(backgroundColor,horizontalAlignment)',
      },
    },
    // Base entry columns A..G styling before per-row overrides
    {
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: meta.entriesStartRow - 1,
          endRowIndex: meta.entriesEndRow,
          startColumnIndex: 0,
          endColumnIndex: 2,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: darkRow,
            textFormat: { fontFamily: 'Poppins', bold: false, fontSize: 10, foregroundColor: white },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    },
    {
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: meta.entriesStartRow - 1,
          endRowIndex: meta.entriesEndRow,
          startColumnIndex: 0,
          endColumnIndex: 1,
        },
        cell: { userEnteredFormat: { horizontalAlignment: 'CENTER' } },
        fields: 'userEnteredFormat(horizontalAlignment)',
      },
    },
    {
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: meta.entriesStartRow - 1,
          endRowIndex: meta.entriesEndRow,
          startColumnIndex: 3,
          endColumnIndex: 4,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: limeSoft,
            numberFormat: { type: 'CURRENCY', pattern: '"$"#,##0' },
            textFormat: { fontFamily: 'Poppins', bold: true, fontSize: 10, foregroundColor: dark },
            horizontalAlignment: 'RIGHT',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,numberFormat,textFormat,horizontalAlignment)',
      },
    },
    {
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: meta.entriesStartRow - 1,
          endRowIndex: meta.entriesEndRow,
          startColumnIndex: 4,
          endColumnIndex: 5,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: blueSoft,
            numberFormat: { type: 'CURRENCY', pattern: '"$"#,##0' },
            textFormat: { fontFamily: 'Poppins', bold: true, fontSize: 10, foregroundColor: dark },
            horizontalAlignment: 'RIGHT',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,numberFormat,textFormat,horizontalAlignment)',
      },
    },
    {
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: meta.entriesStartRow - 1,
          endRowIndex: meta.entriesEndRow,
          startColumnIndex: 5,
          endColumnIndex: 6,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: obsSoft,
            textFormat: { fontFamily: 'Poppins', fontSize: 10, foregroundColor: dark },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    },
    {
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: meta.entriesStartRow - 1,
          endRowIndex: meta.entriesEndRow,
          startColumnIndex: 6,
          endColumnIndex: 7,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: white,
            textFormat: { fontFamily: 'Poppins', fontSize: 10, foregroundColor: dark },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    },
    // Grid borders on the entire main table (header through summaryRow)
    {
      updateBorders: {
        range: {
          sheetId,
          startRowIndex: 3,
          endRowIndex: meta.summaryRow,
          startColumnIndex: 0,
          endColumnIndex: 7,
        },
        top: borderEdge,
        bottom: borderEdge,
        left: borderEdge,
        right: borderEdge,
        innerHorizontal: borderEdge,
        innerVertical: borderEdge,
      },
    },
    // Summary row ("Clientes totales")
    {
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: meta.summaryRow - 1,
          endRowIndex: meta.summaryRow,
          startColumnIndex: 0,
          endColumnIndex: 7,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: softGray,
            textFormat: { fontFamily: 'Poppins', bold: true, fontSize: 10, foregroundColor: dark },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    },
    {
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: meta.summaryRow - 1,
          endRowIndex: meta.summaryRow,
          startColumnIndex: 2,
          endColumnIndex: 3,
        },
        cell: { userEnteredFormat: { horizontalAlignment: 'CENTER' } },
        fields: 'userEnteredFormat(horizontalAlignment)',
      },
    },
    {
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: meta.summaryRow - 1,
          endRowIndex: meta.summaryRow,
          startColumnIndex: 3,
          endColumnIndex: 5,
        },
        cell: {
          userEnteredFormat: {
            numberFormat: { type: 'CURRENCY', pattern: '"$"#,##0' },
            horizontalAlignment: 'RIGHT',
          },
        },
        fields: 'userEnteredFormat(numberFormat,horizontalAlignment)',
      },
    },
    // Expenses Header ("GASTOS | MONTO | NOTAS")
    {
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: meta.expensesHeaderRow - 1,
          endRowIndex: meta.expensesHeaderRow,
          startColumnIndex: 0,
          endColumnIndex: 3,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: red,
            textFormat: { fontFamily: 'Poppins', bold: true, fontSize: 10, foregroundColor: white },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    },
    // Expenses MONTO column currency formatting
    {
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: meta.expensesStartRow - 1,
          endRowIndex: meta.expensesTotalRow,
          startColumnIndex: 1,
          endColumnIndex: 2,
        },
        cell: {
          userEnteredFormat: {
            numberFormat: { type: 'CURRENCY', pattern: '"$"#,##0' },
            horizontalAlignment: 'RIGHT',
          },
        },
        fields: 'userEnteredFormat(numberFormat,horizontalAlignment)',
      },
    },
    // Expenses TOTAL row
    {
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: meta.expensesTotalRow - 1,
          endRowIndex: meta.expensesTotalRow,
          startColumnIndex: 0,
          endColumnIndex: 3,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: dark,
            textFormat: { fontFamily: 'Poppins', bold: true, fontSize: 10, foregroundColor: white },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    },
    {
      updateBorders: {
        range: {
          sheetId,
          startRowIndex: meta.expensesHeaderRow - 1,
          endRowIndex: meta.expensesTotalRow,
          startColumnIndex: 0,
          endColumnIndex: 3,
        },
        top: borderEdge,
        bottom: borderEdge,
        left: borderEdge,
        right: borderEdge,
        innerHorizontal: borderEdge,
        innerVertical: borderEdge,
      },
    },
    // Column widths for A..G
    ...[52, 225, 130, 125, 140, 235, 190].map((pixelSize, colIdx) => ({
      updateDimensionProperties: {
        range: {
          sheetId,
          dimension: 'COLUMNS',
          startIndex: colIdx,
          endIndex: colIdx + 1,
        },
        properties: { pixelSize },
        fields: 'pixelSize',
      },
    })),
    // Row 1 height & freeze header through row 4
    {
      updateDimensionProperties: {
        range: { sheetId, dimension: 'ROWS', startIndex: 0, endIndex: 1 },
        properties: { pixelSize: 38 },
        fields: 'pixelSize',
      },
    },
    {
      updateDimensionProperties: {
        range: { sheetId, dimension: 'ROWS', startIndex: 3, endIndex: 4 },
        properties: { pixelSize: 32 },
        fields: 'pixelSize',
      },
    },
    {
      updateSheetProperties: {
        properties: {
          sheetId,
          gridProperties: { frozenRowCount: 4 },
        },
        fields: 'gridProperties.frozenRowCount',
      },
    },
  ];

  // Per-row group banners, status cell badges, and red alert observations
  for (const item of meta.rowMeta) {
    const r0 = item.rowNumber - 1;
    if (item.kind === 'group') {
      requests.push({
        repeatCell: {
          range: { sheetId, startRowIndex: r0, endRowIndex: r0 + 1, startColumnIndex: 0, endColumnIndex: 7 },
          cell: {
            userEnteredFormat: {
              backgroundColor: cobalt,
              textFormat: { fontFamily: 'Poppins', bold: true, fontSize: 10, foregroundColor: white },
              horizontalAlignment: 'LEFT',
            },
          },
          fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment)',
        },
      });
    } else {
      requests.push({
        repeatCell: {
          range: { sheetId, startRowIndex: r0, endRowIndex: r0 + 1, startColumnIndex: 2, endColumnIndex: 3 },
          cell: {
            userEnteredFormat: {
              backgroundColor: rgb(statusFillHex(item.status)),
              textFormat: { fontFamily: 'Poppins', bold: true, fontSize: 10, foregroundColor: white },
              horizontalAlignment: 'CENTER',
            },
          },
          fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment)',
        },
      });
      if (item.obsAlert) {
        requests.push({
          repeatCell: {
            range: { sheetId, startRowIndex: r0, endRowIndex: r0 + 1, startColumnIndex: 5, endColumnIndex: 6 },
            cell: {
              userEnteredFormat: {
                backgroundColor: obsAlertBg,
                textFormat: { fontFamily: 'Poppins', bold: true, fontSize: 10, foregroundColor: white },
              },
            },
            fields: 'userEnteredFormat(backgroundColor,textFormat)',
          },
        });
      }
    }
  }

  await sheetsFetch(accessToken, `${SHEETS_API_BASE}/${spreadsheetId}:batchUpdate`, {
    method: 'POST',
    body: JSON.stringify({ requests }),
  });
}

export async function fetchSpreadsheetInfo(
  accessToken: string,
  spreadsheetId: string,
): Promise<SpreadsheetMetaResponse> {
  return sheetsFetch<SpreadsheetMetaResponse>(
    accessToken,
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties`,
  );
}

export async function importSheetTabPreview(
  accessToken: string,
  spreadsheetId: string,
  tabTitle: string,
  clients: ClientProfile[],
): Promise<SheetImportPreview> {
  const quoted = escapeSheetTitle(tabTitle);
  const res = await sheetsFetch<{ values?: unknown[][] }>(
    accessToken,
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`${quoted}!A1:L1000`)}?valueRenderOption=UNFORMATTED_VALUE`,
  );
  return parseSheetRowsToImportPreview(tabTitle, res.values || [], clients);
}

export async function pollSelectedTabFromSpreadsheet(
  accessToken: string,
  spreadsheetId: string,
  currentLedger: MonthlyLedger,
  clients: ClientProfile[],
): Promise<{
  tabTitle: string;
  nextLedger: MonthlyLedger;
  preview: SheetImportPreview;
  fingerprint: string;
} | null> {
  const desiredTabTitle = getMonthTabTitle(currentLedger);
  let preview: SheetImportPreview;

  try {
    preview = await importSheetTabPreview(accessToken, spreadsheetId, desiredTabTitle, clients);
  } catch (error) {
    if (error instanceof SheetRangeNotFoundError) {
      const year = (currentLedger.monthKey || '').slice(0, 4);
      const legacyTabTitle = year ? `${desiredTabTitle} ${year}` : '';
      if (!legacyTabTitle) return null;
      try {
        preview = await importSheetTabPreview(accessToken, spreadsheetId, legacyTabTitle, clients);
      } catch (legacyErr) {
        if (legacyErr instanceof SheetRangeNotFoundError) return null;
        throw legacyErr;
      }
    } else {
      throw error;
    }
  }

  if (preview.rows.length === 0 && preview.expenses.length === 0) {
    return null;
  }

  const nextLedger = applyImportPreviewToLedger(preview, currentLedger, {
    includeUnmatched: true,
  });

  return {
    tabTitle: preview.tabTitle,
    nextLedger,
    preview,
    fingerprint: computeLedgerSyncFingerprint(nextLedger),
  };
}

export async function createPaymentsSpreadsheet(
  accessToken: string,
  initialLedger: MonthlyLedger,
  clients: ClientProfile[],
): Promise<GoogleSheetConfig> {
  const tabTitle = getMonthTabTitle(initialLedger);
  const title = 'CUOTAS - REACTIVE';

  const created = await sheetsFetch<SpreadsheetMetaResponse>(accessToken, SHEETS_API_BASE, {
    method: 'POST',
    body: JSON.stringify({
      properties: {
        title,
        locale: 'es_AR',
      },
      sheets: [
        {
          properties: {
            title: tabTitle,
            gridProperties: {
              rowCount: 300,
              columnCount: 10,
            },
          },
        },
      ],
    }),
  });

  const config: GoogleSheetConfig = {
    spreadsheetId: created.spreadsheetId,
    spreadsheetUrl: created.spreadsheetUrl,
    title: created.properties.title || title,
    autoSync: true,
    lastSyncedAt: new Date().toISOString(),
  };

  await syncLedgerToSpreadsheet(accessToken, config.spreadsheetId, initialLedger, clients);
  saveSheetConfig(config);
  return config;
}

export async function syncLedgerToSpreadsheet(
  accessToken: string,
  spreadsheetId: string,
  ledger: MonthlyLedger,
  clients: ClientProfile[],
): Promise<{ tabTitle: string; syncedAt: string; rowCount: number; createdTab: boolean }> {
  const meta = await fetchSpreadsheetInfo(accessToken, spreadsheetId);
  const desiredTabTitle = getMonthTabTitle(ledger);
  const year = (ledger.monthKey || '').slice(0, 4);
  const legacyTabTitle = year ? `${desiredTabTitle} ${year}` : '';

  let targetSheet =
    meta.sheets.find(
      (s) => s.properties.title.trim().toLowerCase() === desiredTabTitle.toLowerCase(),
    ) ||
    (legacyTabTitle
      ? meta.sheets.find(
          (s) => s.properties.title.trim().toLowerCase() === legacyTabTitle.toLowerCase(),
        )
      : undefined);

  let createdTab = false;
  if (!targetSheet) {
    const addRes = await sheetsFetch<{
      replies: Array<{ addSheet?: { properties: SpreadsheetTabMeta } }>;
    }>(accessToken, `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            addSheet: {
              properties: {
                title: desiredTabTitle,
                gridProperties: { rowCount: 300, columnCount: 10 },
              },
            },
          },
        ],
      }),
    });
    const added = addRes.replies?.[0]?.addSheet;
    if (!added) {
      throw new Error(`No se pudo crear la solapa "${desiredTabTitle}" en la planilla.`);
    }
    targetSheet = added;
    createdTab = true;
  }

  const sheetTitle = targetSheet.properties.title;
  const sheetId = targetSheet.properties.sheetId;
  const quoted = escapeSheetTitle(sheetTitle);

  await sheetsFetch(
    accessToken,
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`${quoted}!A1:J500`)}:clear`,
    { method: 'POST', body: JSON.stringify({}) },
  );

  const built = buildMonthSheetValues(ledger, clients);

  await sheetsFetch(
    accessToken,
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`${quoted}!A1`)}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      body: JSON.stringify({
        values: built.values,
      }),
    },
  );

  await formatMonthSheet(accessToken, spreadsheetId, sheetId, built).catch(() => undefined);

  return {
    tabTitle: sheetTitle,
    syncedAt: new Date().toISOString(),
    rowCount: Object.keys(ledger.entries).length,
    createdTab,
  };
}
