import { formatPaiseToINR, parseRupeesToPaise } from './formatters.js';

export const STRATEGY_ORDER = Object.freeze([
  'credit_health_first',
  'balanced',
  'interest_savings_first',
]);

export const STRATEGY_META = Object.freeze({
  credit_health_first: {
    id: 'credit_health_first',
    name: 'Credit Health First',
    shortName: 'Credit Health',
    description: 'Prioritizes reducing the highest individual credit card utilization.',
    primaryMetric: 'highest_utilization',
    tradeoff: 'Lowers peak single-card utilization; may save less monthly interest.',
  },
  balanced: {
    id: 'balanced',
    name: 'Balanced',
    shortName: 'Balanced',
    description: 'Splits discretionary repayments between utilization reduction and interest savings.',
    primaryMetric: 'both',
    tradeoff: 'Balances peak utilization reduction and estimated interest savings.',
  },
  interest_savings_first: {
    id: 'interest_savings_first',
    name: 'Interest Savings First',
    shortName: 'Interest Savings',
    description: 'Prioritizes paying down balances with the highest annual interest rates.',
    primaryMetric: 'interest_savings',
    tradeoff: 'Maximizes estimated monthly interest savings; leaves high-util lower-APR cards higher.',
  },
});

export function formatStrategyLabel(strategyId) {
  return STRATEGY_META[strategyId]?.name ?? 'Repayment strategy';
}

export function validateBudgetInput(rawValue) {
  return parseRupeesToPaise(rawValue);
}

/**
 * Computes practical slider bounds and step increments adapted to the user's
 * outstanding balance and default monthly budget.
 */
export function computeSliderConfig(defaultBudgetPaise = 0, totalOutstandingPaise = 0) {
  const baselineMax = Math.max(
    5000000, // ₹50,000 minimum visual ceiling
    defaultBudgetPaise * 2,
    totalOutstandingPaise
  );
  // Step ₹500 for smaller portfolios, ₹1,000 for larger portfolios
  const step = baselineMax >= 10000000 ? 100000 : 50000;
  const max = Math.ceil(baselineMax / step) * step;

  return {
    min: 0,
    max,
    step,
  };
}

/**
 * Builds deduplicated quick budget shortcut buttons from live financial context.
 */
export function buildBudgetShortcuts({
  savedBudgetPaise = 0,
  totalRequiredPaise = 0,
  totalOutstandingPaise = 0,
}) {
  const candidates = [];

  if (totalRequiredPaise > 0 && totalRequiredPaise < totalOutstandingPaise) {
    candidates.push({
      id: 'required_only',
      label: `Minimum dues (${formatPaiseToINR(totalRequiredPaise)})`,
      paise: totalRequiredPaise,
    });
  }

  if (savedBudgetPaise > 0) {
    candidates.push({
      id: 'saved_budget',
      label: `Saved (${formatPaiseToINR(savedBudgetPaise)})`,
      paise: savedBudgetPaise,
    });
  }

  const plusTenK = savedBudgetPaise + 1000000;
  if (totalOutstandingPaise > 0 && plusTenK < totalOutstandingPaise) {
    candidates.push({
      id: 'stretch',
      label: formatPaiseToINR(plusTenK),
      paise: plusTenK,
    });
  }

  const halfBalance = Math.round(totalOutstandingPaise / 2 / 50000) * 50000;
  if (halfBalance > 0 && halfBalance < totalOutstandingPaise) {
    candidates.push({
      id: 'half_balance',
      label: `50% (${formatPaiseToINR(halfBalance)})`,
      paise: halfBalance,
    });
  }

  if (totalOutstandingPaise > 0) {
    candidates.push({
      id: 'pay_all',
      label: `Full balance (${formatPaiseToINR(totalOutstandingPaise)})`,
      paise: totalOutstandingPaise,
    });
  }

  const seen = new Set();
  return candidates.filter((item) => {
    if (seen.has(item.paise)) return false;
    seen.add(item.paise);
    return true;
  }).slice(0, 4);
}

/**
 * Computes percentage-point reduction (currentPct - projectedPct), never
 * confusing it with relative percentage change or credit score points.
 */
export function computePercentagePointReduction(currentPct, projectedPct) {
  if (
    typeof currentPct !== 'number' ||
    !Number.isFinite(currentPct) ||
    typeof projectedPct !== 'number' ||
    !Number.isFinite(projectedPct)
  ) {
    return null;
  }
  return Number((currentPct - projectedPct).toFixed(2));
}

export function canSaveSimulatedPlan({
  simulation,
  selectedPlan,
  isSimulating,
  simulationError,
  isSaving,
  budgetError,
  shortfallAcknowledged,
}) {
  if (isSaving || isSimulating || Boolean(simulationError) || Boolean(budgetError)) {
    return { allowed: false, reason: 'waiting' };
  }
  if (!simulation || !selectedPlan || !simulation.portfolioVersion) {
    return { allowed: false, reason: 'no_simulation' };
  }
  const actionableCount = (selectedPlan.recommendations ?? []).filter(
    (rec) => rec.totalRecommendedRepayment > 0
  ).length;
  if (actionableCount === 0) {
    return { allowed: false, reason: 'no_actions' };
  }
  if (selectedPlan.insufficientBudget && !shortfallAcknowledged) {
    return { allowed: false, reason: 'acknowledge_shortfall' };
  }
  return { allowed: true, reason: 'ready' };
}

export function computePlanCompletionPercent(completedAmount, totalAllocated) {
  if (!Number.isFinite(completedAmount) || !Number.isFinite(totalAllocated) || totalAllocated <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(100, (completedAmount / totalAllocated) * 100));
}

export function getPlanStatusMeta(status) {
  switch (status) {
    case 'active':
      return { tone: 'info', label: 'Active' };
    case 'completed':
      return { tone: 'success', label: 'Completed' };
    case 'superseded':
      return { tone: 'neutral', label: 'Replaced' };
    case 'cancelled':
      return { tone: 'neutral', label: 'Cancelled' };
    default:
      return { tone: 'neutral', label: status || 'Unknown' };
  }
}

export function getActionStatusMeta(action) {
  if (!action) return { tone: 'neutral', label: 'Unknown' };
  if (action.status === 'completed') {
    return { tone: 'success', label: 'Completed' };
  }
  if (action.status === 'stale' || action.isStale) {
    return { tone: 'warning', label: 'Stale' };
  }
  if (action.status === 'skipped') {
    return { tone: 'neutral', label: 'Cancelled' };
  }
  return { tone: 'info', label: 'Pending' };
}

/**
 * Simple helper to guard against stale out-of-order async simulation responses.
 */
export function isLatestRequest(requestId, latestRequestId) {
  return requestId === latestRequestId;
}
