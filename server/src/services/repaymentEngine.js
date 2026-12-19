import { ValidationError } from '../utils/errors.js';
import {
  calculateAvailableCredit,
  calculateHighestIndividualUtilization,
  calculateIndividualUtilization,
  calculateOverallUtilization,
  calculateRequiredObligations,
  calculateTotalCreditLimit,
  calculateTotalOutstanding,
  compareCardIds,
  compareUtilizationExact,
  isValidIsoCalendarDate,
  reconcileMonthlyInterestSavings,
  safeAdd,
} from '../utils/financialCalculations.js';

export const STRATEGY_IDS = Object.freeze({
  CREDIT_HEALTH_FIRST: 'credit_health_first',
  INTEREST_SAVINGS_FIRST: 'interest_savings_first',
  BALANCED: 'balanced',
});

export const REPAYMENT_STRATEGIES = Object.freeze([
  STRATEGY_IDS.CREDIT_HEALTH_FIRST,
  STRATEGY_IDS.INTEREST_SAVINGS_FIRST,
  STRATEGY_IDS.BALANCED,
]);

export const REASON_CODES = Object.freeze({
  OVERDUE_PAYMENT: 'OVERDUE_PAYMENT',
  MINIMUM_DUE_PAYMENT: 'MINIMUM_DUE_PAYMENT',
  CREDIT_HEALTH_OPTIMIZATION: 'CREDIT_HEALTH_OPTIMIZATION',
  INTEREST_SAVINGS_OPTIMIZATION: 'INTEREST_SAVINGS_OPTIMIZATION',
  UNCOVERED_OBLIGATION: 'UNCOVERED_OBLIGATION',
  PAST_DUE_MINIMUM_WARNING: 'PAST_DUE_MINIMUM_WARNING',
  NO_ACTION_NEEDED: 'NO_ACTION_NEEDED',
});

const STRATEGY_LABELS = Object.freeze({
  [STRATEGY_IDS.CREDIT_HEALTH_FIRST]: 'Credit Health First',
  [STRATEGY_IDS.INTEREST_SAVINGS_FIRST]: 'Interest Savings First',
  [STRATEGY_IDS.BALANCED]: 'Balanced Strategy',
});

const integerInrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

const decimalInrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatPaiseForMessage(paise) {
  const rupees = paise / 100;
  return paise % 100 === 0
    ? integerInrFormatter.format(rupees)
    : decimalInrFormatter.format(rupees);
}

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidCardId(id) {
  if (typeof id === 'number') {
    return Number.isSafeInteger(id);
  }
  if (typeof id === 'string') {
    return id.trim().length > 0;
  }
  return false;
}

function validateCard(card, index, seenIds, errors) {
  const prefix = `cards[${index}]`;
  const errorCountBefore = errors.length;
  if (!isPlainObject(card)) {
    errors.push(`${prefix} must be an object.`);
    return null;
  }

  if (!isValidCardId(card.id)) {
    errors.push(`${prefix}.id must be a safe integer or a non-empty string.`);
  } else {
    const normalizedKey = `${typeof card.id}:${String(card.id)}`;
    if (seenIds.has(normalizedKey)) {
      errors.push(`${prefix}.id duplicates an earlier card ID (${String(card.id)}).`);
    } else {
      seenIds.add(normalizedKey);
    }
  }

  if (typeof card.cardName !== 'string' || card.cardName.trim().length === 0) {
    errors.push(`${prefix}.cardName must be a non-empty string.`);
  }

  if (card.isArchived !== undefined) {
    if (card.isArchived === true || card.isArchived === 1) {
      errors.push(`${prefix} is archived and cannot be included in repayment planning.`);
    } else if (card.isArchived !== false && card.isArchived !== 0) {
      errors.push(`${prefix}.isArchived must be a boolean (or 0/1) if provided.`);
    }
  }

  if (!Number.isSafeInteger(card.creditLimit) || card.creditLimit <= 0) {
    errors.push(`${prefix}.creditLimit must be a strictly positive safe integer in paise.`);
  }

  if (!Number.isSafeInteger(card.outstandingBalance) || card.outstandingBalance < 0) {
    errors.push(`${prefix}.outstandingBalance must be a non-negative safe integer in paise.`);
  }

  if (!Number.isSafeInteger(card.minimumDue) || card.minimumDue < 0) {
    errors.push(`${prefix}.minimumDue must be a non-negative safe integer in paise.`);
  } else if (
    Number.isSafeInteger(card.outstandingBalance) &&
    card.outstandingBalance >= 0 &&
    card.minimumDue > card.outstandingBalance
  ) {
    errors.push(`${prefix}.minimumDue cannot exceed outstandingBalance.`);
  }

  if (!Number.isSafeInteger(card.overdueAmount) || card.overdueAmount < 0) {
    errors.push(`${prefix}.overdueAmount must be a non-negative safe integer in paise.`);
  } else if (
    Number.isSafeInteger(card.minimumDue) &&
    card.minimumDue >= 0 &&
    card.overdueAmount > card.minimumDue
  ) {
    errors.push(`${prefix}.overdueAmount cannot exceed minimumDue.`);
  }

  if (
    typeof card.annualInterestRate !== 'number' ||
    !Number.isFinite(card.annualInterestRate) ||
    card.annualInterestRate < 0 ||
    card.annualInterestRate > 100
  ) {
    errors.push(`${prefix}.annualInterestRate must be a finite number between 0 and 100.`);
  }

  if (!isValidIsoCalendarDate(card.dueDate)) {
    errors.push(`${prefix}.dueDate must be a valid calendar date in ISO YYYY-MM-DD format.`);
  }

  if (errors.length > errorCountBefore) {
    return null;
  }

  // Clone into a fresh normalized object so caller inputs are never mutated.
  return {
    id: card.id,
    cardName: card.cardName.trim(),
    creditLimit: card.creditLimit,
    outstandingBalance: card.outstandingBalance,
    minimumDue: card.minimumDue,
    overdueAmount: card.overdueAmount,
    annualInterestRate: card.annualInterestRate,
    dueDate: card.dueDate,
  };
}

/**
 * Validates and normalizes inputs for the repayment engine without mutating them.
 *
 * @param {object} input
 * @param {Array<object>} input.cards Active credit cards with integer paise monetary fields.
 * @param {number} input.budget Available repayment budget in integer paise.
 * @param {string} [input.strategy] One of REPAYMENT_STRATEGIES (required unless requireStrategy=false).
 * @param {string|null} [input.evaluationDate] Optional ISO YYYY-MM-DD date for past-due checks.
 * @param {object} [options]
 * @param {boolean} [options.requireStrategy=true]
 * @returns {{ cards: Array<object>, budget: number, strategy: string|null, evaluationDate: string|null }}
 */
export function validateRepaymentInput(
  { cards, budget, strategy, evaluationDate = null } = {},
  { requireStrategy = true } = {}
) {
  const errors = [];

  if (!Array.isArray(cards)) {
    errors.push('cards must be an array.');
  }

  if (!Number.isSafeInteger(budget) || budget < 0) {
    errors.push('budget must be a non-negative safe integer in paise.');
  }

  if (requireStrategy || strategy !== undefined) {
    if (typeof strategy !== 'string' || !REPAYMENT_STRATEGIES.includes(strategy)) {
      errors.push(`strategy must be one of: ${REPAYMENT_STRATEGIES.join(', ')}.`);
    }
  }

  if (evaluationDate !== null && evaluationDate !== undefined) {
    if (!isValidIsoCalendarDate(evaluationDate)) {
      errors.push('evaluationDate must be a valid calendar date in ISO YYYY-MM-DD format.');
    }
  }

  const normalizedCards = [];
  if (Array.isArray(cards)) {
    const seenIds = new Set();
    for (let i = 0; i < cards.length; i += 1) {
      const normalized = validateCard(cards[i], i, seenIds, errors);
      if (normalized) {
        normalizedCards.push(normalized);
      }
    }
  }

  if (errors.length > 0) {
    throw new ValidationError(`Invalid repayment engine input: ${errors[0]}`, errors);
  }

  // Ensure aggregate portfolio sums remain within JavaScript safe integer limits.
  calculateTotalOutstanding(normalizedCards);
  calculateTotalCreditLimit(normalizedCards);
  calculateRequiredObligations(normalizedCards);

  return {
    cards: normalizedCards,
    budget,
    strategy: strategy ?? null,
    evaluationDate: evaluationDate ?? null,
  };
}

function compareByDueDateThenId(a, b) {
  if (a.dueDate !== b.dueDate) {
    return a.dueDate < b.dueDate ? -1 : 1;
  }
  return compareCardIds(a.id, b.id);
}

/**
 * BigInt ceiling division for non-negative numerator and strictly positive denominator.
 */
function bigIntCeilDiv(numerator, denominator) {
  return (numerator + denominator - 1n) / denominator;
}

/**
 * Stage A (overdue) and Stage B (remaining minimum due) required payment allocation.
 * Identical across all strategies. Overdue is strictly a subset of minimum due.
 */
function allocateRequiredObligations(states, initialBudget) {
  let remainingBudget = initialBudget;
  const orderedStates = [...states].sort(compareByDueDateThenId);

  // Stage A: Explicitly reported overdue obligations
  for (const state of orderedStates) {
    if (remainingBudget === 0) break;
    if (state.card.overdueAmount <= 0) continue;

    const alloc = Math.min(remainingBudget, state.card.overdueAmount);
    state.overdueAllocated = alloc;
    state.remainingBalance -= alloc;
    remainingBudget -= alloc;
  }

  // Stage B: Remaining minimum due obligations (minimumDue - overdueAmount)
  for (const state of orderedStates) {
    if (remainingBudget === 0) break;
    const remainingMin = state.card.minimumDue - state.card.overdueAmount;
    if (remainingMin <= 0) continue;

    const alloc = Math.min(remainingBudget, remainingMin);
    state.remainingMinimumAllocated = alloc;
    state.remainingBalance -= alloc;
    remainingBudget -= alloc;
  }

  return remainingBudget;
}

/**
 * Exact BigInt water-filling progressive utilization balancing.
 *
 * Continuous optimum lemma:
 * After sorting eligible cards (remainingBalance > 0) by descending utilization
 * u_0 >= u_1 >= ... >= u_{N-1}, spending R across the unique prefix G = [0..k-1]
 * yields common target water level W = (sum_{i<k} b_i - R) / (sum_{i<k} l_i) such that
 * W > 0, W <= u_{k-1}, and (k === N || W >= u_k).
 *
 * Rounding:
 * Initial integer allocations use floor(b_i - l_i * W) = b_i - ceil(l_i * T / L_G).
 * Because floor never over-allocates, residual = R - sum(alloc_i) satisfies 0 <= residual < k.
 * Residual paise are assigned one at a time to the eligible card with the highest exact
 * projected utilization (ties: earlier dueDate, then stable card ID), strictly minimizing
 * the maximum individual utilization down to the single paisa.
 *
 * Time complexity: O(N log N) sort + O(N) prefix scan + O(N^2) residual placement (residual < N).
 * Space complexity: O(N).
 */
function allocateCreditHealthFirstDiscretionary(eligibleCards, budget) {
  const allocations = new Map();
  if (budget <= 0 || eligibleCards.length === 0) {
    return { allocations, remainingBudget: budget };
  }

  const active = eligibleCards
    .filter((item) => item.remainingBalance > 0)
    .map((item) => ({
      id: item.card.id,
      dueDate: item.card.dueDate,
      limit: item.card.creditLimit,
      balance: item.remainingBalance,
    }));

  if (active.length === 0) {
    return { allocations, remainingBudget: budget };
  }

  const totalEligibleBalance = active.reduce(
    (sum, item) => safeAdd(sum, item.balance, 'eligible balance for Credit Health First'),
    0
  );

  // If budget covers all remaining balances, pay every card in full.
  if (budget >= totalEligibleBalance) {
    for (const item of active) {
      allocations.set(item.id, item.balance);
    }
    return { allocations, remainingBudget: budget - totalEligibleBalance };
  }

  // Sort by descending exact utilization, then earliest due date, then stable card ID.
  active.sort((a, b) => {
    const utilCmp = compareUtilizationExact(b.balance, b.limit, a.balance, a.limit);
    if (utilCmp !== 0) return utilCmp;
    if (a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? -1 : 1;
    return compareCardIds(a.id, b.id);
  });

  const budgetBig = BigInt(budget);
  let prefixBalanceBig = 0n;
  let prefixLimitBig = 0n;
  let prefixCount = 0;
  let targetNumeratorBig = 0n;

  for (let i = 0; i < active.length; i += 1) {
    prefixBalanceBig += BigInt(active[i].balance);
    prefixLimitBig += BigInt(active[i].limit);

    const numerator = prefixBalanceBig - budgetBig;
    if (numerator <= 0n) {
      continue;
    }

    const isLast = i === active.length - 1;
    const reachesOrExceedsNext =
      isLast ||
      numerator * BigInt(active[i + 1].limit) >=
        BigInt(active[i + 1].balance) * prefixLimitBig;

    if (reachesOrExceedsNext) {
      prefixCount = i + 1;
      targetNumeratorBig = numerator;
      break;
    }
  }

  // Fallback guard (mathematically unreachable when budget < totalEligibleBalance).
  if (prefixCount === 0) {
    prefixCount = active.length;
    targetNumeratorBig = prefixBalanceBig - budgetBig;
  }

  let allocatedSum = 0;
  for (let i = 0; i < prefixCount; i += 1) {
    const item = active[i];
    const idealRemainingCeil = bigIntCeilDiv(
      BigInt(item.limit) * targetNumeratorBig,
      prefixLimitBig
    );
    const maxPayBig = BigInt(item.balance);
    const rawPayBig = maxPayBig - idealRemainingCeil;
    const clampedPayBig = rawPayBig < 0n ? 0n : rawPayBig > maxPayBig ? maxPayBig : rawPayBig;
    const pay = Number(clampedPayBig);

    if (pay > 0) {
      allocations.set(item.id, pay);
      allocatedSum += pay;
    }
  }

  let residual = budget - allocatedSum;

  // Assign residual paise (< prefixCount) directly to the highest projected utilization card
  // so maximum individual utilization is minimized down to the single paisa.
  while (residual > 0) {
    let best = null;
    for (let i = 0; i < active.length; i += 1) {
      const item = active[i];
      const already = allocations.get(item.id) ?? 0;
      const postBal = item.balance - already;
      if (postBal <= 0) continue;

      if (!best) {
        best = { item, postBal };
        continue;
      }

      const cmp = compareUtilizationExact(postBal, item.limit, best.postBal, best.item.limit);
      if (cmp > 0) {
        best = { item, postBal };
      } else if (cmp === 0) {
        if (item.dueDate !== best.item.dueDate) {
          if (item.dueDate < best.item.dueDate) {
            best = { item, postBal };
          }
        } else if (compareCardIds(item.id, best.item.id) < 0) {
          best = { item, postBal };
        }
      }
    }

    if (!best) break;
    allocations.set(best.item.id, (allocations.get(best.item.id) ?? 0) + 1);
    residual -= 1;
  }

  return { allocations, remainingBudget: residual };
}

/**
 * Debt avalanche discretionary allocation: highest APR first.
 * Tie-breaking: higher exact utilization, earlier due date, stable card ID.
 *
 * Time complexity: O(N log N).
 * Space complexity: O(N).
 */
function allocateInterestSavingsFirstDiscretionary(eligibleCards, budget) {
  const allocations = new Map();
  if (budget <= 0 || eligibleCards.length === 0) {
    return { allocations, remainingBudget: budget };
  }

  const ordered = eligibleCards
    .filter((item) => item.remainingBalance > 0)
    .sort((a, b) => {
      if (b.card.annualInterestRate !== a.card.annualInterestRate) {
        return b.card.annualInterestRate - a.card.annualInterestRate;
      }
      const utilCmp = compareUtilizationExact(
        b.remainingBalance,
        b.card.creditLimit,
        a.remainingBalance,
        a.card.creditLimit
      );
      if (utilCmp !== 0) return utilCmp;
      if (a.card.dueDate !== b.card.dueDate) {
        return a.card.dueDate < b.card.dueDate ? -1 : 1;
      }
      return compareCardIds(a.card.id, b.card.id);
    });

  let remainingBudget = budget;
  for (const item of ordered) {
    if (remainingBudget === 0) break;
    const alloc = Math.min(remainingBudget, item.remainingBalance);
    if (alloc > 0) {
      allocations.set(item.card.id, alloc);
      remainingBudget -= alloc;
    }
  }

  return { allocations, remainingBudget };
}

function buildCardExplanations({
  state,
  strategy,
  remainingRequiredObligation,
  isPastDueWithUnpaidMinimum,
}) {
  const reasonCodes = [];
  const explanations = [];

  if (state.overdueAllocated > 0) {
    reasonCodes.push(REASON_CODES.OVERDUE_PAYMENT);
    const remainingOverdue = state.card.overdueAmount - state.overdueAllocated;
    if (remainingOverdue === 0) {
      explanations.push(`Covers ${formatPaiseForMessage(state.overdueAllocated)} of your overdue obligation.`);
    } else {
      explanations.push(
        `Covers ${formatPaiseForMessage(state.overdueAllocated)} of your ${formatPaiseForMessage(state.card.overdueAmount)} overdue obligation; ${formatPaiseForMessage(remainingOverdue)} remains overdue.`
      );
    }
  }

  if (state.remainingMinimumAllocated > 0) {
    reasonCodes.push(REASON_CODES.MINIMUM_DUE_PAYMENT);
    const remainingMinTarget = state.card.minimumDue - state.card.overdueAmount;
    const remainingUnpaidMin = remainingMinTarget - state.remainingMinimumAllocated;
    if (remainingUnpaidMin === 0) {
      explanations.push(
        `Covers your remaining minimum payment of ${formatPaiseForMessage(state.remainingMinimumAllocated)}.`
      );
    } else {
      explanations.push(
        `Covers ${formatPaiseForMessage(state.remainingMinimumAllocated)} of your ${formatPaiseForMessage(remainingMinTarget)} remaining minimum payment; ${formatPaiseForMessage(remainingUnpaidMin)} remains uncovered.`
      );
    }
  }

  if (remainingRequiredObligation > 0) {
    reasonCodes.push(REASON_CODES.UNCOVERED_OBLIGATION);
    explanations.push(
      `Your available budget is insufficient to cover ${formatPaiseForMessage(remainingRequiredObligation)} of required payments on this card.`
    );
  }

  if (isPastDueWithUnpaidMinimum) {
    reasonCodes.push(REASON_CODES.PAST_DUE_MINIMUM_WARNING);
    explanations.push(
      `This card's due date (${state.card.dueDate}) is before the evaluation date and still has unpaid minimum obligation.`
    );
  }

  if (state.creditHealthDiscretionary > 0) {
    reasonCodes.push(REASON_CODES.CREDIT_HEALTH_OPTIMIZATION);
    if (strategy === STRATEGY_IDS.BALANCED) {
      explanations.push(
        `Allocates ${formatPaiseForMessage(state.creditHealthDiscretionary)} from the Credit Health First half to reduce your highest card utilization.`
      );
    } else {
      explanations.push(
        `Allocates an additional ${formatPaiseForMessage(state.creditHealthDiscretionary)} to reduce your highest card utilization.`
      );
    }
  }

  if (state.interestSavingsDiscretionary > 0) {
    reasonCodes.push(REASON_CODES.INTEREST_SAVINGS_OPTIMIZATION);
    if (strategy === STRATEGY_IDS.BALANCED) {
      explanations.push(
        `Allocates ${formatPaiseForMessage(state.interestSavingsDiscretionary)} from the Interest Savings First half towards your highest-interest eligible balance (${state.card.annualInterestRate}% APR).`
      );
    } else {
      explanations.push(
        `Allocates ${formatPaiseForMessage(state.interestSavingsDiscretionary)} towards your highest-interest eligible balance (${state.card.annualInterestRate}% APR).`
      );
    }
  }

  if (reasonCodes.length === 0) {
    reasonCodes.push(REASON_CODES.NO_ACTION_NEEDED);
    if (state.card.outstandingBalance === 0) {
      explanations.push('This card has no outstanding balance.');
    } else {
      explanations.push('No repayment allocated to this card under the selected strategy and budget.');
    }
  }

  return { reasonCodes, explanations };
}

/**
 * Computes a deterministic, budget-aware repayment plan for the given strategy.
 * Pure function: performs no database queries, writes, network calls, or input mutations.
 * All monetary inputs and outputs are integer paise (1 INR = 100 paise).
 *
 * @param {object} input
 * @param {Array<object>} input.cards Active credit card objects.
 * @param {number} input.budget Available repayment budget in integer paise.
 * @param {'credit_health_first'|'interest_savings_first'|'balanced'} input.strategy
 * @param {string|null} [input.evaluationDate] Optional ISO YYYY-MM-DD evaluation date.
 * @returns {object} Structured repayment recommendation and projected metrics.
 */
export function calculateRepaymentPlan(input) {
  const { cards, budget, strategy, evaluationDate } = validateRepaymentInput(input, {
    requireStrategy: true,
  });

  const currentTotalOutstanding = calculateTotalOutstanding(cards);
  const totalCreditLimit = calculateTotalCreditLimit(cards);
  const currentAvailableCredit = calculateAvailableCredit(totalCreditLimit, currentTotalOutstanding);
  const obligations = calculateRequiredObligations(cards);
  const currentOverallUtilization = calculateOverallUtilization(
    currentTotalOutstanding,
    totalCreditLimit
  );
  const currentHighestUtilization = calculateHighestIndividualUtilization(cards);

  const states = cards.map((card) => ({
    card,
    remainingBalance: card.outstandingBalance,
    overdueAllocated: 0,
    remainingMinimumAllocated: 0,
    creditHealthDiscretionary: 0,
    interestSavingsDiscretionary: 0,
  }));

  const warnings = [];
  const assumptions = [
    'Repayment strategies are transparent heuristics, not official credit bureau scoring algorithms.',
    'Estimated monthly interest savings use the simplified formula: repayment × APR / 1200, assuming the repaid balance would otherwise incur interest.',
    'Actual credit card interest depends on lender policies, billing cycles, interest-free periods, daily balances, and fees.',
    'Clearing overdue obligations does not erase historical missed payments; lender reporting dates affect when updated balances appear on credit reports.',
  ];

  // Check for past-due dates with inconsistent overdue reporting without inventing overdue amounts.
  if (evaluationDate) {
    for (const card of cards) {
      if (card.dueDate < evaluationDate && card.minimumDue > 0 && card.overdueAmount < card.minimumDue) {
        warnings.push(
          `${card.cardName} has a due date (${card.dueDate}) before evaluation date (${evaluationDate}), but reported overdue amount (${formatPaiseForMessage(card.overdueAmount)}) is less than minimum due (${formatPaiseForMessage(card.minimumDue)}). Engine uses explicitly reported overdue amounts only.`
        );
      }
    }
  }

  // Stage A & Stage B: required obligations across all strategies
  const budgetAfterRequired = allocateRequiredObligations(states, budget);

  const requiredObligationsCovered = states.reduce(
    (sum, s) => sum + s.overdueAllocated + s.remainingMinimumAllocated,
    0
  );
  const requiredPaymentShortfall = obligations.totalRequired - requiredObligationsCovered;
  const insufficientBudget = requiredPaymentShortfall > 0;
  const discretionaryBudget = insufficientBudget ? 0 : budgetAfterRequired;

  if (insufficientBudget) {
    warnings.push(
      `Available budget (${formatPaiseForMessage(budget)}) is insufficient to cover required obligations (${formatPaiseForMessage(obligations.totalRequired)}). Shortfall: ${formatPaiseForMessage(requiredPaymentShortfall)}. Discretionary optimization was skipped.`
    );
    warnings.push(
      'Partial payments may not prevent late fees, penalty interest, or negative credit bureau reporting. Contact the relevant lender(s) to discuss repayment options.'
    );
  } else if (discretionaryBudget > 0) {
    if (strategy === STRATEGY_IDS.CREDIT_HEALTH_FIRST) {
      const { allocations } = allocateCreditHealthFirstDiscretionary(states, discretionaryBudget);
      for (const state of states) {
        const alloc = allocations.get(state.card.id) ?? 0;
        if (alloc > 0) {
          state.creditHealthDiscretionary = alloc;
          state.remainingBalance -= alloc;
        }
      }
    } else if (strategy === STRATEGY_IDS.INTEREST_SAVINGS_FIRST) {
      const { allocations } = allocateInterestSavingsFirstDiscretionary(
        states,
        discretionaryBudget
      );
      for (const state of states) {
        const alloc = allocations.get(state.card.id) ?? 0;
        if (alloc > 0) {
          state.interestSavingsDiscretionary = alloc;
          state.remainingBalance -= alloc;
        }
      }
    } else if (strategy === STRATEGY_IDS.BALANCED) {
      // Odd-paise split policy: Credit Health First receives the extra 1 paisa.
      const interestHalf = Math.floor(discretionaryBudget / 2);
      const creditHealthHalf = discretionaryBudget - interestHalf;

      assumptions.push(
        'Balanced Strategy splits discretionary funds 50:50 (Credit Health First receives the extra 1 paisa when the discretionary budget is odd), recalculating balances between stages and redistributing any unused amount.'
      );

      // Stage 1: Credit Health First half
      const stage1 = allocateCreditHealthFirstDiscretionary(states, creditHealthHalf);
      for (const state of states) {
        const alloc = stage1.allocations.get(state.card.id) ?? 0;
        if (alloc > 0) {
          state.creditHealthDiscretionary = alloc;
          state.remainingBalance -= alloc;
        }
      }

      // Stage 2: Interest Savings First half + any unused Stage 1 budget
      const stage2Budget = interestHalf + stage1.remainingBudget;
      const stage2 = allocateInterestSavingsFirstDiscretionary(states, stage2Budget);
      for (const state of states) {
        const alloc = stage2.allocations.get(state.card.id) ?? 0;
        if (alloc > 0) {
          state.interestSavingsDiscretionary = alloc;
          state.remainingBalance -= alloc;
        }
      }
    }
  }

  // Reconcile simplified monthly interest savings across cards so per-card values sum to aggregate.
  const interestReconciliation = reconcileMonthlyInterestSavings(
    states.map((state) => ({
      cardId: state.card.id,
      dueDate: state.card.dueDate,
      repaymentPaise:
        state.overdueAllocated +
        state.remainingMinimumAllocated +
        state.creditHealthDiscretionary +
        state.interestSavingsDiscretionary,
      annualInterestRate: state.card.annualInterestRate,
    }))
  );

  const recommendations = states.map((state) => {
    const totalDiscretionaryAllocation =
      state.creditHealthDiscretionary + state.interestSavingsDiscretionary;
    const totalRecommendedRepayment =
      state.overdueAllocated + state.remainingMinimumAllocated + totalDiscretionaryAllocation;
    const remainingRequiredObligation =
      state.card.minimumDue - (state.overdueAllocated + state.remainingMinimumAllocated);
    const projectedOutstanding = state.card.outstandingBalance - totalRecommendedRepayment;
    const currentUtilization = calculateIndividualUtilization(
      state.card.outstandingBalance,
      state.card.creditLimit
    );
    const projectedUtilization = calculateIndividualUtilization(
      projectedOutstanding,
      state.card.creditLimit
    );
    const isPastDueWithUnpaidMinimum =
      Boolean(evaluationDate) &&
      state.card.dueDate < evaluationDate &&
      remainingRequiredObligation > 0;

    const { reasonCodes, explanations } = buildCardExplanations({
      state,
      strategy,
      remainingRequiredObligation,
      isPastDueWithUnpaidMinimum,
    });

    return {
      cardId: state.card.id,
      cardName: state.card.cardName,
      creditLimit: state.card.creditLimit,
      annualInterestRate: state.card.annualInterestRate,
      dueDate: state.card.dueDate,
      currentOutstanding: state.card.outstandingBalance,
      currentUtilization,
      overdueObligation: state.card.overdueAmount,
      minimumObligation: state.card.minimumDue,
      overdueRepaymentAllocation: state.overdueAllocated,
      remainingMinimumRepaymentAllocation: state.remainingMinimumAllocated,
      creditHealthFirstDiscretionaryAllocation: state.creditHealthDiscretionary,
      interestSavingsFirstDiscretionaryAllocation: state.interestSavingsDiscretionary,
      totalDiscretionaryAllocation,
      totalRecommendedRepayment,
      remainingRequiredObligation,
      projectedOutstanding,
      projectedUtilization,
      estimatedMonthlyInterestSavings: interestReconciliation.byCardId.get(state.card.id) ?? 0,
      reasonCodes,
      explanations,
    };
  });

  const totalAllocatedRepayment = recommendations.reduce(
    (sum, rec) => safeAdd(sum, rec.totalRecommendedRepayment, 'total allocated repayment'),
    0
  );
  const unusedBudget = budget - totalAllocatedRepayment;
  const projectedTotalOutstanding = currentTotalOutstanding - totalAllocatedRepayment;
  const projectedOverallUtilization = calculateOverallUtilization(
    projectedTotalOutstanding,
    totalCreditLimit
  );
  const projectedAvailableCredit = calculateAvailableCredit(
    totalCreditLimit,
    projectedTotalOutstanding
  );

  const projectedCardsView = recommendations.map((rec) => ({
    outstandingBalance: rec.projectedOutstanding,
    creditLimit: rec.creditLimit,
  }));
  const projectedHighestUtilization = calculateHighestIndividualUtilization(projectedCardsView);

  if (cards.length === 0) {
    warnings.push('No active credit cards provided; no repayment allocations generated.');
  } else if (currentTotalOutstanding === 0) {
    warnings.push('All active credit cards have zero outstanding balance; no repayment needed.');
  } else if (unusedBudget > 0 && projectedTotalOutstanding === 0) {
    assumptions.push(
      `All outstanding balances are fully covered with ${formatPaiseForMessage(unusedBudget)} remaining unused.`
    );
  }

  return {
    strategy,
    strategyLabel: STRATEGY_LABELS[strategy],
    currency: 'INR',
    monetaryUnit: 'paise',
    evaluationDate,
    budget,
    totalRequiredObligations: obligations.totalRequired,
    totalOverdueObligations: obligations.totalOverdue,
    requiredObligationsCovered,
    requiredPaymentShortfall,
    discretionaryBudget,
    totalAllocatedRepayment,
    unusedBudget,
    insufficientBudget,
    currentTotalOutstanding,
    projectedTotalOutstanding,
    totalCreditLimit,
    currentAvailableCredit,
    projectedAvailableCredit,
    currentOverallUtilization,
    projectedOverallUtilization,
    currentHighestUtilization,
    projectedHighestUtilization,
    estimatedMonthlyInterestSavings: interestReconciliation.totalSavings,
    warnings,
    assumptions,
    recommendations,
  };
}

/**
 * Evaluates all three strategies against the exact same original input state.
 * Performs no mutation or persistence.
 */
export function compareRepaymentStrategies({ cards, budget, evaluationDate = null } = {}) {
  const validated = validateRepaymentInput(
    { cards, budget, evaluationDate },
    { requireStrategy: false }
  );

  const results = {};
  for (const strategy of REPAYMENT_STRATEGIES) {
    results[strategy] = calculateRepaymentPlan({
      cards: validated.cards,
      budget: validated.budget,
      strategy,
      evaluationDate: validated.evaluationDate,
    });
  }

  return {
    currency: 'INR',
    monetaryUnit: 'paise',
    evaluationDate: validated.evaluationDate,
    budget: validated.budget,
    strategies: results,
  };
}
