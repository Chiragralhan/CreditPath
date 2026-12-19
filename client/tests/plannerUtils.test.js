import { describe, expect, it } from 'vitest';
import {
  buildBudgetShortcuts,
  canSaveSimulatedPlan,
  computePercentagePointReduction,
  computePlanCompletionPercent,
  computeSliderConfig,
  formatStrategyLabel,
  getActionStatusMeta,
  getPlanStatusMeta,
  isLatestRequest,
  STRATEGY_ORDER,
  validateBudgetInput,
} from '../src/utils/plannerUtils.js';

describe('Repayment Planner helper utilities', () => {
  it('exposes all three backend strategy IDs in display order', () => {
    expect(STRATEGY_ORDER).toEqual([
      'credit_health_first',
      'balanced',
      'interest_savings_first',
    ]);
    expect(formatStrategyLabel('credit_health_first')).toBe('Credit Health First');
    expect(formatStrategyLabel('balanced')).toBe('Balanced');
    expect(formatStrategyLabel('interest_savings_first')).toBe('Interest Savings First');
  });

  it('validates budget strings into exact integer paise', () => {
    expect(validateBudgetInput('25,000')).toEqual({ ok: true, paise: 2500000 });
    expect(validateBudgetInput('0')).toEqual({ ok: true, paise: 0 });
    expect(validateBudgetInput('4250.75')).toEqual({ ok: true, paise: 425075 });
    expect(validateBudgetInput('-100').ok).toBe(false);
    expect(validateBudgetInput('10.123').ok).toBe(false);
    expect(validateBudgetInput('abc').ok).toBe(false);
  });

  it('computes adaptive slider config and deduplicated quick shortcuts', () => {
    const slider = computeSliderConfig(2500000, 13000000);
    expect(slider.min).toBe(0);
    expect(slider.max).toBe(13000000);
    expect(slider.step).toBe(100000);

    const shortcuts = buildBudgetShortcuts({
      savedBudgetPaise: 2500000,
      totalRequiredPaise: 650000,
      totalOutstandingPaise: 13000000,
    });
    expect(shortcuts.length).toBeGreaterThanOrEqual(3);
    expect(new Set(shortcuts.map((s) => s.paise)).size).toBe(shortcuts.length);
  });

  it('calculates percentage-point reduction accurately', () => {
    expect(computePercentagePointReduction(65, 52.5)).toBe(12.5);
    expect(computePercentagePointReduction(90, 63.6667)).toBe(26.33);
    expect(computePercentagePointReduction(null, 50)).toBeNull();
  });

  it('guards against stale out-of-order simulation responses', () => {
    expect(isLatestRequest(3, 3)).toBe(true);
    expect(isLatestRequest(2, 3)).toBe(false);
  });

  it('enforces save-button eligibility rules including shortfall acknowledgement', () => {
    const baseSim = { portfolioVersion: 'abc123' };
    const normalPlan = {
      insufficientBudget: false,
      recommendations: [{ totalRecommendedRepayment: 100000 }],
    };

    expect(
      canSaveSimulatedPlan({
        simulation: baseSim,
        selectedPlan: normalPlan,
        isSimulating: false,
        simulationError: null,
        isSaving: false,
        budgetError: null,
        shortfallAcknowledged: false,
      })
    ).toEqual({ allowed: true, reason: 'ready' });

    // Disabled while recalculating or errored
    expect(
      canSaveSimulatedPlan({
        simulation: baseSim,
        selectedPlan: normalPlan,
        isSimulating: true,
        simulationError: null,
        isSaving: false,
        budgetError: null,
        shortfallAcknowledged: false,
      }).allowed
    ).toBe(false);

    // Zero actionable recommendations blocked
    expect(
      canSaveSimulatedPlan({
        simulation: baseSim,
        selectedPlan: {
          insufficientBudget: true,
          recommendations: [{ totalRecommendedRepayment: 0 }],
        },
        isSimulating: false,
        simulationError: null,
        isSaving: false,
        budgetError: null,
        shortfallAcknowledged: true,
      })
    ).toEqual({ allowed: false, reason: 'no_actions' });

    // Insufficient budget requires explicit acknowledgement
    const shortfallPlan = {
      insufficientBudget: true,
      recommendations: [{ totalRecommendedRepayment: 400000 }],
    };
    expect(
      canSaveSimulatedPlan({
        simulation: baseSim,
        selectedPlan: shortfallPlan,
        isSimulating: false,
        simulationError: null,
        isSaving: false,
        budgetError: null,
        shortfallAcknowledged: false,
      })
    ).toEqual({ allowed: false, reason: 'acknowledge_shortfall' });

    expect(
      canSaveSimulatedPlan({
        simulation: baseSim,
        selectedPlan: shortfallPlan,
        isSimulating: false,
        simulationError: null,
        isSaving: false,
        budgetError: null,
        shortfallAcknowledged: true,
      })
    ).toEqual({ allowed: true, reason: 'ready' });
  });

  it('computes recorded completion ratio and maps plan/action status labels', () => {
    expect(computePlanCompletionPercent(0, 2500000)).toBe(0);
    expect(computePlanCompletionPercent(1250000, 2500000)).toBe(50);
    expect(computePlanCompletionPercent(2500000, 2500000)).toBe(100);
    expect(computePlanCompletionPercent(100, 0)).toBe(0);

    expect(getPlanStatusMeta('active').label).toBe('Active');
    expect(getPlanStatusMeta('completed').label).toBe('Completed');
    expect(getPlanStatusMeta('superseded').label).toBe('Replaced');
    expect(getPlanStatusMeta('cancelled').label).toBe('Cancelled');

    expect(getActionStatusMeta({ status: 'completed' }).label).toBe('Completed');
    expect(getActionStatusMeta({ status: 'pending', isStale: false }).label).toBe('Pending');
    expect(getActionStatusMeta({ status: 'pending', isStale: true }).label).toBe('Stale');
    expect(getActionStatusMeta({ status: 'skipped' }).label).toBe('Cancelled');
  });
});
