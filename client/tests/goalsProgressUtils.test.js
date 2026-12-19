import { describe, expect, it } from 'vitest';
import {
  computeSnapshotDeltas,
  deriveFinancialMilestones,
  formatTimeRemaining,
  getGoalFeasibilityMeta,
  sortSnapshotsChronologically,
  summarizeLoanComparison,
  validateGoalForm,
  validateLoanSimulationForm,
} from '../src/utils/goalsProgressUtils.js';

describe('Borrowing Goal & Loan Simulation utilities', () => {
  it('validates goal form and converts loan amount into exact integer paise', () => {
    const valid = validateGoalForm({
      goalType: 'car_loan',
      targetLoanAmount: '10,00,000',
      targetDate: '2027-06-19',
      targetUtilization: '30',
      loanTenureMonths: '60',
    });
    expect(valid.valid).toBe(true);
    expect(valid.payload).toEqual({
      goalType: 'car_loan',
      targetLoanAmount: 100000000,
      targetDate: '2027-06-19',
      targetUtilization: 30,
      loanTenureMonths: 60,
    });

    const invalid = validateGoalForm({
      goalType: 'crypto_loan',
      targetLoanAmount: '0',
      targetDate: '2026-02-30',
      targetUtilization: '0',
      loanTenureMonths: '500',
    });
    expect(invalid.valid).toBe(false);
    expect(invalid.fieldErrors.goalType).toBeDefined();
    expect(invalid.fieldErrors.targetLoanAmount).toBeDefined();
    expect(invalid.fieldErrors.targetDate).toBeDefined();
    expect(invalid.fieldErrors.targetUtilization).toBeDefined();
    expect(invalid.fieldErrors.loanTenureMonths).toBeDefined();
  });

  it('validates loan simulation inputs including zero-interest rates', () => {
    const validZero = validateLoanSimulationForm({
      principal: '1,20,000',
      tenureMonths: '12',
      firstAnnualInterestRate: '12',
      secondAnnualInterestRate: '0',
    });
    expect(validZero.valid).toBe(true);
    expect(validZero.payload.secondAnnualInterestRate).toBe(0);

    const invalid = validateLoanSimulationForm({
      principal: '-5000',
      tenureMonths: '0',
      firstAnnualInterestRate: '120',
      secondAnnualInterestRate: '-1',
    });
    expect(invalid.valid).toBe(false);
    expect(Object.keys(invalid.fieldErrors)).toHaveLength(4);
  });

  it('summarizes lower, reversed, and equal hypothetical loan rate comparisons neutrally', () => {
    const bCheaper = summarizeLoanComparison({
      firstScenario: { annualInterestRate: 12 },
      secondScenario: { annualInterestRate: 9 },
      difference: { monthlyEmiDifference: 148609, totalInterestDifference: 8916540 },
    });
    expect(bCheaper.winner).toBe('second');
    expect(bCheaper.headline).toContain('Scenario B');

    const aCheaper = summarizeLoanComparison({
      firstScenario: { annualInterestRate: 8.5 },
      secondScenario: { annualInterestRate: 11 },
      difference: { monthlyEmiDifference: -120000, totalInterestDifference: -7200000 },
    });
    expect(aCheaper.winner).toBe('first');
    expect(aCheaper.headline).toContain('Scenario A');

    const equal = summarizeLoanComparison({
      firstScenario: { annualInterestRate: 10 },
      secondScenario: { annualInterestRate: 10 },
      difference: { monthlyEmiDifference: 0, totalInterestDifference: 0 },
    });
    expect(equal.winner).toBe('equal');
    expect(equal.absInterestDifference).toBe(0);
  });

  it('maps goal feasibility states honestly without approval claims', () => {
    expect(getGoalFeasibilityMeta({ hasActiveCards: false }).key).toBe('no_cards');
    expect(getGoalFeasibilityMeta({ hasActiveCards: true, isTargetAchieved: true }).key).toBe('achieved');
    expect(getGoalFeasibilityMeta({ hasActiveCards: true, isTargetAchieved: false, isExpired: true }).key).toBe('expired');
    expect(getGoalFeasibilityMeta({ hasActiveCards: true, isTargetAchieved: false, isExpired: false, estimatedMonthsToTarget: null }).key).toBe('no_budget');
    expect(getGoalFeasibilityMeta({ hasActiveCards: true, isTargetAchieved: false, isExpired: false, estimatedMonthsToTarget: 8, monthlyRepaymentBudget: 1000000, budgetAppearsSufficientForTargetDate: false }).key).toBe('tight_timeframe');
    expect(getGoalFeasibilityMeta({ hasActiveCards: true, isTargetAchieved: false, isExpired: false, estimatedMonthsToTarget: 3, monthlyRepaymentBudget: 2500000, budgetAppearsSufficientForTargetDate: true }).key).toBe('within_timeframe');

    expect(formatTimeRemaining(-5)).toBe('5 days past target date');
    expect(formatTimeRemaining(0)).toBe('Today');
    expect(formatTimeRemaining(182)).toContain('6 months left');
  });
});

describe('Progress snapshot & milestone utilities', () => {
  it('orders snapshots chronologically and handles empty, single, and net-increase cases', () => {
    expect(computeSnapshotDeltas([]).hasHistory).toBe(false);

    const single = computeSnapshotDeltas([
      { id: 1, recordedAt: '2026-12-19T10:00:00Z', totalOutstanding: 13000000, overallUtilization: 65 },
    ]);
    expect(single.hasHistory).toBe(true);
    expect(single.hasChange).toBe(false);

    const unordered = [
      { id: 3, recordedAt: '2026-12-20T10:00:00Z', totalOutstanding: 10500000, overallUtilization: 52.5 },
      { id: 1, recordedAt: '2026-12-19T10:00:00Z', totalOutstanding: 13000000, overallUtilization: 65 },
      { id: 2, recordedAt: '2026-12-19T12:00:00Z', totalOutstanding: 14000000, overallUtilization: 70 },
    ];
    expect(sortSnapshotsChronologically(unordered).map((s) => s.id)).toEqual([1, 2, 3]);

    const multi = computeSnapshotDeltas(unordered);
    expect(multi.hasChange).toBe(true);
    expect(multi.netBalanceChange).toBe(-2500000);
    expect(multi.netUtilizationChangePoints).toBe(-12.5);
  });

  it('derives milestones strictly from persisted plans, actions, and goal state', () => {
    const empty = deriveFinancialMilestones({
      savedPlans: [],
      completedActions: [],
      activeGoal: { targetUtilization: 30, progress: { isTargetAchieved: false } },
    });
    expect(empty.every((m) => !m.achieved)).toBe(true);

    const progressed = deriveFinancialMilestones({
      savedPlans: [{ id: 1, status: 'completed', createdAt: '2026-12-19T10:00:00Z' }],
      completedActions: [{ id: 1, completedAt: '2026-12-19T11:00:00Z' }],
      activeGoal: { targetUtilization: 30, progress: { isTargetAchieved: true } },
    });
    expect(progressed.every((m) => m.achieved)).toBe(true);
  });
});
