import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, fetchDashboard } from '../src/services/api.js';
import { validateCardForm } from '../src/utils/cardValidation.js';
import {
  formatApr,
  formatCompactINR,
  formatDueCountdown,
  formatIsoDate,
  formatPaiseToINR,
  formatUtilization,
  paiseToRupeeInput,
  parseRupeesToPaise,
} from '../src/utils/formatters.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Frontend financial formatting utilities', () => {
  it('formats integer paise to Indian rupees accurately', () => {
    expect(formatPaiseToINR(13000000)).toBe('₹1,30,000');
    expect(formatPaiseToINR(20000000)).toBe('₹2,00,000');
    expect(formatPaiseToINR(650000)).toBe('₹6,500');
    expect(formatPaiseToINR(12550)).toBe('₹125.50');
    expect(formatPaiseToINR(100000, { forceDecimals: true })).toBe('₹1,000.00');
    expect(formatPaiseToINR(Number.NaN)).toBe('—');
  });

  it('formats compact Indian currency amounts for goal previews', () => {
    expect(formatCompactINR(100000000)).toBe('₹10 lakh');
    expect(formatCompactINR(1250000000)).toBe('₹1.25 crore');
    expect(formatCompactINR(7500000)).toBe('₹75,000');
  });

  it('parses rupee strings into exact integer paise without floating-point errors', () => {
    expect(parseRupeesToPaise('19.99')).toEqual({ ok: true, paise: 1999 });
    expect(parseRupeesToPaise('1.005').ok).toBe(false);
    expect(parseRupeesToPaise('1,00,000')).toEqual({ ok: true, paise: 10000000 });
    expect(parseRupeesToPaise('4250.5')).toEqual({ ok: true, paise: 425050 });
    expect(parseRupeesToPaise('0')).toEqual({ ok: true, paise: 0 });
    expect(parseRupeesToPaise('-50').ok).toBe(false);
    expect(parseRupeesToPaise('₹500').ok).toBe(false);
    expect(parseRupeesToPaise('abc').ok).toBe(false);
    expect(parseRupeesToPaise('').ok).toBe(false);
    expect(paiseToRupeeInput(425050)).toBe('4250.5');
  });

  it('formats percentages, APR, dates, and due countdowns', () => {
    expect(formatUtilization(65)).toBe('65%');
    expect(formatUtilization(63.6667)).toBe('63.7%');
    expect(formatUtilization(63.6667, { maxDecimals: 2 })).toBe('63.67%');
    expect(formatUtilization(null)).toBe('—');
    expect(formatApr(45)).toBe('45% p.a.');
    expect(formatIsoDate('2026-12-19')).toBe('19 Dec 2026');
    expect(formatDueCountdown(0)).toBe('Due today');
    expect(formatDueCountdown(1)).toBe('Due tomorrow');
    expect(formatDueCountdown(9)).toBe('Due in 9 days');
    expect(formatDueCountdown(-3)).toBe('3 days past due');
  });
});

describe('Credit card form validation', () => {
  const validValues = {
    cardName: 'Axis',
    creditLimit: '50,000',
    outstandingBalance: '55,000', // over-limit is allowed!
    minimumDue: '2500.50',
    overdueAmount: '1000.25',
    annualInterestRate: '36',
    dueDate: '2027-01-20',
  };

  it('accepts valid over-limit card values and emits exact integer paise', () => {
    const result = validateCardForm(validValues);
    expect(result.valid).toBe(true);
    expect(result.payload).toEqual({
      cardName: 'Axis',
      creditLimit: 5000000,
      outstandingBalance: 5500000,
      minimumDue: 250050,
      overdueAmount: 100025,
      annualInterestRate: 36,
      dueDate: '2027-01-20',
    });
  });

  it('rejects invalid name, non-positive limit, obligation hierarchy, APR, and calendar date', () => {
    const invalid = validateCardForm({
      cardName: '  ',
      creditLimit: '0',
      outstandingBalance: '1000',
      minimumDue: '2000',
      overdueAmount: '2500',
      annualInterestRate: '120',
      dueDate: '2026-02-30',
    });

    expect(invalid.valid).toBe(false);
    expect(invalid.fieldErrors.cardName).toBeDefined();
    expect(invalid.fieldErrors.creditLimit).toBeDefined();
    expect(invalid.fieldErrors.minimumDue).toBeDefined();
    expect(invalid.fieldErrors.overdueAmount).toBeDefined();
    expect(invalid.fieldErrors.annualInterestRate).toBeDefined();
    expect(invalid.fieldErrors.dueDate).toBeDefined();
  });
});

describe('Centralized API client error handling', () => {
  it('throws structured ApiError for backend JSON error payloads', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 409,
        statusText: 'Conflict',
        headers: { get: () => 'application/json; charset=utf-8' },
        json: async () => ({
          error: {
            code: 'CARD_HAS_BALANCE',
            message: 'Cannot archive while balance remains.',
            details: ['Pay down balance first.'],
          },
        }),
      })
    );

    await expect(fetchDashboard()).rejects.toMatchObject({
      name: 'ApiError',
      status: 409,
      code: 'CARD_HAS_BALANCE',
      message: 'Cannot archive while balance remains.',
      details: ['Pay down balance first.'],
    });
  });

  it('throws friendly NETWORK_ERROR when fetch rejects', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(fetchDashboard()).rejects.toBeInstanceOf(ApiError);
    await expect(fetchDashboard()).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  });

  it('throws INVALID_RESPONSE when 200 response is not JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        headers: { get: () => 'text/html' },
      })
    );
    await expect(fetchDashboard()).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });
});
