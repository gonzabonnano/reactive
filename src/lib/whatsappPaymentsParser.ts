import { CashflowStatus, ClientProfile, MonthlyLedger } from '../types';

export interface ParsedWhatsAppPaymentLine {
  id: string;
  rawLine: string;
  extractedName: string;
  matchedDni: string | null;
  candidateDnis: string[];
  matchConfidence: 'exact' | 'partial' | 'none';
  status: CashflowStatus;
  cashAmount: number;
  transferAmount: number;
  observations: string;
  alreadyPaidInLedger: boolean;
  selected: boolean;
}

const SYSTEM_LINE_PATTERNS = [
  /cifrados de extremo a extremo/i,
  /multimedia omitid[oa]/i,
  /se elimin[oó] este mensaje/i,
  /eliminaste este mensaje/i,
  /cre[oó] el grupo/i,
  /cambi[oó] el asunto/i,
  /^<media omitted>$/i,
];

const PAYMENT_STOPWORDS = new Set([
  'pago',
  'pagos',
  'abono',
  'abona',
  'cuota',
  'cuotas',
  'efectivo',
  'efvo',
  'efect',
  'ef',
  'cash',
  'mano',
  'billete',
  'transferencia',
  'transf',
  'transfe',
  'trf',
  'mp',
  'mercado',
  'mercadopago',
  'alias',
  'cbu',
  'cvu',
  'brubank',
  'galicia',
  'santander',
  'bbva',
  'suspende',
  'suspendido',
  'debe',
  'pendiente',
  'pospone',
  'falta',
  'faltan',
  'de',
  'el',
  'la',
  'los',
  'en',
  'por',
  'con',
  'a',
  'mil',
  'k',
  'hoy',
  'ayer',
  'mes',
]);

export function normalizeTextForMatch(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripWhatsAppLinePrefix(line: string): string {
  let text = line.trim();
  // Strip exported or copied WhatsApp timestamp + optional sender name:
  // 1) Date first: "29/12/2026, 6:24 p. m. - Amigo: Fulano 65k transf" or "[29/12/2026 18:24] Gonza: ..."
  // 2) Time first (WhatsApp Web/Desktop): "[18:24, 29/12/2026] Gonza: Pepito 60mil efectivo"
  const tsDateFirst = text.match(
    /^\[?\d{1,2}\/\d{1,2}\/\d{2,4},?\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:a\.?\s*m\.?|p\.?\s*m\.?|am|pm))?\]?\s*(?:-\s*)?/i,
  );
  const tsTimeFirst = text.match(
    /^\[?\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:a\.?\s*m\.?|p\.?\s*m\.?|am|pm))?,?\s+\d{1,2}\/\d{1,2}\/\d{2,4}\]?\s*(?:-\s*)?/i,
  );
  const tsMatch = tsDateFirst || tsTimeFirst;
  if (tsMatch) {
    text = text.slice(tsMatch[0].length).trim();
    const colonIdx = text.indexOf(':');
    if (colonIdx > 0 && colonIdx <= 40) {
      text = text.slice(colonIdx + 1).trim();
    }
  }
  return text;
}

function splitSegmentLines(rawText: string): string[] {
  const result: string[] = [];
  const rawLines = rawText.split(/\r?\n/);

  for (const rawLine of rawLines) {
    const cleaned = stripWhatsAppLinePrefix(rawLine);
    if (!cleaned) continue;
    if (SYSTEM_LINE_PATTERNS.some((rx) => rx.test(cleaned))) continue;

    // Split on commas not followed by 3 digits (so "60,000" stays intact) or semicolons
    const parts = cleaned.split(/,(?!\d{3}\b)|;/);
    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed.length >= 2) {
        result.push(trimmed);
      }
    }
  }

  return result;
}

interface DetectedAmount {
  amount: number;
  start: number;
  end: number;
  raw: string;
}

function extractAmounts(segment: string): DetectedAmount[] {
  const found: DetectedAmount[] = [];
  const occupied: Array<[number, number]> = [];
  const isOccupied = (s: number, e: number) =>
    occupied.some(([os, oe]) => !(e <= os || s >= oe));

  // 1) "60mil", "60 mil", "60k", "5.5mil", "$65k"
  const shorthandRx = /\$?\s*(\d+(?:[.,]\d+)?)\s*(mil|k)\b/gi;
  let m: RegExpExecArray | null;
  while ((m = shorthandRx.exec(segment)) !== null) {
    const numStr = m[1].replace(',', '.');
    const val = parseFloat(numStr);
    if (Number.isFinite(val) && val > 0) {
      const start = m.index;
      const end = m.index + m[0].length;
      if (!isOccupied(start, end)) {
        occupied.push([start, end]);
        found.push({ amount: Math.round(val * 1000), start, end, raw: m[0] });
      }
    }
  }

  // 2) Full formatted numbers like "$60.000", "65,000", "60000" (ignore date parts next to '/')
  const fullNumRx = /\$?\s*(\d{1,3}(?:[.,]\d{3})+|\d{4,7})\b/g;
  while ((m = fullNumRx.exec(segment)) !== null) {
    const start = m.index;
    const end = m.index + m[0].length;
    if (isOccupied(start, end)) continue;
    const prevChar = start > 0 ? segment[start - 1] : '';
    const nextChar = end < segment.length ? segment[end] : '';
    if (prevChar === '/' || nextChar === '/') continue;
    const digits = m[1].replace(/[.,]/g, '');
    const val = parseInt(digits, 10);
    if (Number.isFinite(val) && val >= 1000) {
      occupied.push([start, end]);
      found.push({ amount: val, start, end, raw: m[0] });
    }
  }

  // 3) Fallback 2-3 digit number (15..300) clearly acting as thousands when user writes "pepito 60 efectivo"
  if (found.length === 0) {
    const bareNumRx = /(?:^|\s)\$?\s*(\d{2,3})(?=\s|$)/g;
    while ((m = bareNumRx.exec(segment)) !== null) {
      const start = m.index;
      const end = m.index + m[0].length;
      if (isOccupied(start, end)) continue;
      const before = segment.slice(Math.max(0, start - 14), start).toLowerCase();
      const after = segment.slice(end, Math.min(segment.length, end + 16)).toLowerCase();
      // Do not convert day numbers ("vence 10", "dia 10") or debt hints ("falta 5")
      if (/(vence|dia|día|del|al|falta|faltan|debe)\s*$/.test(before)) continue;
      const hasMethodCue =
        /(efect|efvo|cash|transf|trf|mp|mercado|alias|pago|abono)/i.test(segment);
      const val = parseInt(m[1], 10);
      if (hasMethodCue && val >= 15 && val <= 350 && !/^\s*\//.test(after)) {
        occupied.push([start, end]);
        found.push({ amount: val * 1000, start, end, raw: m[0] });
      }
    }
  }

  return found.sort((a, b) => a.start - b.start);
}

function detectMethodNearPosition(segment: string, posEnd: number, fallbackIsTransfer: boolean): 'cash' | 'transfer' {
  const windowAfter = segment.slice(posEnd, Math.min(segment.length, posEnd + 24)).toLowerCase();
  const hasCashAfter = /\b(efectivo|efvo|efect|ef|cash|mano|billete)\b/.test(windowAfter);
  const hasTransferAfter = /\b(transferencia|transf|transfe|trf|mp|mercado\s*pago|mercadopago|alias|cbu|cvu|brubank|galicia|santander|bbva)\b/.test(
    windowAfter,
  );

  if (hasCashAfter && !hasTransferAfter) return 'cash';
  if (hasTransferAfter && !hasCashAfter) return 'transfer';

  const normalized = normalizeTextForMatch(segment);
  const hasAnyCash = /\b(efectivo|efvo|efect|ef|cash|mano|billete)\b/.test(normalized);
  const hasAnyTransfer = /\b(transferencia|transf|transfe|trf|mp|mercado\s*pago|mercadopago|alias|cbu|cvu|brubank|galicia|santander|bbva)\b/.test(
    normalized,
  );

  if (hasAnyCash && !hasAnyTransfer) return 'cash';
  if (hasAnyTransfer && !hasAnyCash) return 'transfer';
  return fallbackIsTransfer ? 'transfer' : 'cash';
}

function extractNoteHints(segment: string): string {
  const notes: string[] = [];
  const faltaMatch = segment.match(/\b(faltan?\s+\$?\d+(?:[.,]\d+)?(?:\s*(?:mil|k))?)/i);
  if (faltaMatch) notes.push(faltaMatch[1].trim());
  const debeMatch = segment.match(/\b(debe\s+\$?\d+(?:[.,]\d+)?(?:\s*(?:mil|k))?)/i);
  if (debeMatch) notes.push(debeMatch[1].trim());
  const viajeMatch = segment.match(/\b(viaje(?:\s+[a-záéíóúñ]+){0,3}|retoma|pospone|verano)\b/i);
  if (viajeMatch) notes.push(viajeMatch[1].trim());
  if (notes.length === 0) {
    const suspMatch = segment.match(/\b(?:suspende|suspendido)\s+([a-záéíóúñ0-9\s]{3,40})$/i);
    if (suspMatch) notes.push(suspMatch[1].trim());
  }
  return notes.join(' · ');
}

function extractNameCandidate(segment: string, amounts: DetectedAmount[]): string {
  // Remove amounts from the string, strip observations like "faltan 5mil", and filter payment stopwords
  let cleaned = segment;
  for (let i = amounts.length - 1; i >= 0; i -= 1) {
    cleaned = `${cleaned.slice(0, amounts[i].start)} ${cleaned.slice(amounts[i].end)}`;
  }
  cleaned = cleaned
    .replace(/\b(faltan?|debe)\s+\$?\d+(?:[.,]\d+)?(?:\s*(?:mil|k))?/gi, ' ')
    .replace(/\b(viaje(?:\s+[a-záéíóúñ]+){0,3}|retoma|pospone)\b/gi, ' ');

  const rawWords = normalizeTextForMatch(cleaned).split(' ').filter(Boolean);
  const nameWords: string[] = [];
  for (const w of rawWords) {
    if (PAYMENT_STOPWORDS.has(w)) {
      if (nameWords.length > 0) break;
      continue;
    }
    if (/^\d+$/.test(w)) continue;
    nameWords.push(w);
  }
  return nameWords.join(' ');
}

function findMatchingClients(
  extractedName: string,
  clients: ClientProfile[],
): { matchedDni: string | null; candidateDnis: string[]; confidence: 'exact' | 'partial' | 'none' } {
  const query = normalizeTextForMatch(extractedName);
  if (!query) {
    return { matchedDni: null, candidateDnis: [], confidence: 'none' };
  }

  const queryTokens = query.split(' ').filter(Boolean);
  const indexed = clients.map((c) => {
    const norm = normalizeTextForMatch(c.fullName);
    return { client: c, norm, tokens: norm.split(' ').filter(Boolean) };
  });

  // 1) Exact full name match
  const exact = indexed.find((item) => item.norm === query);
  if (exact) {
    return {
      matchedDni: exact.client.dni,
      candidateDnis: [exact.client.dni],
      confidence: 'exact',
    };
  }

  // 2) Scored partial / multi-token matching
  const scored = indexed
    .map((item) => {
      let score = 0;
      if (item.norm.startsWith(query)) score += 60;
      else if (item.norm.includes(query)) score += 40;

      let tokenHits = 0;
      for (const qt of queryTokens) {
        if (item.tokens.some((ct) => ct === qt)) {
          tokenHits += 1;
          score += 30;
        } else if (qt.length >= 3 && item.tokens.some((ct) => ct.startsWith(qt) || qt.startsWith(ct))) {
          tokenHits += 1;
          score += 18;
        }
      }

      // Bonus if ALL typed words matched tokens on this client
      if (queryTokens.length > 0 && tokenHits === queryTokens.length) {
        score += 35;
      }

      return { dni: item.client.dni, score, tokenHits };
    })
    .filter((x) => x.score >= 25 && x.tokenHits > 0)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) {
    return { matchedDni: null, candidateDnis: [], confidence: 'none' };
  }

  const best = scored[0];
  const topCandidates = scored.slice(0, 6).map((x) => x.dni);
  const isUniqueClear =
    scored.length === 1 || best.score - scored[1].score >= 20;

  return {
    matchedDni: best.dni,
    candidateDnis: topCandidates,
    confidence: isUniqueClear && queryTokens.length >= 2 && best.score >= 90 ? 'exact' : 'partial',
  };
}

export function parseWhatsAppPaymentMessages(
  rawText: string,
  clients: ClientProfile[],
  currentLedger?: MonthlyLedger | null,
): ParsedWhatsAppPaymentLine[] {
  const segments = splitSegmentLines(rawText);
  const parsed: ParsedWhatsAppPaymentLine[] = [];

  segments.forEach((segment, idx) => {
    const amounts = extractAmounts(segment);
    const norm = normalizeTextForMatch(segment);
    const isSuspende = /\b(suspende|suspendido|deja este mes|no viene)\b/.test(norm);
    const isExplicitDebe = /\bdebe\b/.test(norm) && amounts.length === 0;
    const notes = extractNoteHints(segment);

    // Filter out amounts that are actually inside "faltan 5mil" or "debe 5mil"
    const paymentAmounts = amounts.filter((amt) => {
      const before = segment.slice(Math.max(0, amt.start - 10), amt.start).toLowerCase();
      return !/\b(faltan?|debe)\s*$/.test(before);
    });

    let cashAmount = 0;
    let transferAmount = 0;

    if (paymentAmounts.length === 1) {
      const method = detectMethodNearPosition(segment, paymentAmounts[0].end, false);
      if (method === 'transfer') transferAmount = paymentAmounts[0].amount;
      else cashAmount = paymentAmounts[0].amount;
    } else if (paymentAmounts.length >= 2) {
      for (const amt of paymentAmounts) {
        const method = detectMethodNearPosition(segment, amt.end, false);
        if (method === 'transfer') transferAmount += amt.amount;
        else cashAmount += amt.amount;
      }
    }

    const totalPaid = cashAmount + transferAmount;
    const status: CashflowStatus = isSuspende
      ? 'SUSPENDE'
      : totalPaid > 0 || /\b(pago|abono|abona)\b/.test(norm)
      ? 'PAGO'
      : isExplicitDebe
      ? 'DEBE'
      : 'PENDIENTE';

    const extractedName = extractNameCandidate(segment, amounts);
    // Skip lines that appear to be casual chat greetings with no name/amount/status cues
    const hasRelevantSignal =
      totalPaid > 0 || isSuspende || isExplicitDebe || /\b(pago|abono|efect|transf|mp)\b/.test(norm);
    if (!hasRelevantSignal && !extractedName) return;
    if (!hasRelevantSignal) return;

    const match = findMatchingClients(extractedName, clients);
    const existingEntry = match.matchedDni ? currentLedger?.entries?.[match.matchedDni] : undefined;
    const alreadyPaidInLedger = Boolean(
      existingEntry &&
        (existingEntry.status === 'PAGO' ||
          (Number(existingEntry.cashAmount) || 0) + (Number(existingEntry.transferAmount) || 0) > 0),
    );

    parsed.push({
      id: `wp_${idx}_${Date.now().toString(36)}`,
      rawLine: segment,
      extractedName: extractedName || segment,
      matchedDni: match.matchedDni,
      candidateDnis: match.candidateDnis,
      matchConfidence: match.confidence,
      status,
      cashAmount,
      transferAmount,
      observations: notes,
      alreadyPaidInLedger,
      selected: Boolean(match.matchedDni),
    });
  });

  return parsed;
}
