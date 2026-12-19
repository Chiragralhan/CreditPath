import { formatPaiseToINR, parseRupeesToPaise } from './formatters.js';

export const GOAL_TYPE_OPTIONS = Object.freeze([
  { value: 'car_loan', label: 'Car loan' },
  { value: 'home_loan', label: 'Home loan' },
  { value: 'personal_loan', label: 'Personal loan' },
  { value: 'education_loan', label: 'Education loan' },
  { value: 'business_loan', label: 'Business loan' },
  { value: 'other', label: 'Other borrowing goal' },
]);

const SUPPORTED_GOAL_TYPE_VALUES = new Set(GOAL_TYPE_OPTIONS.map((item) => item.value));
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoCalendarDate(value) {
  if (typeof value !== 'string' || !ISO_DATE_PATTERN.test(value)) return false;
  const [y, m, d] = value.split('-').map((part) => Number.parseInt(part, 10));
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const parsed = new Date(Date.UTC(y, m - 1, d));
  return (
    parsed.getUTCFullYear() === y &&
    parsed.getUTCMonth() === m - 1 &&
    parsed.getUTCDate() === d
  );
}

/**
 * Validates the Create/Edit Borrowing Goal form and converts loan amount to exact integer paise.
 */
export function validateGoalForm(values) {
  const fieldErrors = {};

  const goalType = String(values.goalType ?? '').trim();
  if (!SUPPORTED_GOAL_TYPE_VALUES.has(goalType)) {
    fieldErrors.goalType = 'Choose a supported loan type.';
  }

  const loanAmountResult = parseRupeesToPaise(values.targetLoanAmount);
  if (!loanAmountResult.ok) {
    fieldErrors.targetLoanAmount = loanAmountResult.error;
  } else if (loanAmountResult.paise <= 0) {
    fieldErrors.targetLoanAmount = 'Target loan amount must be greater than ₹0.';
  }

  const targetDate = String(values.targetDate ?? '').trim();
  if (!isValidIsoCalendarDate(targetDate)) {
    fieldErrors.targetDate = 'Choose a valid target date.';
  }

  const utilRaw = String(values.targetUtilization ?? '').trim();
  const targetUtilization = utilRaw === '' ? Number.NaN : Number(utilRaw);
  if (!utilRaw || !Number.isFinite(targetUtilization) || targetUtilization <= 0 || targetUtilization > 100) {
    fieldErrors.targetUtilization = 'Enter a target utilization between 1% and 100%.';
  }

  const tenureRaw = String(values.loanTenureMonths ?? '').trim();
  const loanTenureMonths = /^\d+$/.test(tenureRaw) ? Number.parseInt(tenureRaw, 10) : Number.NaN;
  if (!Number.isSafeInteger(loanTenureMonths) || loanTenureMonths < 1 || loanTenureMonths > 480) {
    fieldErrors.loanTenureMonths = 'Enter a loan tenure between 1 and 480 months.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { valid: false, payload: null, fieldErrors };
  }

  return {
    valid: true,
    fieldErrors: {},
    payload: {
      goalType,
      targetLoanAmount: loanAmountResult.paise,
      targetDate,
      targetUtilization,
      loanTenureMonths,
    },
  };
}

/**
 * Validates the hypothetical loan EMI comparison form inputs.
 */
export function validateLoanSimulationForm(values) {
  const fieldErrors = {};

  const principalResult = parseRupeesToPaise(values.principal);
  if (!principalResult.ok) {
    fieldErrors.principal = principalResult.error;
  } else if (principalResult.paise <= 0) {
    fieldErrors.principal = 'Loan amount must be greater than ₹0.';
  }

  const tenureRaw = String(values.tenureMonths ?? '').trim();
  const tenureMonths = /^\d+$/.test(tenureRaw) ? Number.parseInt(tenureRaw, 10) : Number.NaN;
  if (!Number.isSafeInteger(tenureMonths) || tenureMonths < 1 || tenureMonths > 480) {
    fieldErrors.tenureMonths = 'Enter a tenure between 1 and 480 months.';
  }

  const rateARaw = String(values.firstAnnualInterestRate ?? '').trim();
  const rateA = rateARaw === '' ? Number.NaN : Number(rateARaw);
  if (!rateARaw || !Number.isFinite(rateA) || rateA < 0 || rateA > 100) {
    fieldErrors.firstAnnualInterestRate = 'Enter an annual rate between 0% and 100%.';
  }

  const rateBRaw = String(values.secondAnnualInterestRate ?? '').trim();
  const rateB = rateBRaw === '' ? Number.NaN : Number(rateBRaw);
  if (!rateBRaw || !Number.isFinite(rateB) || rateB < 0 || rateB > 100) {
    fieldErrors.secondAnnualInterestRate = 'Enter an annual rate between 0% and 100%.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { valid: false, payload: null, fieldErrors };
  }

  return {
    valid: true,
    fieldErrors: {},
    payload: {
      principal: principalResult.paise,
      tenureMonths,
      firstAnnualInterestRate: rateA,
      secondAnnualInterestRate: rateB,
    },
  };
}

/**
 * Interprets goal feasibility from backend-calculated progress fields without
 * implying loan approval readiness.
 */
export function getGoalFeasibilityMeta(progress) {
  if (!progress || !progress.hasActiveCards) {
    return {
      key: 'no_cards',
      tone: 'info',
      title: 'Add active cards to estimate your timeline',
      description:
        'CreditPath needs active credit card balances and limits to calculate your utilization gap.',
    };
  }
  if (progress.isTargetAchieved) {
    return {
      key: 'achieved',
      tone: 'success',
      title: 'Utilization target achieved',
      description:
        'Your current overall utilization is already at or below your chosen planning target. Achieving a utilization target does not guarantee loan approval.',
    };
  }
  if (progress.isExpired) {
    return {
      key: 'expired',
      tone: 'warning',
      title: 'Target date has passed',
      description:
        'Your planned application date is in the past. Update the target date or adjust your utilization target to keep your plan relevant.',
    };
  }
  if (progress.estimatedMonthsToTarget === null) {
    return {
      key: 'no_budget',
      tone: 'warning',
      title: 'Unable to estimate with the current budget',
      description:
        'Your saved monthly repayment budget is ₹0. Set a positive repayment budget to estimate a simplified timeline.',
    };
  }
  if (progress.budgetAppearsSufficientForTargetDate === false) {
    return {
      key: 'tight_timeframe',
      tone: 'warning',
      title: 'May require a larger repayment budget or more time',
      description: `At ${formatPaiseToINR(progress.monthlyRepaymentBudget)}/month, the simplified estimate (~${progress.estimatedMonthsToTarget} month${progress.estimatedMonthsToTarget === 1 ? '' : 's'}) extends beyond your target application date.`,
    };
  }
  return {
    key: 'within_timeframe',
    tone: 'success',
    title: 'Within your planned timeframe',
    description: `At ${formatPaiseToINR(progress.monthlyRepaymentBudget)}/month, reaching your utilization target is estimated at ~${progress.estimatedMonthsToTarget} month${progress.estimatedMonthsToTarget === 1 ? '' : 's'} — within your planned timeframe under simplified assumptions.`,
  };
}

/**
 * Neutral comparison helper handling Scenario A cheaper, Scenario B cheaper, or equal rates.
 */
export function summarizeLoanComparison(simulation) {
  if (!simulation?.firstScenario || !simulation?.secondScenario || !simulation?.difference) {
    return null;
  }

  const { firstScenario, secondScenario, difference } = simulation;
  const interestDiff = difference.totalInterestDifference; // first - second
  const emiDiff = difference.monthlyEmiDifference;

  if (interestDiff === 0 && emiDiff === 0) {
    return {
      winner: 'equal',
      headline: 'Both scenarios have the same borrowing cost',
      summary: 'Scenario A and Scenario B use identical terms, so there is ₹0 difference in EMI or interest.',
      absInterestDifference: 0,
      absMonthlyEmiDifference: 0,
    };
  }

  if (interestDiff > 0) {
    return {
      winner: 'second',
      headline: `Scenario B (${secondScenario.annualInterestRate}%) is lower cost`,
      summary: `${formatPaiseToINR(Math.abs(emiDiff))} lower monthly EMI and ${formatPaiseToINR(Math.abs(interestDiff))} lower total interest than Scenario A.`,
      absInterestDifference: Math.abs(interestDiff),
      absMonthlyEmiDifference: Math.abs(emiDiff),
    };
  }

  return {
    winner: 'first',
    headline: `Scenario A (${firstScenario.annualInterestRate}%) is lower cost`,
    summary: `${formatPaiseToINR(Math.abs(emiDiff))} lower monthly EMI and ${formatPaiseToINR(Math.abs(interestDiff))} lower total interest than Scenario B.`,
    absInterestDifference: Math.abs(interestDiff),
    absMonthlyEmiDifference: Math.abs(emiDiff),
  };
}

/**
 * Formats a human-readable time remaining label for a goal target date.
 */
export function formatTimeRemaining(daysUntilTargetDate) {
  if (typeof daysUntilTargetDate !== 'number' || !Number.isFinite(daysUntilTargetDate)) {
    return '—';
  }
  if (daysUntilTargetDate < 0) {
    const abs = Math.abs(daysUntilTargetDate);
    return `${abs} day${abs === 1 ? '' : 's'} past target date`;
  }
  if (daysUntilTargetDate === 0) {
    return 'Today';
  }
  if (daysUntilTargetDate < 30) {
    return `${daysUntilTargetDate} day${daysUntilTargetDate === 1 ? '' : 's'} left`;
  }
  const approxMonths = Math.round(daysUntilTargetDate / 30);
  return `~${approxMonths} month${approxMonths === 1 ? '' : 's'} left (${daysUntilTargetDate} days)`;
}

/**
 * Sorts credit health snapshots chronologically (ascending) without mutating input.
 */
export function sortSnapshotsChronologically(snapshots = []) {
  return [...snapshots].sort((a, b) => {
    if (a.recordedAt !== b.recordedAt) {
      return a.recordedAt < b.recordedAt ? -1 : 1;
    }
    return (a.id ?? 0) - (b.id ?? 0);
  });
}

/**
 * Computes net recorded balance & utilization changes from historical snapshots.
 * Clearly distinct from total user-recorded repayments (since card edits also shift balances).
 */
export function computeSnapshotDeltas(snapshots = []) {
  const ordered = sortSnapshotsChronologically(snapshots);
  if (ordered.length === 0) {
    return {
      ordered,
      hasHistory: false,
      hasChange: false,
      first: null,
      latest: null,
      netBalanceChange: null,
      netUtilizationChangePoints: null,
    };
  }

  const first = ordered[0];
  const latest = ordered[ordered.length - 1];
  const hasChange = ordered.length >= 2;

  return {
    ordered,
    hasHistory: true,
    hasChange,
    first,
    latest,
    netBalanceChange: hasChange ? latest.totalOutstanding - first.totalOutstanding : 0,
    netUtilizationChangePoints: hasChange
      ? Number((latest.overallUtilization - first.overallUtilization).toFixed(2))
      : 0,
  };
}

/**
 * Derives restrained, evidence-based milestones strictly from persisted data.
 */
export function deriveFinancialMilestones({
  savedPlans = [],
  completedActions = [],
  activeGoal = null,
}) {
  const sortedPlans = [...savedPlans].sort((a, b) =>
    (a.createdAt ?? '').localeCompare(b.createdAt ?? '')
  );
  const sortedCompletedActions = [...completedActions].sort((a, b) =>
    (a.completedAt ?? '').localeCompare(b.completedAt ?? '')
  );
  const completedPlans = savedPlans.filter((p) => p.status === 'completed');

  return [
    {
      id: 'first_plan_saved',
      title: 'First repayment plan saved',
      achieved: sortedPlans.length > 0,
      date: sortedPlans[0]?.createdAt ? sortedPlans[0].createdAt.slice(0, 10) : null,
      description: 'Moved from reviewing balances to saving a concrete action plan.',
    },
    {
      id: 'first_repayment_recorded',
      title: 'First repayment recorded',
      achieved: sortedCompletedActions.length > 0,
      date: sortedCompletedActions[0]?.completedAt
        ? sortedCompletedActions[0].completedAt.slice(0, 10)
        : null,
      description: 'Confirmed at least one externally made credit card repayment.',
    },
    {
      id: 'first_plan_completed',
      title: 'First repayment plan completed',
      achieved: completedPlans.length > 0,
      date: null,
      description: 'Recorded every planned repayment action in a saved plan.',
    },
    {
      id: 'utilization_target_achieved',
      title: activeGoal
        ? `${activeGoal.targetUtilization}% utilization target reached`
        : 'Utilization target reached',
      achieved: Boolean(activeGoal?.progress?.isTargetAchieved),
      date: null,
      description: 'Overall utilization is at or below your chosen planning target.',
    },
  ];
}
