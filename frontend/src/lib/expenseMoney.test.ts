import { describe, expect, it } from 'vitest';
import {
  basisPointsToInputString,
  computeEqualSplitPreview,
  distributeByWeightsPaise,
  istInputValueToUtcIso,
  paiseToInputString,
  parsePercentToBasisPoints,
  parseRupeesToPaise,
  utcIsoToIstInputValue,
} from './expenseMoney';

describe('expenseMoney integer paise helpers', () => {
  it('parses valid rupee strings to exact paise without floating point drift', () => {
    expect(parseRupeesToPaise('100')).toBe(10000);
    expect(parseRupeesToPaise('19.99')).toBe(1999);
    expect(parseRupeesToPaise('1,234.5')).toBe(123450);
    expect(parseRupeesToPaise('0', { allowZero: true })).toBe(0);
    expect(parseRupeesToPaise('0')).toBeNull();
    expect(parseRupeesToPaise('12.345')).toBeNull();
    expect(parseRupeesToPaise('-5')).toBeNull();
    expect(paiseToInputString(1999)).toBe('19.99');
    expect(paiseToInputString(5000)).toBe('50');
  });

  it('parses percentages cleanly to basis points and distributes largest remainder fairly', () => {
    expect(parsePercentToBasisPoints('33.33')).toBe(3333);
    expect(parsePercentToBasisPoints('100')).toBe(10000);
    expect(parsePercentToBasisPoints('100.01')).toBeNull();
    expect(basisPointsToInputString(3333)).toBe('33.33');
    expect(basisPointsToInputString(5000)).toBe('50');

    expect(computeEqualSplitPreview(10000, ['u1', 'u2', 'u3'])).toEqual({
      u1: 3334,
      u2: 3333,
      u3: 3333,
    });

    expect(
      distributeByWeightsPaise(1000, [
        { userId: 'a', weight: 3 },
        { userId: 'b', weight: 2 },
        { userId: 'c', weight: 1 },
      ])
    ).toEqual({
      a: 500,
      b: 333,
      c: 167,
    });
  });

  it('roundtrips IST datetime inputs to UTC ISO strings cleanly', () => {
    const utcIso = istInputValueToUtcIso('2026-12-09T14:30');
    expect(utcIso).toBe('2026-12-09T09:00:00.000Z');
    expect(utcIsoToIstInputValue(utcIso)).toBe('2026-12-09T14:30');
  });
});
