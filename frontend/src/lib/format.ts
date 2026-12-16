const IN_INTEGER_FORMATTER = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 0,
});

const IST_DATE_TIME_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
});

/**
 * Formats integer paise into Indian digit-grouped Rupees ("₹1,23,456.50")
 * without using floating-point division on currency values.
 */
export function formatINR(paise: number, options?: { showPlus?: boolean }): string {
  if (!Number.isSafeInteger(paise)) {
    throw new RangeError(`Expected safe integer paise, received: ${paise}`);
  }
  const isNegative = paise < 0;
  const abs = Math.abs(paise);
  const whole = Math.floor(abs / 100);
  const rem = abs % 100;
  const formattedAbs = `₹${IN_INTEGER_FORMATTER.format(whole)}.${String(rem).padStart(2, '0')}`;

  if (isNegative) return `-${formattedAbs}`;
  if (options?.showPlus && paise > 0) return `+${formattedAbs}`;
  return formattedAbs;
}

export function paiseToUpiAmount(paise: number): string {
  if (!Number.isSafeInteger(paise) || paise <= 0) {
    throw new RangeError(`UPI amount must be positive integer paise, received: ${paise}`);
  }
  const whole = Math.floor(paise / 100);
  const rem = paise % 100;
  return `${whole}.${String(rem).padStart(2, '0')}`;
}

export function buildUpiDeepLink(params: {
  payeeVpa: string;
  payeeName: string;
  amountPaise: number;
  note: string;
}): string {
  const query = new URLSearchParams({
    pa: params.payeeVpa,
    pn: params.payeeName,
    am: paiseToUpiAmount(params.amountPaise),
    cu: 'INR',
    tn: params.note,
  });
  return `upi://pay?${query.toString()}`;
}

export function formatISTDateTime(utcIso: string): string {
  const date = new Date(utcIso);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`Invalid UTC ISO timestamp: ${utcIso}`);
  }
  return `${IST_DATE_TIME_FORMATTER.format(date)
    .replace(/\bam\b/i, 'AM')
    .replace(/\bpm\b/i, 'PM')} IST`;
}

export function makeIdempotencyKey(prefix = 'req'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
