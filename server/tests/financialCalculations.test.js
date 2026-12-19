import { describe, expect, it } from 'vitest';
import { ValidationError } from '../src/utils/errors.js';
import {
  calculateAvailableCredit,
  calculateHighestIndividualUtilization,
  calculateIndividualUtilization,
  calculateMonthlyInterestSavings,
  calculateMonthlyInterestSavingsExact,
  calculateOverallUtilization,
  calculateRequiredObligations,
  calculateTotalCreditLimit,
  calculateTotalOutstanding,
  compareUtilizationExact,
  isValidIsoCalendarDate,
  reconcileMonthlyInterestSavings,
} from '../src/utils/financialCalculations.js';

describe('financialCalculations utilities', () => {
  it('validates ISO calendar dates strictly including leap years', () => {
    expect(isValidIsoCalendarDate('2026-12-19')).toBe(true);
    expect(isValidIsoCalendarDate('2024-02-29')).toBe(true);
    expect(isValidIsoCalendarDate('2025-02-29')).toBe(false);
    expect(isValidIsoCalendarDate('2026-02-30')).toBe(false);
    expect(isValidIsoCalendarDate('2026-13-01')).toBe(false);
    expect(isValidIsoCalendarDate('2026-00-10')).toBe(false);
    expect(isValidIsoCalendarDate('19-12-2026')).toBe(false);
    expect(isValidIsoCalendarDate(null)).toBe(false);
  });

  it('computes individual and over-limit utilization accurately', () => {
    expect(calculateIndividualUtilization(8500000, 10000000)).toBe(85);
    expect(calculateIndividualUtilization(0, 5000000)).toBe(0);
    expect(calculateIndividualUtilization(6000000, 5000000)).toBe(120);
    expect(() => calculateIndividualUtilization(100, 0)).toThrow(ValidationError);
    expect(() => calculateIndividualUtilization(-1, 5000000)).toThrow(ValidationError);
  });

  it('computes overall utilization by summing balances and limits (never averaging)', () => {
    // Card 1: 45k / 50k = 90%, Card 2: 40k / 100k = 40%
    // Average would be 65%, true overall is 85k / 150k = 56.666...%
    expect(calculateOverallUtilization(8500000, 15000000)).toBeCloseTo((85 / 150) * 100, 8);
    expect(calculateOverallUtilization(0, 0)).toBeNull();
  });

  it('computes portfolio totals, available credit, and highest individual utilization', () => {
    const cards = [
      { id: 1, creditLimit: 10000000, outstandingBalance: 8500000, minimumDue: 425000, overdueAmount: 0 },
      { id: 2, creditLimit: 5000000, outstandingBalance: 3500000, minimumDue: 175000, overdueAmount: 0 },
      { id: 3, creditLimit: 5000000, outstandingBalance: 1000000, minimumDue: 50000, overdueAmount: 0 },
    ];
    expect(calculateTotalOutstanding(cards)).toBe(13000000);
    expect(calculateTotalCreditLimit(cards)).toBe(20000000);
    expect(calculateAvailableCredit(20000000, 13000000)).toBe(7000000);
    expect(calculateAvailableCredit(5000000, 6500000)).toBe(0);
    expect(calculateHighestIndividualUtilization(cards)).toBe(85);
    expect(calculateHighestIndividualUtilization([])).toBeNull();
  });

  it('computes required obligations without double-counting overdue amounts', () => {
    const result = calculateRequiredObligations([
      { id: 1, minimumDue: 500000, overdueAmount: 200000 },
      { id: 2, minimumDue: 300000, overdueAmount: 100000 },
    ]);
    expect(result.totalRequired).toBe(800000);
    expect(result.totalOverdue).toBe(300000);
    expect(result.totalRemainingMinimum).toBe(500000);
  });

  it('compares rational utilizations exactly via BigInt cross-multiplication', () => {
    // 1/3 vs 333333333/1000000000
    expect(compareUtilizationExact(1, 3, 333333333, 1000000000)).toBe(1);
    expect(compareUtilizationExact(50, 100, 1, 2)).toBe(0);
    expect(compareUtilizationExact(10, 50, 30, 100)).toBe(-1);
  });

  it('calculates and reconciles simplified monthly interest savings', () => {
    // ₹20,000 @ 30% APR => ₹500 (50000 paise)
    expect(calculateMonthlyInterestSavingsExact(2000000, 30)).toBe(50000);
    expect(calculateMonthlyInterestSavings(2000000, 30)).toBe(50000);

    // Reconciliation check for fractional paise (Rahul CHF example)
    const reconciled = reconcileMonthlyInterestSavings([
      { cardId: 1, dueDate: '2026-12-28', repaymentPaise: 2133333, annualInterestRate: 42 },
      { cardId: 2, dueDate: '2027-01-02', repaymentPaise: 316667, annualInterestRate: 36 },
      { cardId: 3, dueDate: '2027-01-08', repaymentPaise: 50000, annualInterestRate: 40 },
    ]);

    const perCardSum =
      reconciled.byCardId.get(1) + reconciled.byCardId.get(2) + reconciled.byCardId.get(3);
    expect(reconciled.totalSavings).toBe(85833);
    expect(perCardSum).toBe(reconciled.totalSavings);
  });
});
