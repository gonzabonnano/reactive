import {
  CashflowStatus,
  ClientContact,
  ClientProfile,
  ExpenseItem,
  MonthlyLedger,
  MonthlyLedgerEntry,
  PaymentRecord,
  PaymentStatus,
} from '../types';
import { normalizeNameForMatch } from '../lib/googleSheetsSync';

export interface DecemberRosterRawRow {
  dueDay: number;
  fullName: string;
  status: CashflowStatus;
  cashAmount: number;
  transferAmount: number;
  observations: string;
  reminderSent: boolean;
  knownDni?: string;
  aliases?: string[];
}

export const DECEMBER_MONTH_KEY = '2026-12';
export const DECEMBER_MONTH_LABEL = 'DICIEMBRE';

export const DECEMBER_EXPENSES: ExpenseItem[] = [
  {
    id: 'exp_dec_2026_planilla',
    concept: 'Gastos totales Diciembre',
    amount: 945004,
    notes: 'Importado desde planilla CUOTAS - REACTIVE 2026',
  },
];

// Verified 123 unique clients from DICIEMBRE tab (92 PAGO, 12 DEBE, 19 SUSPENDE;
// Cash $1.018.000 + Transfer $4.646.000 = Caja $5.664.000; Gastos $945.004)
export const DECEMBER_ROSTER_ROWS: DecemberRosterRawRow[] = [
  // 01/12 (25)
  { dueDay: 1, fullName: 'Maria Paula Isa', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: false },
  { dueDay: 1, fullName: 'Laila Lerner', status: 'PAGO', cashAmount: 60000, transferAmount: 0, observations: '', reminderSent: false },
  { dueDay: 1, fullName: 'Valentina Szarappo', status: 'PAGO', cashAmount: 0, transferAmount: 65000, observations: '', reminderSent: true },
  { dueDay: 1, fullName: 'Juan Marcó', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },
  { dueDay: 1, fullName: 'Guillermo Masson', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },
  { dueDay: 1, fullName: 'Santi Nizzi', status: 'PAGO', cashAmount: 65000, transferAmount: 0, observations: '', reminderSent: true },
  { dueDay: 1, fullName: 'Martina Laitan Ferro', status: 'SUSPENDE', cashAmount: 0, transferAmount: 0, observations: 'Trabajo de temporada en Miramar', reminderSent: true },
  { dueDay: 1, fullName: 'Iñaki Garcia', status: 'DEBE', cashAmount: 0, transferAmount: 0, observations: 'retoma', reminderSent: true },
  { dueDay: 1, fullName: 'Laura Salari', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },
  { dueDay: 1, fullName: 'Alejandra Piquín', status: 'PAGO', cashAmount: 0, transferAmount: 120000, observations: '', reminderSent: true },
  { dueDay: 1, fullName: 'Micaela Di Blasi', status: 'SUSPENDE', cashAmount: 0, transferAmount: 0, observations: '', reminderSent: true },
  { dueDay: 1, fullName: 'Blas Martin', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },
  { dueDay: 1, fullName: 'Carina Fochi', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },
  { dueDay: 1, fullName: 'Sol Menegazzo', status: 'PAGO', cashAmount: 65000, transferAmount: 0, observations: '', reminderSent: true },
  { dueDay: 1, fullName: 'Toni Esposito', status: 'PAGO', cashAmount: 60000, transferAmount: 0, observations: '', reminderSent: true },
  { dueDay: 1, fullName: 'Fede Coviello', status: 'PAGO', cashAmount: 65000, transferAmount: 0, observations: '', reminderSent: true },
  { dueDay: 1, fullName: 'Anabella Germinario', status: 'PAGO', cashAmount: 0, transferAmount: 65000, observations: '', reminderSent: true },
  { dueDay: 1, fullName: 'Sandra Caunedo', status: 'PAGO', cashAmount: 40000, transferAmount: 25000, observations: '', reminderSent: true },
  { dueDay: 1, fullName: 'Guillermo Valerio', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },
  { dueDay: 1, fullName: 'Anabel Mendez', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },
  { dueDay: 1, fullName: 'Sergio Sena', status: 'PAGO', cashAmount: 0, transferAmount: 65000, observations: '', reminderSent: true },
  { dueDay: 1, fullName: 'Juan Quilis', status: 'PAGO', cashAmount: 0, transferAmount: 55000, observations: '', reminderSent: true },
  { dueDay: 1, fullName: 'Belen Martigorena', status: 'SUSPENDE', cashAmount: 0, transferAmount: 0, observations: '', reminderSent: true },
  { dueDay: 1, fullName: 'Maru Buzada', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },
  { dueDay: 1, fullName: 'Agustina Cebedio', status: 'DEBE', cashAmount: 0, transferAmount: 0, observations: '', reminderSent: false },

  // 02/12 (8)
  { dueDay: 2, fullName: 'Fernando Nivolett', status: 'PAGO', cashAmount: 0, transferAmount: 65000, observations: '', reminderSent: false },
  { dueDay: 2, fullName: 'Tatiana', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: 'faltan 5.000', reminderSent: false },
  { dueDay: 2, fullName: 'Adriana Nivolett', status: 'PAGO', cashAmount: 0, transferAmount: 65000, observations: '', reminderSent: false },
  { dueDay: 2, fullName: 'Jazmin Moyano', status: 'PAGO', cashAmount: 0, transferAmount: 65000, observations: '', reminderSent: false },
  { dueDay: 2, fullName: 'Mauro Dalla Via', status: 'PAGO', cashAmount: 0, transferAmount: 55000, observations: 'faltan 5.000', reminderSent: false },
  { dueDay: 2, fullName: 'Jose Gutierrez', status: 'PAGO', cashAmount: 0, transferAmount: 65000, observations: '', reminderSent: true },
  { dueDay: 2, fullName: 'Juli Etigarribia', status: 'PAGO', cashAmount: 0, transferAmount: 65000, observations: '', reminderSent: true },
  { dueDay: 2, fullName: 'Valentina Moya', status: 'PAGO', cashAmount: 0, transferAmount: 65000, observations: '', reminderSent: true },

  // 05/08 (4)
  { dueDay: 5, fullName: 'Natalia Muglia', status: 'PAGO', cashAmount: 0, transferAmount: 63000, observations: '', reminderSent: true },
  { dueDay: 5, fullName: 'Juan Manu Sarasa', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },
  { dueDay: 5, fullName: 'Renzo Barbieri', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },
  { dueDay: 5, fullName: 'Francisca coviello', status: 'PAGO', cashAmount: 65000, transferAmount: 0, observations: '', reminderSent: true },

  // 06/08 (9)
  { dueDay: 6, fullName: 'Gabriel Esposito', status: 'PAGO', cashAmount: 60000, transferAmount: 0, observations: '', reminderSent: true },
  { dueDay: 6, fullName: 'Martin Carboni', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },
  { dueDay: 6, fullName: 'Raquel Sensolini', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },
  { dueDay: 6, fullName: 'Barbara Garcia', status: 'SUSPENDE', cashAmount: 0, transferAmount: 0, observations: '', reminderSent: true },
  { dueDay: 6, fullName: 'Sofi Diaz', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },
  { dueDay: 6, fullName: 'Carlos Diaz', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },
  { dueDay: 6, fullName: 'Marcelo Puyo', status: 'PAGO', cashAmount: 58000, transferAmount: 0, observations: '', reminderSent: true },
  { dueDay: 6, fullName: 'Sol Arriaga fochi', status: 'SUSPENDE', cashAmount: 0, transferAmount: 0, observations: '', reminderSent: false },
  { dueDay: 6, fullName: 'Florencia Aparicio', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },

  // 07/10 (13)
  { dueDay: 7, fullName: 'Sol Moncla', status: 'SUSPENDE', cashAmount: 0, transferAmount: 0, observations: '', reminderSent: true },
  { dueDay: 7, fullName: 'Geronimo', status: 'PAGO', cashAmount: 65000, transferAmount: 0, observations: '', reminderSent: true },
  { dueDay: 7, fullName: 'Gabriel Bolzoni', status: 'PAGO', cashAmount: 0, transferAmount: 65000, observations: '', reminderSent: true },
  { dueDay: 7, fullName: 'Kornpf Veronica', status: 'DEBE', cashAmount: 0, transferAmount: 0, observations: '', reminderSent: true },
  { dueDay: 7, fullName: 'Alfredo Asad', status: 'DEBE', cashAmount: 0, transferAmount: 0, observations: '', reminderSent: true },
  { dueDay: 7, fullName: 'Gabriel Madiedo', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },
  { dueDay: 7, fullName: 'Flavia Gascue', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },
  { dueDay: 7, fullName: 'María Elena Struch', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },
  { dueDay: 7, fullName: 'Josefina montivero', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },
  { dueDay: 7, fullName: 'Romina Kishimoto', status: 'PAGO', cashAmount: 0, transferAmount: 65000, observations: '', reminderSent: true },
  { dueDay: 7, fullName: 'Juan M. de Porras', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },
  { dueDay: 7, fullName: 'Gustavo Miranda', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },
  { dueDay: 7, fullName: 'Iña Cotrofe', status: 'SUSPENDE', cashAmount: 0, transferAmount: 0, observations: '', reminderSent: false },

  // 10/08 (13)
  { dueDay: 10, fullName: 'Rodrigo Peruzzaro', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: false },
  {
    dueDay: 10,
    fullName: 'Martina Kirchner',
    status: 'PAGO',
    cashAmount: 0,
    transferAmount: 65000,
    observations: '',
    reminderSent: true,
    knownDni: '40123456',
    aliases: ['Marti Kirchner'],
  },
  { dueDay: 10, fullName: 'Santi Rotch', status: 'PAGO', cashAmount: 70000, transferAmount: 0, observations: '', reminderSent: true },
  { dueDay: 10, fullName: 'Raquel Basualdo', status: 'PAGO', cashAmount: 60000, transferAmount: 0, observations: '', reminderSent: true },
  { dueDay: 10, fullName: 'Adriana Rodriguez', status: 'PAGO', cashAmount: 0, transferAmount: 70000, observations: '', reminderSent: true },
  { dueDay: 10, fullName: 'Patricia Gonzalez', status: 'SUSPENDE', cashAmount: 0, transferAmount: 0, observations: 'POSPONE · esta de viaje', reminderSent: true },
  { dueDay: 10, fullName: 'Natalia Díaz', status: 'PAGO', cashAmount: 0, transferAmount: 63000, observations: '65 pago', reminderSent: true },
  { dueDay: 10, fullName: 'Mikael Archet', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },
  { dueDay: 10, fullName: 'Julieta Archet', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },
  { dueDay: 10, fullName: 'Luciana Ravera', status: 'PAGO', cashAmount: 65000, transferAmount: 0, observations: '', reminderSent: true },
  { dueDay: 10, fullName: 'Sofia Vazquez', status: 'PAGO', cashAmount: 0, transferAmount: 65000, observations: '', reminderSent: true },
  { dueDay: 10, fullName: 'Sol Prandi', status: 'DEBE', cashAmount: 0, transferAmount: 0, observations: '', reminderSent: true },
  { dueDay: 10, fullName: 'Lautaro Romero', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },

  // 12/10 (7)
  { dueDay: 12, fullName: 'Matias Brocchi', status: 'PAGO', cashAmount: 0, transferAmount: 65000, observations: '', reminderSent: true },
  { dueDay: 12, fullName: 'Franco Giurca', status: 'SUSPENDE', cashAmount: 0, transferAmount: 0, observations: '', reminderSent: false },
  { dueDay: 12, fullName: 'Carlos Espinoza', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },
  { dueDay: 12, fullName: 'Angel Latanzio', status: 'PAGO', cashAmount: 0, transferAmount: 65000, observations: '', reminderSent: true },
  { dueDay: 12, fullName: 'Angie', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },
  { dueDay: 12, fullName: 'Sonia Moure', status: 'PAGO', cashAmount: 30000, transferAmount: 0, observations: '', reminderSent: true },
  { dueDay: 12, fullName: 'Anita Bonnano', status: 'PAGO', cashAmount: 50000, transferAmount: 0, observations: '', reminderSent: false },

  // 13/08 (3)
  { dueDay: 13, fullName: 'Iara Faramiñan', status: 'SUSPENDE', cashAmount: 0, transferAmount: 0, observations: 'suspende verano', reminderSent: false },
  { dueDay: 13, fullName: 'Juan Manuel Fara', status: 'SUSPENDE', cashAmount: 0, transferAmount: 0, observations: '', reminderSent: false },
  { dueDay: 13, fullName: 'Guido Rivoira', status: 'DEBE', cashAmount: 0, transferAmount: 0, observations: '', reminderSent: true },

  // 14/10 (5)
  { dueDay: 14, fullName: 'Rodrigo Galloso', status: 'SUSPENDE', cashAmount: 0, transferAmount: 0, observations: '', reminderSent: false },
  { dueDay: 14, fullName: 'Debora Otero', status: 'PAGO', cashAmount: 0, transferAmount: 70000, observations: '', reminderSent: true },
  { dueDay: 14, fullName: 'Soledad Gaspari', status: 'SUSPENDE', cashAmount: 0, transferAmount: 0, observations: 'suspende diciembre de viaje', reminderSent: false },
  { dueDay: 14, fullName: 'Nacho Lasa', status: 'PAGO', cashAmount: 0, transferAmount: 65000, observations: '', reminderSent: true },
  { dueDay: 14, fullName: 'Patricia Quikuen 1', status: 'SUSPENDE', cashAmount: 0, transferAmount: 0, observations: '', reminderSent: false },

  // 15/08 (9)
  { dueDay: 15, fullName: 'Ayumi', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },
  { dueDay: 15, fullName: 'Eugenia carotenuto', status: 'PAGO', cashAmount: 0, transferAmount: 65000, observations: '', reminderSent: true },
  { dueDay: 15, fullName: 'Ivonne x clase', status: 'PAGO', cashAmount: 15000, transferAmount: 0, observations: '', reminderSent: true },
  { dueDay: 15, fullName: 'Juli Bellone', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },
  { dueDay: 15, fullName: 'Justina Munduteguy', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },
  { dueDay: 15, fullName: 'Ale Nievas', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },
  { dueDay: 15, fullName: 'Enriqueta', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },
  { dueDay: 15, fullName: 'Eze Senka', status: 'SUSPENDE', cashAmount: 0, transferAmount: 0, observations: '', reminderSent: false },
  { dueDay: 15, fullName: 'Abi Demarco', status: 'PAGO', cashAmount: 60000, transferAmount: 0, observations: '', reminderSent: true },

  // 16/11 (2)
  { dueDay: 16, fullName: 'Huarmi Berenice', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },
  { dueDay: 16, fullName: 'Nahiara Aremis', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },

  // 18/08 (3)
  { dueDay: 18, fullName: 'Miguel Garcia', status: 'SUSPENDE', cashAmount: 0, transferAmount: 0, observations: 'viaje a misiones', reminderSent: false },
  { dueDay: 18, fullName: 'Candela Assad', status: 'SUSPENDE', cashAmount: 0, transferAmount: 0, observations: 'viaje workandtravel', reminderSent: false },
  { dueDay: 18, fullName: 'Ornella Stringa', status: 'PAGO', cashAmount: 0, transferAmount: 55000, observations: 'le faltan 5mil MOVER AL 10/12', reminderSent: false },

  // 19/08 (2)
  { dueDay: 19, fullName: 'Silvina Salgueiro', status: 'SUSPENDE', cashAmount: 0, transferAmount: 0, observations: '', reminderSent: false },
  { dueDay: 19, fullName: 'Maite Munduteguy', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },

  // 20/07 (1)
  { dueDay: 20, fullName: 'Silvana Mariangeli', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: true },

  // 21/07 (2)
  { dueDay: 21, fullName: 'Gabriel Baggio', status: 'PAGO', cashAmount: 0, transferAmount: 65000, observations: '', reminderSent: true },
  { dueDay: 21, fullName: 'Cecilia Carrica', status: 'PAGO', cashAmount: 0, transferAmount: 70000, observations: '', reminderSent: true },

  // 22/08 (4)
  { dueDay: 22, fullName: 'Viviana Baccaro', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: false },
  { dueDay: 22, fullName: 'Krystal Mayah', status: 'DEBE', cashAmount: 0, transferAmount: 0, observations: '', reminderSent: true },
  { dueDay: 22, fullName: 'Natalia Saliola', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: false },
  { dueDay: 22, fullName: 'Susana Sicciardi', status: 'PAGO', cashAmount: 0, transferAmount: 55000, observations: 'debe 5000', reminderSent: false },

  // 24/07 (2)
  { dueDay: 24, fullName: 'Guillermo Galera', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: false },
  { dueDay: 24, fullName: 'Malu Cinalli', status: 'PAGO', cashAmount: 0, transferAmount: 65000, observations: '', reminderSent: true },

  // 26/07 (4)
  { dueDay: 26, fullName: 'Siena zuccarino', status: 'DEBE', cashAmount: 0, transferAmount: 0, observations: '', reminderSent: true },
  { dueDay: 26, fullName: 'Florencia Biagetti', status: 'DEBE', cashAmount: 0, transferAmount: 0, observations: '', reminderSent: false },
  { dueDay: 26, fullName: 'Alejandro Prietto', status: 'DEBE', cashAmount: 0, transferAmount: 0, observations: '', reminderSent: false },
  { dueDay: 26, fullName: 'Nahuel Serrat', status: 'PAGO', cashAmount: 0, transferAmount: 65000, observations: '', reminderSent: false },

  // 27/07 (3)
  { dueDay: 27, fullName: 'Isabella Guzman', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: false },
  { dueDay: 27, fullName: 'Gise Lopez', status: 'PAGO', cashAmount: 0, transferAmount: 60000, observations: '', reminderSent: false },
  { dueDay: 27, fullName: 'Victoria Ferro', status: 'DEBE', cashAmount: 0, transferAmount: 0, observations: '', reminderSent: false },

  // 28/07 (4)
  { dueDay: 28, fullName: 'Mariana soliverez', status: 'PAGO', cashAmount: 65000, transferAmount: 0, observations: 'debe 1000', reminderSent: true },
  { dueDay: 28, fullName: 'Caro Altamirano', status: 'SUSPENDE', cashAmount: 0, transferAmount: 0, observations: '', reminderSent: false },
  { dueDay: 28, fullName: 'Sandra Billardini', status: 'DEBE', cashAmount: 0, transferAmount: 0, observations: '', reminderSent: false },
  { dueDay: 28, fullName: 'Andrea Suarez', status: 'PAGO', cashAmount: 0, transferAmount: 65000, observations: '', reminderSent: true },
];

export function isProvisoryDni(dni: string): boolean {
  return /^(9001\d{4}|40123456)$/.test(dni);
}

function getDeterministicDni(index: number, row: DecemberRosterRawRow): string {
  if (row.knownDni) return row.knownDni;
  return `9001${String(index + 1).padStart(4, '0')}`;
}

function mapStatusToPaymentStatus(status: CashflowStatus): PaymentStatus {
  if (status === 'PAGO') return 'al_dia';
  if (status === 'DEBE') return 'vencido';
  return 'por_vencer';
}

function buildPaymentMethod(cash: number, transfer: number): string {
  const parts: string[] = [];
  if (cash > 0) parts.push('Efectivo');
  if (transfer > 0) parts.push('Transferencia');
  return parts.join(' + ');
}

export interface BuiltDecemberBundle {
  clients: ClientProfile[];
  contacts: ClientContact[];
  payments: PaymentRecord[];
  ledger: MonthlyLedger;
  matchedExistingCount: number;
  createdNewCount: number;
}

export function buildDedupedDecemberBundle(
  existingClients: ClientProfile[] = [],
  existingLedger?: MonthlyLedger | null,
  existingPhones: Record<string, string> = {},
): BuiltDecemberBundle {
  const byDni = new Map<string, ClientProfile>();
  const byName = new Map<string, ClientProfile>();
  for (const c of existingClients) {
    byDni.set(c.dni, c);
    byName.set(normalizeNameForMatch(c.fullName), c);
  }

  const usedDnis = new Set<string>();
  const clients: ClientProfile[] = [];
  const contacts: ClientContact[] = [];
  const payments: PaymentRecord[] = [];
  const entries: Record<string, MonthlyLedgerEntry> = {};
  const importedNormalizedNames = new Set<string>();

  let matchedExistingCount = 0;
  let createdNewCount = 0;

  DECEMBER_ROSTER_ROWS.forEach((row, idx) => {
    const candidateNames = [row.fullName, ...(row.aliases || [])];
    let existing: ClientProfile | undefined;

    if (row.knownDni && byDni.has(row.knownDni)) {
      existing = byDni.get(row.knownDni);
    }
    if (!existing) {
      for (const n of candidateNames) {
        const hit = byName.get(normalizeNameForMatch(n));
        if (hit) {
          existing = hit;
          break;
        }
      }
    }

    let dni = existing?.dni || getDeterministicDni(idx, row);
    if (usedDnis.has(dni)) {
      // Safeguard against unexpected DNI collision
      let fallbackSeq = 90019000 + idx;
      while (usedDnis.has(String(fallbackSeq))) fallbackSeq += 1;
      dni = String(fallbackSeq);
    }
    usedDnis.add(dni);

    if (existing) matchedExistingCount += 1;
    else createdNewCount += 1;

    for (const n of candidateNames) {
      importedNormalizedNames.add(normalizeNameForMatch(n));
    }

    const totalPaid = row.cashAmount + row.transferAmount;
    const dd = String(row.dueDay).padStart(2, '0');
    const dueDateDec = `2026-12-${dd}`;
    const nextDueDate = row.status === 'PAGO' ? `2027-01-${dd}` : dueDateDec;
    const inferredMonthlyFee =
      totalPaid === 120000
        ? 60000
        : totalPaid > 0
        ? totalPaid
        : existing?.monthlyFee && existing.monthlyFee > 0
        ? existing.monthlyFee
        : 60000;

    const paymentStatus = mapStatusToPaymentStatus(row.status);
    const active = row.status !== 'SUSPENDE';
    const canonicalName = existing?.fullName || row.fullName;

    const profile: ClientProfile = {
      dni,
      fullName: canonicalName,
      planName: existing?.planName || 'Planificación 1 · Semipersonalizado',
      planNumber: existing?.planNumber || 1,
      cycleLabel: existing?.cycleLabel || 'Diciembre 2026 - Enero 2027',
      objective:
        existing?.objective ||
        (row.observations ? `Nota Dic: ${row.observations}` : 'Entrenamiento semipersonalizado'),
      coachName: existing?.coachName || 'Gonza Bonnano',
      active,
      monthlyFee: inferredMonthlyFee,
      currency: existing?.currency || 'ARS',
      dueDay: row.dueDay,
      nextDueDate,
      paymentStatus,
      avatarUrl: existing?.avatarUrl ?? null,
      updatedAt: '2026-12-29T18:00:00.000Z',
    };
    clients.push(profile);

    if (row.observations.trim()) {
      contacts.push({
        dni,
        notes: row.observations.trim(),
      });
    }

    const method = buildPaymentMethod(row.cashAmount, row.transferAmount);
    const receiptParts = [
      row.observations.trim(),
      row.reminderSent ? 'Recordatorio enviado' : '',
    ].filter(Boolean);

    payments.push({
      id: `pay_${dni}_2026_12`,
      dni,
      period: 'Diciembre 2026',
      amount: row.status === 'PAGO' ? totalPaid : row.status === 'DEBE' ? inferredMonthlyFee : 0,
      currency: 'ARS',
      dueDate: dueDateDec,
      paidDate: row.status === 'PAGO' ? dueDateDec : '',
      status:
        row.status === 'PAGO'
          ? 'pagado'
          : row.status === 'DEBE'
          ? 'vencido'
          : 'pendiente',
      method: row.status === 'PAGO' ? method || 'Caja REACTIVE' : '',
      receiptNote: receiptParts.join(' · '),
      updatedAt: '2026-12-29T18:00:00.000Z',
    });

    const rawPhone = existingPhones[dni] || existingLedger?.entries?.[dni]?.phone || '';
    const cleanPhone = /^\+54\s*9\s*11\s*5555-/.test(rawPhone) ? '' : rawPhone;

    entries[dni] = {
      dni,
      clientName: canonicalName,
      phone: cleanPhone,
      dueDay: row.dueDay,
      status: row.status,
      cashAmount: row.cashAmount,
      transferAmount: row.transferAmount,
      observations: row.observations,
      reminderSent: row.reminderSent,
      manuallySet: true,
    };
  });

  // Preserve any extra non-colliding entries from an existing December ledger while
  // removing synthetic `sheet_*` duplicates whose names now match canonical profiles.
  if (existingLedger?.entries) {
    for (const [key, entry] of Object.entries(existingLedger.entries)) {
      if (entries[key]) continue;
      if (key.startsWith('sheet_') && importedNormalizedNames.has(normalizeNameForMatch(entry.clientName))) {
        continue;
      }
      if (importedNormalizedNames.has(normalizeNameForMatch(entry.clientName))) {
        continue;
      }
      entries[key] = entry;
    }
  }

  const expenses =
    existingLedger?.expenses && existingLedger.expenses.length > 0
      ? existingLedger.expenses
      : DECEMBER_EXPENSES;

  return {
    clients,
    contacts,
    payments,
    ledger: {
      monthKey: DECEMBER_MONTH_KEY,
      monthLabel: DECEMBER_MONTH_LABEL,
      entries,
      expenses,
      updatedAt: new Date().toISOString(),
    },
    matchedExistingCount,
    createdNewCount,
  };
}
