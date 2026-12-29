import { ClientProfile, MonthlyLedger } from '../types';

const SHEET_CONFIG_STORAGE_KEY = 'rtc_google_sheet_config_v1';
const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

export interface GoogleSheetConfig {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  autoSync: boolean;
  lastSyncedAt?: string;
}

export class SheetsAuthError extends Error {
  constructor(message = 'Tu sesión de Google expiró. Volvé a conectar tu cuenta.') {
    super(message);
    this.name = 'SheetsAuthError';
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

export function getMonthTabTitle(ledger: MonthlyLedger): string {
  const year = (ledger.monthKey || '').slice(0, 4) || '2026';
  return `${ledger.monthLabel} ${year}`.trim();
}

function escapeSheetTitle(title: string): string {
  return `'${title.replace(/'/g, "''")}'`;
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
    throw new Error(message);
  }

  return (await res.json()) as T;
}

interface SpreadsheetMetaResponse {
  spreadsheetId: string;
  spreadsheetUrl: string;
  properties: { title: string };
  sheets: Array<{
    properties: {
      sheetId: number;
      title: string;
      index: number;
    };
  }>;
}

function buildMonthSheetValues(
  ledger: MonthlyLedger,
  clients: ClientProfile[],
): {
  values: (string | number)[][];
  entriesStartRow: number;
  entriesEndRow: number;
  expensesHeaderRow: number;
  expensesStartRow: number;
  expensesEndRow: number;
} {
  const clientMap = new Map(clients.map((c) => [c.dni, c]));
  const sortedEntries = Object.values(ledger.entries).sort((a, b) =>
    a.dueDay === b.dueDay
      ? a.clientName.localeCompare(b.clientName)
      : a.dueDay - b.dueDay,
  );

  const monthTitle = getMonthTabTitle(ledger);
  const monthNum = (ledger.monthKey || '').split('-')[1] || '12';
  const entriesStartRow = 8;
  const entriesEndRow = Math.max(entriesStartRow, entriesStartRow + sortedEntries.length - 1);

  const expensesHeaderRow = entriesEndRow + 3;
  const expensesStartRow = expensesHeaderRow + 2;
  const expensesEndRow = Math.max(
    expensesStartRow,
    expensesStartRow + ledger.expenses.length - 1,
  );

  const cashSumFormula =
    sortedEntries.length > 0 ? `=SUM(F${entriesStartRow}:F${entriesEndRow})` : 0;
  const transferSumFormula =
    sortedEntries.length > 0 ? `=SUM(G${entriesStartRow}:G${entriesEndRow})` : 0;
  const expensesSumFormula =
    ledger.expenses.length > 0 ? `=SUM(B${expensesStartRow}:B${expensesEndRow})` : 0;

  const nowFormatted = new Date().toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const rows: (string | number)[][] = [
    ['REACTIVE · Club de Entrenamiento', '', '', '', '', '', '', '', '', ''],
    [
      `Planilla de Pagos — ${monthTitle}`,
      '',
      '',
      '',
      '',
      'Última actualización',
      nowFormatted,
      '',
      '',
      '',
    ],
    [
      'Total Efectivo',
      'Total Transferencia',
      'Ingresos Bruto',
      'Gastos del mes',
      'Caja Neta',
      'Pagos (✓)',
      'Debe (✕)',
      'Pendiente',
      'Suspende',
      'Total Alumnos',
    ],
    [
      cashSumFormula,
      transferSumFormula,
      '=A4+B4',
      expensesSumFormula,
      '=C4-D4',
      sortedEntries.length > 0
        ? `=COUNTIF(E${entriesStartRow}:E${entriesEndRow},"PAGO")`
        : 0,
      sortedEntries.length > 0
        ? `=COUNTIF(E${entriesStartRow}:E${entriesEndRow},"DEBE")`
        : 0,
      sortedEntries.length > 0
        ? `=COUNTIF(E${entriesStartRow}:E${entriesEndRow},"PENDIENTE")`
        : 0,
      sortedEntries.length > 0
        ? `=COUNTIF(E${entriesStartRow}:E${entriesEndRow},"SUSPENDE")`
        : 0,
      sortedEntries.length,
    ],
    ['', '', '', '', '', '', '', '', '', ''],
    ['DETALLE DE CUOTAS Y PAGOS', '', '', '', '', '', '', '', '', ''],
    [
      'DNI',
      'Cliente',
      'Plan',
      'Vencimiento',
      'Estado',
      'Efectivo (ARS)',
      'Transferencia (ARS)',
      'Total (ARS)',
      'Teléfono',
      'Observaciones',
    ],
  ];

  sortedEntries.forEach((entry, index) => {
    const rowNumber = entriesStartRow + index;
    const client = clientMap.get(entry.dni);
    const dd = String(entry.dueDay || client?.dueDay || 10).padStart(2, '0');
    rows.push([
      entry.dni,
      entry.clientName,
      client?.planName || '',
      `${dd}/${monthNum}`,
      entry.status,
      Number(entry.cashAmount) || 0,
      Number(entry.transferAmount) || 0,
      `=F${rowNumber}+G${rowNumber}`,
      entry.phone || '',
      entry.observations || '',
    ]);
  });

  if (sortedEntries.length === 0) {
    rows.push(['', 'Sin alumnos cargados en este mes', '', '', '', 0, 0, 0, '', '']);
  }

  // Blank row + Expenses block
  rows.push(['', '', '', '', '', '', '', '', '', '']);
  rows.push(['', '', '', '', '', '', '', '', '', '']);
  rows.push(['GASTOS DEL MES', '', '', '', '', '', '', '', '', '']);
  rows.push(['Concepto', 'Monto (ARS)', '', '', '', '', '', '', '', '']);

  ledger.expenses.forEach((exp) => {
    rows.push([exp.concept, Number(exp.amount) || 0, '', '', '', '', '', '', '', '']);
  });

  if (ledger.expenses.length === 0) {
    rows.push(['Sin gastos registrados', 0, '', '', '', '', '', '', '', '']);
  }

  return {
    values: rows,
    entriesStartRow,
    entriesEndRow,
    expensesHeaderRow,
    expensesStartRow,
    expensesEndRow,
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

async function formatMonthSheet(
  accessToken: string,
  spreadsheetId: string,
  sheetId: number,
  meta: {
    entriesStartRow: number;
    entriesEndRow: number;
    expensesHeaderRow: number;
    expensesStartRow: number;
    expensesEndRow: number;
  },
) {
  const dark = rgb('#0A0A0C');
  const white = rgb('#FFFFFF');
  const cobalt = rgb('#005cf8');
  const green = rgb('#4D7C0F');
  const red = rgb('#B91C1C');
  const softGray = rgb('#F4F5F7');

  const requests = [
    // Title row (row 1)
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 10 },
        cell: {
          userEnteredFormat: {
            backgroundColor: dark,
            textFormat: { bold: true, fontSize: 13, foregroundColor: white },
            verticalAlignment: 'MIDDLE',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,verticalAlignment)',
      },
    },
    // KPI header row (row 3)
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 2, endRowIndex: 3, startColumnIndex: 0, endColumnIndex: 10 },
        cell: {
          userEnteredFormat: {
            backgroundColor: softGray,
            textFormat: { bold: true, fontSize: 9, foregroundColor: dark },
            horizontalAlignment: 'CENTER',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment)',
      },
    },
    // KPI values row (row 4) currency format for A..E
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 3, endRowIndex: 4, startColumnIndex: 0, endColumnIndex: 5 },
        cell: {
          userEnteredFormat: {
            textFormat: { bold: true, fontSize: 11, foregroundColor: dark },
            numberFormat: { type: 'CURRENCY', pattern: '"$"#,##0' },
            horizontalAlignment: 'CENTER',
          },
        },
        fields: 'userEnteredFormat(textFormat,numberFormat,horizontalAlignment)',
      },
    },
    // KPI counts row (row 4) F..J
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 3, endRowIndex: 4, startColumnIndex: 5, endColumnIndex: 10 },
        cell: {
          userEnteredFormat: {
            textFormat: { bold: true, fontSize: 11, foregroundColor: dark },
            horizontalAlignment: 'CENTER',
          },
        },
        fields: 'userEnteredFormat(textFormat,horizontalAlignment)',
      },
    },
    // Section header "DETALLE DE CUOTAS Y PAGOS" (row 6)
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 5, endRowIndex: 6, startColumnIndex: 0, endColumnIndex: 10 },
        cell: {
          userEnteredFormat: {
            textFormat: { bold: true, fontSize: 10, foregroundColor: cobalt },
          },
        },
        fields: 'userEnteredFormat(textFormat)',
      },
    },
    // Table header (row 7)
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 6, endRowIndex: 7, startColumnIndex: 0, endColumnIndex: 10 },
        cell: {
          userEnteredFormat: {
            backgroundColor: dark,
            textFormat: { bold: true, fontSize: 10, foregroundColor: white },
            verticalAlignment: 'MIDDLE',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,verticalAlignment)',
      },
    },
    // Efectivo header cell (F7)
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 6, endRowIndex: 7, startColumnIndex: 5, endColumnIndex: 6 },
        cell: {
          userEnteredFormat: {
            backgroundColor: green,
            horizontalAlignment: 'RIGHT',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,horizontalAlignment)',
      },
    },
    // Transferencia header cell (G7)
    {
      repeatCell: {
        range: { sheetId, startRowIndex: 6, endRowIndex: 7, startColumnIndex: 6, endColumnIndex: 7 },
        cell: {
          userEnteredFormat: {
            backgroundColor: cobalt,
            horizontalAlignment: 'RIGHT',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,horizontalAlignment)',
      },
    },
    // Currency formatting on Efectivo, Transferencia, Total columns
    {
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: meta.entriesStartRow - 1,
          endRowIndex: meta.entriesEndRow,
          startColumnIndex: 5,
          endColumnIndex: 8,
        },
        cell: {
          userEnteredFormat: {
            numberFormat: { type: 'CURRENCY', pattern: '"$"#,##0' },
          },
        },
        fields: 'userEnteredFormat(numberFormat)',
      },
    },
    // Expenses section header
    {
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: meta.expensesHeaderRow - 1,
          endRowIndex: meta.expensesHeaderRow,
          startColumnIndex: 0,
          endColumnIndex: 2,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: red,
            textFormat: { bold: true, fontSize: 10, foregroundColor: white },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    },
    // Expenses sub-header
    {
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: meta.expensesHeaderRow,
          endRowIndex: meta.expensesHeaderRow + 1,
          startColumnIndex: 0,
          endColumnIndex: 2,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: softGray,
            textFormat: { bold: true, fontSize: 10, foregroundColor: dark },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    },
    // Expenses currency column
    {
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: meta.expensesStartRow - 1,
          endRowIndex: meta.expensesEndRow,
          startColumnIndex: 1,
          endColumnIndex: 2,
        },
        cell: {
          userEnteredFormat: {
            numberFormat: { type: 'CURRENCY', pattern: '"$"#,##0' },
          },
        },
        fields: 'userEnteredFormat(numberFormat)',
      },
    },
    // Comfortable column widths
    ...[105, 210, 200, 95, 110, 130, 145, 125, 130, 220].map((pixelSize, colIdx) => ({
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
    // Freeze top rows through table header
    {
      updateSheetProperties: {
        properties: {
          sheetId,
          gridProperties: { frozenRowCount: 7 },
        },
        fields: 'gridProperties.frozenRowCount',
      },
    },
  ];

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

export async function createPaymentsSpreadsheet(
  accessToken: string,
  initialLedger: MonthlyLedger,
  clients: ClientProfile[],
): Promise<GoogleSheetConfig> {
  const tabTitle = getMonthTabTitle(initialLedger);
  const title = 'REACTIVE · Pagos y Caja';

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
              rowCount: 250,
              columnCount: 12,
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
): Promise<{ tabTitle: string; syncedAt: string; rowCount: number }> {
  const meta = await fetchSpreadsheetInfo(accessToken, spreadsheetId);
  const desiredTabTitle = getMonthTabTitle(ledger);

  let targetSheet = meta.sheets.find(
    (s) => s.properties.title.trim().toLowerCase() === desiredTabTitle.toLowerCase(),
  );

  if (!targetSheet) {
    const addRes = await sheetsFetch<{
      replies: Array<{ addSheet?: { properties: { sheetId: number; title: string; index: number } } }>;
    }>(accessToken, `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            addSheet: {
              properties: {
                title: desiredTabTitle,
                gridProperties: { rowCount: 250, columnCount: 12 },
              },
            },
          },
        ],
      }),
    });
    const added = addRes.replies?.[0]?.addSheet;
    if (!added) {
      throw new Error('No se pudo crear la pestaña del mes en la planilla.');
    }
    targetSheet = added;
  }

  const sheetTitle = targetSheet.properties.title;
  const sheetId = targetSheet.properties.sheetId;
  const quoted = escapeSheetTitle(sheetTitle);

  await sheetsFetch(
    accessToken,
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`${quoted}!A1:L500`)}:clear`,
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
  };
}
