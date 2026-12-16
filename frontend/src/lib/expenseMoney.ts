const IN_GROUPING = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
});

/**
 * Parse a rupee decimal string (up to 2 decimal places, no floats) into integer paise.
 * Returns null when the input is empty or invalid.
 */
export function parseRupeesToPaise(
  raw: string,
  options?: { allowZero?: boolean }
): number | null {
  const trimmed = raw.trim().replace(/,/g, '');
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(trimmed)) {
    return null;
  }
  const [wholePart = '0', fracPart = ''] = trimmed.split('.');
  const whole = Number.parseInt(wholePart, 10);
  const paise = whole * 100 + Number.parseInt(fracPart.padEnd(2, '0'), 10);
  if (!Number.isSafeInteger(paise)) {
    return null;
  }
  if (!options?.allowZero && paise <= 0) {
    return null;
  }
  return paise;
}

/**
 * Format integer paise into plain numeric rupee input string ("1234.50" or "100").
 */
export function paiseToInputString(paise: number): string {
  if (!Number.isSafeInteger(paise) || paise < 0) {
    return '';
  }
  const whole = Math.floor(paise / 100);
  const rem = paise % 100;
  return rem === 0 ? String(whole) : `${whole}.${String(rem).padStart(2, '0')}`;
}

/**
 * Format integer paise compactly without decimals when whole rupees, else 2 decimals.
 */
export function formatCompactINR(paise: number): string {
  if (!Number.isSafeInteger(paise)) {
    return '₹0.00';
  }
  const sign = paise < 0 ? '-' : '';
  const abs = Math.abs(paise);
  const whole = Math.floor(abs / 100);
  const rem = abs % 100;
  return `${sign}₹${IN_GROUPING.format(whole)}.${String(rem).padStart(2, '0')}`;
}

/**
 * Parse percentage string (0.01..100.00) strictly via string math into basis points (100% == 10000).
 */
export function parsePercentToBasisPoints(
  raw: string,
  options?: { allowZero?: boolean }
): number | null {
  const trimmed = raw.trim();
  if (!/^\d{1,3}(?:\.\d{1,2})?$/.test(trimmed)) {
    return null;
  }
  const [wholePart = '0', fracPart = ''] = trimmed.split('.');
  const bp =
    Number.parseInt(wholePart, 10) * 100 + Number.parseInt(fracPart.padEnd(2, '0'), 10);
  if (!Number.isSafeInteger(bp) || bp > 10_000) {
    return null;
  }
  if (!options?.allowZero && bp <= 0) {
    return null;
  }
  return bp;
}

export function basisPointsToInputString(bp: number): string {
  if (!Number.isSafeInteger(bp) || bp < 0) {
    return '';
  }
  const whole = Math.floor(bp / 100);
  const rem = bp % 100;
  return rem === 0 ? String(whole) : `${whole}.${String(rem).padStart(2, '0')}`;
}

/**
 * Distribute integer paise proportionally using exact BigInt division and largest remainder,
 * mirroring backend/app/core/money.py deterministically.
 */
export function distributeByWeightsPaise(
  totalPaise: number,
  weights: ReadonlyArray<{ userId: string; weight: number }>
): Record<string, number> {
  if (!Number.isSafeInteger(totalPaise) || totalPaise <= 0) {
    return {};
  }
  const positive = weights.filter(
    (item) => Number.isSafeInteger(item.weight) && item.weight > 0
  );
  if (positive.length === 0) {
    return {};
  }

  let weightSum = 0n;
  for (const item of positive) {
    weightSum += BigInt(item.weight);
  }
  const totalBig = BigInt(totalPaise);

  const allocations = positive.map((item, idx) => {
    const numerator = totalBig * BigInt(item.weight);
    const base = Number(numerator / weightSum);
    const remainder = numerator % weightSum;
    return { userId: item.userId, base, remainder, idx };
  });

  const allocatedBase = allocations.reduce((acc, item) => acc + item.base, 0);
  const leftover = totalPaise - allocatedBase;
  const ranked = [...allocations].sort((a, b) => {
    if (a.remainder !== b.remainder) {
      return b.remainder > a.remainder ? 1 : -1;
    }
    return a.idx - b.idx;
  });

  const extras = new Set(ranked.slice(0, leftover).map((item) => item.userId));
  const result: Record<string, number> = {};
  for (const item of allocations) {
    result[item.userId] = item.base + (extras.has(item.userId) ? 1 : 0);
  }
  return result;
}

export function computeEqualSplitPreview(
  totalPaise: number,
  userIds: ReadonlyArray<string>
): Record<string, number> {
  return distributeByWeightsPaise(
    totalPaise,
    userIds.map((userId) => ({ userId, weight: 1 }))
  );
}

/**
 * Format UTC ISO string into HTML datetime-local input value in IST (Asia/Kolkata).
 */
export function utcIsoToIstInputValue(utcIso?: string): string {
  const date = utcIso ? new Date(utcIso) : new Date();
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(safeDate);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = map.hour === '24' ? '00' : (map.hour ?? '12');
  return `${map.year}-${map.month}-${map.day}T${hour}:${map.minute}`;
}

/**
 * Convert an IST datetime-local value (YYYY-MM-DDTHH:mm) cleanly into UTC ISO string.
 */
export function istInputValueToUtcIso(istLocalValue: string): string {
  const candidate = new Date(`${istLocalValue}:00+05:30`);
  if (Number.isNaN(candidate.getTime())) {
    return new Date().toISOString();
  }
  return candidate.toISOString();
}
