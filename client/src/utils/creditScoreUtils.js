import { formatPaiseToINR, formatUtilization } from './formatters.js';

export const SCORE_MIN = 300;
export const SCORE_MAX = 900;

export const SUPPORTED_BUREAUS = Object.freeze([
  'CIBIL',
  'Experian',
  'Equifax',
  'CRIF High Mark',
]);

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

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

function isoToUtcMs(isoDate) {
  const [y, m, d] = isoDate.split('-').map((part) => Number.parseInt(part, 10));
  return Date.UTC(y, m - 1, d);
}

export function getTodayUtcIso() {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Validates the manual credit score observation form before submitting to POST /api/scores.
 * Strictly enforces integer scores between 300 and 900, supported bureaus, valid calendar
 * dates, and no future observation dates.
 */
export function validateScoreForm(values, maxDateIso = getTodayUtcIso()) {
  const fieldErrors = {};

  const bureau = String(values.bureau ?? '').trim();
  if (!SUPPORTED_BUREAUS.includes(bureau)) {
    fieldErrors.bureau = `Choose a supported bureau (${SUPPORTED_BUREAUS.join(', ')}).`;
  }

  const rawScore = String(values.score ?? '').trim();
  if (!rawScore) {
    fieldErrors.score = 'Enter the credit score you obtained.';
  } else if (!/^\d+$/.test(rawScore)) {
    fieldErrors.score = 'Enter a whole number score with no decimals or symbols.';
  } else {
    const parsedScore = Number.parseInt(rawScore, 10);
    if (!Number.isSafeInteger(parsedScore) || parsedScore < SCORE_MIN || parsedScore > SCORE_MAX) {
      fieldErrors.score = `Enter a score between ${SCORE_MIN} and ${SCORE_MAX}.`;
    }
  }

  const recordedDate = String(values.recordedDate ?? '').trim();
  if (!isValidIsoCalendarDate(recordedDate)) {
    fieldErrors.recordedDate = 'Choose a valid observation date.';
  } else if (maxDateIso && recordedDate > maxDateIso) {
    fieldErrors.recordedDate = 'Observation date cannot be in the future.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { valid: false, payload: null, fieldErrors };
  }

  return {
    valid: true,
    fieldErrors: {},
    payload: {
      bureau,
      score: Number.parseInt(rawScore, 10),
      recordedDate,
    },
  };
}

/**
 * Sorts score observations chronologically (ascending) without mutating input.
 */
export function sortObservationsChronologically(entries = []) {
  return [...entries].sort((a, b) => {
    if (a.recordedDate !== b.recordedDate) {
      return a.recordedDate < b.recordedDate ? -1 : 1;
    }
    return (a.id ?? 0) - (b.id ?? 0);
  });
}

/**
 * Annotates each observation with its change strictly compared to the preceding
 * observation from the SAME bureau. Never compares across different bureaus.
 */
export function annotateSameBureauChanges(entries = []) {
  const ordered = sortObservationsChronologically(entries);
  const lastByBureau = new Map();

  return ordered.map((entry) => {
    const previous = lastByBureau.get(entry.bureau) ?? null;
    const delta = previous ? entry.score - previous.score : null;
    lastByBureau.set(entry.bureau, entry);

    return {
      ...entry,
      previousScore: previous ? previous.score : null,
      previousDate: previous ? previous.recordedDate : null,
      deltaFromPrevious: delta,
    };
  });
}

/**
 * Formats neutral freshness text describing how recently a score was observed.
 * Never invalidates an observation or implies live bureau fetching.
 */
export function formatObservationFreshness(recordedDate, referenceDateIso = getTodayUtcIso()) {
  if (!isValidIsoCalendarDate(recordedDate) || !isValidIsoCalendarDate(referenceDateIso)) {
    return null;
  }

  const diffDays = Math.round((isoToUtcMs(referenceDateIso) - isoToUtcMs(recordedDate)) / MS_PER_DAY);
  if (diffDays <= 0) {
    return 'Observed today';
  }
  if (diffDays === 1) {
    return 'Observed 1 day ago';
  }
  if (diffDays < 30) {
    return `Observed ${diffDays} days ago`;
  }
  if (diffDays < 90) {
    const months = Math.round(diffDays / 30);
    return `Observed ~${months} month${months === 1 ? '' : 's'} ago — your current bureau score may differ.`;
  }
  const months = Math.round(diffDays / 30);
  return `Observed ~${months} months ago — consider recording a newer score if you have checked recently.`;
}

/**
 * Describes a same-bureau score change neutrally without implying causation.
 */
export function formatScoreChangeSentence(bureau, delta, previousDateFormatted) {
  if (delta === null || delta === undefined) {
    return `Additional ${bureau} observations are needed to track score changes.`;
  }
  if (delta > 0) {
    return `Your recorded ${bureau} score is ${delta} point${delta === 1 ? '' : 's'} higher than your previous observation (${previousDateFormatted}).`;
  }
  if (delta < 0) {
    const abs = Math.abs(delta);
    return `Your recorded ${bureau} score is ${abs} point${abs === 1 ? '' : 's'} lower than your previous observation (${previousDateFormatted}).`;
  }
  return `No recorded change compared with your previous ${bureau} observation (${previousDateFormatted}).`;
}

/**
 * Builds observable vs unavailable credit health factors strictly from live dashboard data.
 * Assigns NO arbitrary factor weights or fabricated statuses for missing credit report data.
 */
export function buildCreditHealthFactors(dashboard) {
  if (!dashboard) {
    return { observable: [], unavailable: [] };
  }

  const { summary, cards = [], activeGoal } = dashboard;
  const hasCards = summary.activeCardCount > 0;
  const targetUtil = activeGoal?.targetUtilization ?? 30;
  const reductionNeeded = activeGoal?.progress?.hasActiveCards
    ? activeGoal.progress.requiredBalanceReduction
    : null;

  const observable = [];

  // 1. Overall credit utilization
  observable.push({
    id: 'overall_utilization',
    title: 'Overall credit utilization',
    availability: 'observable',
    tone: !hasCards
      ? 'neutral'
      : summary.overallUtilization > 60
        ? 'warning'
        : summary.overallUtilization > 30
          ? 'info'
          : 'success',
    statusLabel: !hasCards
      ? 'No active cards'
      : summary.overallUtilization > 60
        ? 'High utilization'
        : summary.overallUtilization > 30
          ? 'Above 30% reference'
          : 'Within 30% reference',
    metric:
      hasCards && summary.overallUtilization !== null
        ? `${formatUtilization(summary.overallUtilization, { maxDecimals: 1 })} (${formatPaiseToINR(summary.totalOutstanding)} of ${formatPaiseToINR(summary.totalCreditLimit)})`
        : '—',
    explanation: hasCards
      ? `Credit utilization represents the proportion of your available revolving credit currently used. Lower reported utilization is generally preferable, though ${formatUtilization(targetUtil)} is a planning reference rather than a guaranteed scoring threshold.${
          reductionNeeded && reductionNeeded > 0
            ? ` Reaching your ${formatUtilization(targetUtil)} target requires reducing balances by ${formatPaiseToINR(reductionNeeded)}.`
            : ''
        }`
      : 'Add your active credit cards to evaluate overall revolving credit utilization.',
    links: hasCards
      ? [{ to: '/planner', label: 'Explore repayment options' }]
      : [{ to: '/cards', label: 'Add credit cards' }],
  });

  // 2. Individual card utilization
  const highestCard = hasCards
    ? cards.reduce((best, card) => (card.utilization > best.utilization ? card : best), cards[0])
    : null;

  observable.push({
    id: 'individual_card_utilization',
    title: 'Individual card utilization',
    availability: 'observable',
    tone: !highestCard
      ? 'neutral'
      : highestCard.utilization > 65
        ? 'warning'
        : highestCard.utilization > 30
          ? 'info'
          : 'success',
    statusLabel: !highestCard
      ? 'No active cards'
      : highestCard.utilization > 65
        ? `Peak: ${highestCard.cardName}`
        : highestCard.utilization > 30
          ? `Highest: ${highestCard.cardName}`
          : 'Balanced across cards',
    metric: highestCard
      ? `${highestCard.cardName}: ${formatUtilization(highestCard.utilization, { maxDecimals: 1 })}`
      : '—',
    explanation: highestCard
      ? `Both overall utilization and individual card ratios can matter to credit health. CreditPath's Credit Health First strategy prioritizes reducing the highest individual card utilization first.`
      : 'Add card limits and balances to inspect individual card utilization ratios.',
    links: highestCard
      ? [
          { to: '/cards', label: 'Review my cards' },
          { to: '/planner', label: 'Build repayment plan' },
        ]
      : [{ to: '/cards', label: 'Add credit cards' }],
  });

  // 3. Current recorded payment obligations (NOT verified historical payment record!)
  const hasOverdue = summary.totalOverdue > 0;
  observable.push({
    id: 'current_payment_obligations',
    title: 'Current recorded payment obligations',
    availability: 'observable',
    tone: !hasCards ? 'neutral' : hasOverdue ? 'error' : summary.totalMinimumDue > 0 ? 'info' : 'success',
    statusLabel: !hasCards
      ? 'No active cards'
      : hasOverdue
        ? 'Overdue reported'
        : summary.totalMinimumDue > 0
          ? 'No overdue reported'
          : 'No dues reported',
    metric: hasCards
      ? `Min due: ${formatPaiseToINR(summary.totalMinimumDue)} · Overdue: ${formatPaiseToINR(summary.totalOverdue)}`
      : '—',
    explanation: hasOverdue
      ? 'Clearing explicitly reported overdue obligations stops further delinquency buildup, though it does not erase historical missed payments. This reflects only current obligations entered in CreditPath.'
      : 'Making required payments on time is important for credit health, though paying only the minimum due generally does not reduce debt quickly or eliminate interest. Having no overdue amount in CreditPath does not verify your full historical bureau payment record.',
    links: hasCards
      ? [
          { to: '/planner', label: 'Build repayment plan' },
          { to: '/cards', label: 'Review card due dates' },
        ]
      : [{ to: '/cards', label: 'Add credit cards' }],
  });

  const unavailable = [
    {
      id: 'historical_payment_record',
      title: 'Historical payment record',
      statusLabel: 'Not available in CreditPath',
      explanation:
        'CreditPath does not access your complete bureau-reported repayment history across all accounts and past billing cycles.',
    },
    {
      id: 'length_of_credit_history',
      title: 'Length of credit history',
      statusLabel: 'Not available in CreditPath',
      explanation:
        'CreditPath does not store account-opening dates, so it cannot evaluate average account age or oldest active credit line.',
    },
    {
      id: 'credit_inquiries',
      title: 'Credit inquiries',
      statusLabel: 'Not available in CreditPath',
      explanation:
        'Recent hard inquiries from lender applications are only available inside a credit report and are not tracked here.',
    },
    {
      id: 'credit_mix',
      title: 'Credit mix',
      statusLabel: 'Not available in CreditPath',
      explanation:
        'CreditPath tracks credit cards only and does not hold a complete record of installment loans or other credit accounts.',
    },
  ];

  return { observable, unavailable };
}

/**
 * Builds conditional, prioritized next actions strictly from live dashboard state.
 */
export function buildCreditImprovementActions(dashboard) {
  if (!dashboard) return [];

  const actions = [];
  const { summary, customer, pendingActionsSummary, activeGoal, latestScore } = dashboard;
  const hasCards = summary.activeCardCount > 0;

  if (!hasCards) {
    return [
      {
        id: 'add_cards',
        title: 'Add your active credit cards',
        description: 'Enter limits, balances, minimum dues, and APRs so CreditPath can surface relevant factors.',
        to: '/cards',
        cta: 'Go to My Cards',
        priority: 'high',
      },
    ];
  }

  if (summary.totalOverdue > 0) {
    actions.push({
      id: 'cover_overdue',
      title: 'Prioritize overdue obligations',
      description: `You have ${formatPaiseToINR(summary.totalOverdue)} explicitly reported as overdue (included inside minimum dues).`,
      to: '/planner',
      cta: 'Plan overdue repayment',
      priority: 'high',
    });
  }

  if (summary.totalMinimumDue > customer.monthlyRepaymentBudget) {
    actions.push({
      id: 'shortfall',
      title: 'Address required payment shortfall',
      description: `Your saved budget (${formatPaiseToINR(customer.monthlyRepaymentBudget)}) is below required minimum dues (${formatPaiseToINR(summary.totalMinimumDue)}).`,
      to: '/planner',
      cta: 'Review shortfall options',
      priority: 'high',
    });
  }

  if (pendingActionsSummary?.hasStaleActions) {
    actions.push({
      id: 'rebuild_stale_plan',
      title: 'Rebuild your stale repayment plan',
      description: 'Card details changed after saving your previous plan. Re-run simulation for updated allocations.',
      to: '/planner',
      cta: 'Rebuild plan',
      priority: 'high',
    });
  } else if (pendingActionsSummary?.pendingActionCount > 0) {
    actions.push({
      id: 'continue_active_plan',
      title: 'Continue your active repayment plan',
      description: `${pendingActionsSummary.pendingActionCount} action(s) totaling ${formatPaiseToINR(pendingActionsSummary.totalPendingAmount)} remain pending confirmation.`,
      to: '/action-plan',
      cta: 'Open My Action Plan',
      priority: 'medium',
    });
  } else if (summary.totalOutstanding > 0 && summary.overallUtilization > 30) {
    actions.push({
      id: 'reduce_utilization',
      title: 'Plan repayments to reduce utilization',
      description: `Overall utilization is ${formatUtilization(summary.overallUtilization, { maxDecimals: 1 })}. Compare strategies to lower peak card utilization or save interest.`,
      to: '/planner',
      cta: 'Build repayment plan',
      priority: 'medium',
    });
  }

  if (activeGoal && !activeGoal.progress.isTargetAchieved) {
    actions.push({
      id: 'review_goal',
      title: 'Review your borrowing goal gap',
      description: `${formatPaiseToINR(activeGoal.progress.requiredBalanceReduction)} reduction remains to reach your ${formatUtilization(activeGoal.targetUtilization)} planning target.`,
      to: '/goals',
      cta: 'View borrowing goal',
      priority: 'normal',
    });
  }

  actions.push({
    id: 'record_score',
    title: latestScore ? 'Record a newer bureau score' : 'Record your first bureau score',
    description: 'When you check your score directly from a bureau or legitimate provider, log it here to track changes over time.',
    actionType: 'open_record_score',
    cta: 'Record new score',
    priority: 'normal',
  });

  return actions;
}

export const CREDIT_EDUCATION_ITEMS = Object.freeze([
  {
    id: 'what_is_score',
    question: 'What is a credit score?',
    answer:
      'A credit score summarizes aspects of credit risk using information available to a credit bureau and its scoring model. For CIBIL in India, scores typically range from 300 to 900. Different bureaus use different models and may produce different numbers.',
  },
  {
    id: 'why_utilization',
    question: 'Why does credit utilization matter?',
    answer:
      'Utilization compares your outstanding revolving balances against your credit limits. Using a credit card is not inherently bad, but consistently high reported balances relative to your limit may weigh negatively on credit scores. A 30% target is a general planning guideline, not a universal cutoff.',
  },
  {
    id: 'minimum_enough',
    question: 'Is paying the minimum amount enough?',
    answer:
      'Paying the required minimum on time may help avoid a missed-payment status under lender terms, but remaining balances may continue accruing interest. Paying the full statement balance by the due date generally avoids purchase interest when grace-period terms are met. Paying only the minimum does not eliminate fees or negative consequences in every situation.',
  },
  {
    id: 'when_repayments_affect',
    question: 'When will repayments affect my credit score?',
    answer:
      'Lenders report updated account balances to bureaus periodically — not instantaneously. Because reporting dates, bureau update cycles, and scoring models vary, there is no fixed number of days or guaranteed score increase after a repayment.',
  },
  {
    id: 'bureaus_differ',
    question: 'Why do scores differ between credit bureaus?',
    answer:
      'Each bureau (such as CIBIL, Experian, Equifax, and CRIF High Mark) uses its own proprietary scoring model and may receive lender updates on slightly different schedules. Scores from different bureaus should be tracked separately, never averaged or subtracted across bureaus.',
  },
  {
    id: 'checking_own_score',
    question: 'Does checking my own score reduce it?',
    answer:
      'Generally, checking your own credit score is treated as a soft inquiry and does not affect your score, unlike lender-initiated hard inquiries triggered when applying for new credit. Always confirm inquiry terms with your specific score provider.',
  },
  {
    id: 'close_card',
    question: 'Should I close a credit card after repaying it?',
    answer:
      'Closing a card removes its credit limit from your available revolving credit, which can raise overall utilization if other balances remain. Whether to keep or close a card depends on annual fees, spending discipline, account terms, and your broader financial situation.',
  },
  {
    id: 'cheaper_loan',
    question: 'Does a better credit score guarantee a cheaper loan?',
    answer:
      'No. Lenders weigh credit history alongside income, existing obligations, collateral, loan type, and underwriting policies. Use CreditPath’s Loan Impact Simulator to explore hypothetical rate differences without assuming guaranteed offers.',
    link: { to: '/goals', label: 'Open Loan Impact Simulator' },
  },
  {
    id: 'incorrect_report',
    question: 'What if information in my credit report is incorrect?',
    answer:
      'Review your official bureau report and raise a dispute directly with the relevant credit bureau or reporting lender if you find inaccurate balances, accounts, or payment statuses. CreditPath cannot currently access or correct credit bureau reports.',
  },
]);
