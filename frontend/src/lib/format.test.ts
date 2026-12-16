import { describe, expect, it } from 'vitest';
import {
  buildUpiDeepLink,
  formatINR,
  formatISTDateTime,
  paiseToUpiAmount,
} from './format';

describe('format helpers', () => {
  it('formats INR amounts with exact en-IN digit grouping and signs', () => {
    expect(formatINR(0)).toBe('₹0.00');
    expect(formatINR(12345650)).toBe('₹1,23,456.50');
    expect(formatINR(-25075)).toBe('-₹250.75');
    expect(formatINR(50000, { showPlus: true })).toBe('+₹500.00');
  });

  it('builds NPCI-compatible upi://pay deep links cleanly from integer paise', () => {
    expect(paiseToUpiAmount(1050)).toBe('10.50');
    const url = buildUpiDeepLink({
      payeeVpa: 'aarav@okaxis',
      payeeName: 'Aarav Mehta',
      amountPaise: 12350,
      note: 'Goa Trip Settle',
    });
    expect(url.startsWith('upi://pay?')).toBe(true);
    expect(url).toContain('pa=aarav%40okaxis');
    expect(url).toContain('am=123.50');
    expect(url).toContain('cu=INR');
  });

  it('formats UTC timestamps explicitly in IST', () => {
    const formatted = formatISTDateTime('2026-12-09T09:00:00Z');
    expect(formatted).toContain('IST');
    expect(formatted).toContain('02:30 PM');
  });
});
