import { ValidationError } from './errors.js';

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validates that a string is a real Gregorian calendar date in ISO YYYY-MM-DD format.
 */
export function isValidIsoCalendarDate(value) {
  if (typeof value !== 'string' || !ISO_DATE_PATTERN.test(value)) {
    return false;
  }

  const [yearStr, monthStr, dayStr] = value.split('-');
  const year = Number.parseInt(yearStr, 10);
  const month = Number.parseInt(monthStr, 10);
  const day = Number.parseInt(dayStr, 10);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

/**
 * Adds two integers and throws a ValidationError if the result exceeds safe integer bounds.
 */
export function safeAdd(a, b, label = 'aggregate monetary value') {
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b)) {
    throw new ValidationError(`Non-safe integer encountered while computing ${label}.`);
  }

  const sum = a + b;
  if (!Number.isSafeInteger(sum)) {
    throw new ValidationError(`${label} exceeds JavaScript safe integer limits.`);
  }

  return sum;
}

/**
 * Deterministic comparator for card IDs (numeric order when both are numbers,
 * otherwise code-unit lexicographical order to avoid locale variance).
 */
export function compareCardIds(a, b) {
  if (typeof a === 'number' && typeof b === 'number') {
    return a - b;
  }

  const strA = String(a);
  const strB = String(b);
  if (strA < strB) return -1;
  if (strA > strB) return 1;
  return 0;
}

/**
 * Compares two non-negative rational utilizations (balA / limitA) vs (balB / limitB)
 * using exact BigInt cross-multiplication to eliminate floating-point drift.
 * Returns positive if A > B, negative if A < B, 0 if equal.
 */
export function compareUtilizationExact(balA, limitA, balB, limitB) {
  const left = BigInt(balA) * BigInt(limitB);
  const right = BigInt(balB) * BigInt(limitA);
  if (left > right) return 1;
  if (left < right) return -1;
  return 0;
}

/**
 * Individual card utilization as a percentage (may exceed 100 for over-limit balances).
 * Throws if creditLimit is not a strictly positive safe integer.
 */
export function calculateIndividualUtilization(outstandingBalance, creditLimit) {
  if (!Number.isSafeInteger(outstandingBalance) || outstandingBalance < 0) {
    throw new ValidationError('outstandingBalance must be a non-negative safe integer in paise.');
  }
  if (!Number.isSafeInteger(creditLimit) || creditLimit <= 0) {
    throw new ValidationError('creditLimit must be a strictly positive safe integer in paise.');
  }

  return (outstandingBalance / creditLimit) * 100;
}

/**
 * Overall portfolio utilization as a percentage: sum(outstanding) / sum(limit) * 100.
 * Never averages individual percentages.
 * Returns null when totalCreditLimit is 0 (empty portfolio) to avoid division by zero.
 */
export function calculateOverallUtilization(totalOutstanding, totalCreditLimit) {
  if (!Number.isSafeInteger(totalOutstanding) || totalOutstanding < 0) {
    throw new ValidationError('totalOutstanding must be a non-negative safe integer in paise.');
  }
  if (!Number.isSafeInteger(totalCreditLimit) || totalCreditLimit < 0) {
    throw new ValidationError('totalCreditLimit must be a non-negative safe integer in paise.');
  }

  if (totalCreditLimit === 0) {
    return null;
  }

  return (totalOutstanding / totalCreditLimit) * 100;
}

export function calculateTotalOutstanding(cards) {
  return cards.reduce(
    (sum, card) => safeAdd(sum, card.outstandingBalance, 'total outstanding balance'),
    0
  );
}

export function calculateTotalCreditLimit(cards) {
  return cards.reduce((sum, card) => safeAdd(sum, card.creditLimit, 'total credit limit'), 0);
}

export function calculateAvailableCredit(totalCreditLimit, totalOutstanding) {
  if (!Number.isSafeInteger(totalCreditLimit) || totalCreditLimit < 0) {
    throw new ValidationError('totalCreditLimit must be a non-negative safe integer in paise.');
  }
  if (!Number.isSafeInteger(totalOutstanding) || totalOutstanding < 0) {
    throw new ValidationError('totalOutstanding must be a non-negative safe integer in paise.');
  }

  return Math.max(0, totalCreditLimit - totalOutstanding);
}

/**
 * Calculates required payment obligations across a list of cards.
 * Overdue amount is strictly a subset of minimum due (never double-counted).
 */
export function calculateRequiredObligations(cards) {
  let totalRequired = 0;
  let totalOverdue = 0;
  let totalRemainingMinimum = 0;

  const cardObligations = cards.map((card) => {
    const overdueObligation = card.overdueAmount;
    const minimumObligation = card.minimumDue;
    const remainingMinimumObligation = minimumObligation - overdueObligation;

    totalRequired = safeAdd(totalRequired, minimumObligation, 'total required obligations');
    totalOverdue = safeAdd(totalOverdue, overdueObligation, 'total overdue obligations');
    totalRemainingMinimum = safeAdd(
      totalRemainingMinimum,
      remainingMinimumObligation,
      'total remaining minimum obligations'
    );

    return {
      cardId: card.id,
      overdueObligation,
      minimumObligation,
      remainingMinimumObligation,
    };
  });

  return {
    totalRequired,
    totalOverdue,
    totalRemainingMinimum,
    cardObligations,
  };
}

/**
 * Returns the highest individual card utilization percentage across cards.
 * Returns null for an empty portfolio.
 */
export function calculateHighestIndividualUtilization(cards) {
  if (!Array.isArray(cards) || cards.length === 0) {
    return null;
  }

  let bestCard = cards[0];
  for (let i = 1; i < cards.length; i += 1) {
    if (
      compareUtilizationExact(
        cards[i].outstandingBalance,
        cards[i].creditLimit,
        bestCard.outstandingBalance,
        bestCard.creditLimit
      ) > 0
    ) {
      bestCard = cards[i];
    }
  }

  return calculateIndividualUtilization(bestCard.outstandingBalance, bestCard.creditLimit);
}

/**
 * Unrounded simplified monthly interest savings in paise:
 * repaymentPaise * annualInterestRate / 1200.
 */
export function calculateMonthlyInterestSavingsExact(repaymentPaise, annualInterestRate) {
  if (!Number.isSafeInteger(repaymentPaise) || repaymentPaise < 0) {
    throw new ValidationError('repaymentPaise must be a non-negative safe integer in paise.');
  }
  if (
    typeof annualInterestRate !== 'number' ||
    !Number.isFinite(annualInterestRate) ||
    annualInterestRate < 0 ||
    annualInterestRate > 100
  ) {
    throw new ValidationError('annualInterestRate must be a finite number between 0 and 100.');
  }

  return (repaymentPaise * annualInterestRate) / 1200;
}

/**
 * Rounded simplified monthly interest savings in integer paise.
 */
export function calculateMonthlyInterestSavings(repaymentPaise, annualInterestRate) {
  return Math.round(calculateMonthlyInterestSavingsExact(repaymentPaise, annualInterestRate));
}

/**
 * Rounds aggregate estimated monthly interest savings once and reconciles integer
 * per-card estimates via largest-remainder allocation so that the sum of per-card
 * savings always equals totalSavings exactly.
 */
export function reconcileMonthlyInterestSavings(entries) {
  const exactItems = entries.map((entry) => {
    const exact = calculateMonthlyInterestSavingsExact(
      entry.repaymentPaise,
      entry.annualInterestRate
    );
    const floored = Math.floor(exact);
    return {
      cardId: entry.cardId,
      dueDate: entry.dueDate ?? '',
      exact,
      allocated: floored,
      remainder: exact - floored,
    };
  });

  const exactTotal = exactItems.reduce((sum, item) => sum + item.exact, 0);
  const totalSavings = Math.round(exactTotal);
  const flooredTotal = exactItems.reduce((sum, item) => sum + item.allocated, 0);
  let residual = totalSavings - flooredTotal;

  if (residual > 0) {
    const ranked = [...exactItems].sort((a, b) => {
      if (b.remainder !== a.remainder) return b.remainder - a.remainder;
      if (b.exact !== a.exact) return b.exact - a.exact;
      if (a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? -1 : 1;
      return compareCardIds(a.cardId, b.cardId);
    });

    for (let i = 0; i < residual && i < ranked.length; i += 1) {
      ranked[i].allocated += 1;
    }
  } else if (residual < 0) {
    // Only possible if floating-point representation nudged exactTotal slightly below flooredTotal.
    const ranked = [...exactItems]
      .filter((item) => item.allocated > 0)
      .sort((a, b) => {
        if (a.remainder !== b.remainder) return a.remainder - b.remainder;
        if (a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? -1 : 1;
        return compareCardIds(a.cardId, b.cardId);
      });

    for (let i = 0; i < -residual && i < ranked.length; i += 1) {
      ranked[i].allocated -= 1;
    }
  }

  const byCardId = new Map();
  for (const item of exactItems) {
    byCardId.set(item.cardId, item.allocated);
  }

  return {
    totalSavings,
    exactTotal,
    byCardId,
  };
}
