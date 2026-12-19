import { daysBetweenIsoDates, getTodayIsoDate } from '../utils/dateUtils.js';
import { ConflictError, NotFoundError, ValidationError } from '../utils/errors.js';
import {
  calculateAvailableCredit,
  calculateIndividualUtilization,
  isValidIsoCalendarDate,
} from '../utils/financialCalculations.js';
import { computeCardVersion, computePortfolioVersion } from '../utils/portfolioVersion.js';
import { recordCreditHealthSnapshot } from './creditHealthService.js';

const ALLOWED_CARD_FIELDS = new Set([
  'cardName',
  'creditLimit',
  'outstandingBalance',
  'minimumDue',
  'overdueAmount',
  'annualInterestRate',
  'dueDate',
]);

const SENSITIVE_FIELD_NAMES = new Set([
  'cardNumber',
  'card_number',
  'cvv',
  'cvc',
  'pan',
  'panNumber',
  'pan_number',
  'pin',
  'password',
  'otp',
  'accountNumber',
  'account_number',
]);

export function parsePositiveIntId(rawId, resourceName = 'resource') {
  if (typeof rawId === 'number' && Number.isSafeInteger(rawId) && rawId > 0) {
    return rawId;
  }
  if (typeof rawId === 'string' && /^\d+$/.test(rawId.trim())) {
    const parsed = Number.parseInt(rawId.trim(), 10);
    if (Number.isSafeInteger(parsed) && parsed > 0) {
      return parsed;
    }
  }
  throw new ValidationError(`Invalid ${resourceName} ID: must be a positive integer.`);
}

export function mapCardRowToEngineInput(row) {
  return {
    id: Number(row.id),
    cardName: row.card_name,
    creditLimit: Number(row.credit_limit),
    outstandingBalance: Number(row.outstanding_balance),
    minimumDue: Number(row.minimum_due),
    overdueAmount: Number(row.overdue_amount),
    annualInterestRate: Number(row.annual_interest_rate),
    dueDate: row.due_date,
    isArchived: row.is_archived === 1,
  };
}

function derivePaymentStatus(card, todayIso) {
  if (card.outstandingBalance === 0) return 'paid_off';
  if (card.overdueAmount > 0) return 'overdue';
  if (card.minimumDue > 0 && card.dueDate < todayIso) return 'past_due';
  const daysUntilDue = daysBetweenIsoDates(todayIso, card.dueDate);
  if (card.minimumDue > 0 && daysUntilDue >= 0 && daysUntilDue <= 7) return 'due_soon';
  return 'current';
}

export function formatCardResponse(row, todayIso = getTodayIsoDate()) {
  const creditLimit = Number(row.credit_limit);
  const outstandingBalance = Number(row.outstanding_balance);
  const minimumDue = Number(row.minimum_due);
  const overdueAmount = Number(row.overdue_amount);
  const annualInterestRate = Number(row.annual_interest_rate);
  const availableCredit = calculateAvailableCredit(creditLimit, outstandingBalance);
  const utilization = calculateIndividualUtilization(outstandingBalance, creditLimit);
  const daysUntilDue = daysBetweenIsoDates(todayIso, row.due_date);
  const paymentStatus = derivePaymentStatus(
    { outstandingBalance, minimumDue, overdueAmount, dueDate: row.due_date },
    todayIso
  );

  return {
    id: Number(row.id),
    cardName: row.card_name,
    creditLimit,
    outstandingBalance,
    minimumDue,
    overdueAmount,
    annualInterestRate,
    dueDate: row.due_date,
    availableCredit,
    utilization,
    paymentStatus,
    daysUntilDue,
    isArchived: row.is_archived === 1,
    cardVersion: computeCardVersion(row),
    updatedAt: row.updated_at,
  };
}

function validateCardPayload(payload, { isUpdate = false, existingRow = null } = {}) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ValidationError('Request body must be a JSON object.');
  }

  const errors = [];
  for (const key of Object.keys(payload)) {
    if (SENSITIVE_FIELD_NAMES.has(key)) {
      errors.push(
        `Field "${key}" is not accepted. CreditPath never collects card numbers, CVVs, PANs, or banking credentials.`
      );
    } else if (!ALLOWED_CARD_FIELDS.has(key)) {
      errors.push(`Unsupported field "${key}".`);
    }
  }

  const merged = isUpdate
    ? {
        cardName: payload.cardName !== undefined ? payload.cardName : existingRow.card_name,
        creditLimit: payload.creditLimit !== undefined ? payload.creditLimit : Number(existingRow.credit_limit),
        outstandingBalance:
          payload.outstandingBalance !== undefined
            ? payload.outstandingBalance
            : Number(existingRow.outstanding_balance),
        minimumDue:
          payload.minimumDue !== undefined ? payload.minimumDue : Number(existingRow.minimum_due),
        overdueAmount:
          payload.overdueAmount !== undefined
            ? payload.overdueAmount
            : Number(existingRow.overdue_amount),
        annualInterestRate:
          payload.annualInterestRate !== undefined
            ? payload.annualInterestRate
            : Number(existingRow.annual_interest_rate),
        dueDate: payload.dueDate !== undefined ? payload.dueDate : existingRow.due_date,
      }
    : {
        cardName: payload.cardName,
        creditLimit: payload.creditLimit,
        outstandingBalance: payload.outstandingBalance,
        minimumDue: payload.minimumDue ?? 0,
        overdueAmount: payload.overdueAmount ?? 0,
        annualInterestRate: payload.annualInterestRate,
        dueDate: payload.dueDate,
      };

  if (typeof merged.cardName !== 'string' || merged.cardName.trim().length === 0) {
    errors.push('cardName must be a non-empty string.');
  }
  if (!Number.isSafeInteger(merged.creditLimit) || merged.creditLimit <= 0) {
    errors.push('creditLimit must be a strictly positive safe integer in paise.');
  }
  if (!Number.isSafeInteger(merged.outstandingBalance) || merged.outstandingBalance < 0) {
    errors.push('outstandingBalance must be a non-negative safe integer in paise.');
  }
  if (!Number.isSafeInteger(merged.minimumDue) || merged.minimumDue < 0) {
    errors.push('minimumDue must be a non-negative safe integer in paise.');
  } else if (
    Number.isSafeInteger(merged.outstandingBalance) &&
    merged.outstandingBalance >= 0 &&
    merged.minimumDue > merged.outstandingBalance
  ) {
    errors.push('minimumDue cannot exceed outstandingBalance.');
  }
  if (!Number.isSafeInteger(merged.overdueAmount) || merged.overdueAmount < 0) {
    errors.push('overdueAmount must be a non-negative safe integer in paise.');
  } else if (
    Number.isSafeInteger(merged.minimumDue) &&
    merged.minimumDue >= 0 &&
    merged.overdueAmount > merged.minimumDue
  ) {
    errors.push('overdueAmount cannot exceed minimumDue.');
  }
  if (
    typeof merged.annualInterestRate !== 'number' ||
    !Number.isFinite(merged.annualInterestRate) ||
    merged.annualInterestRate < 0 ||
    merged.annualInterestRate > 100
  ) {
    errors.push('annualInterestRate must be a finite number between 0 and 100.');
  }
  if (!isValidIsoCalendarDate(merged.dueDate)) {
    errors.push('dueDate must be a valid calendar date in ISO YYYY-MM-DD format.');
  }

  if (errors.length > 0) {
    throw new ValidationError(`Invalid credit card data: ${errors[0]}`, errors);
  }

  return {
    cardName: merged.cardName.trim(),
    creditLimit: merged.creditLimit,
    outstandingBalance: merged.outstandingBalance,
    minimumDue: merged.minimumDue,
    overdueAmount: merged.overdueAmount,
    annualInterestRate: merged.annualInterestRate,
    dueDate: merged.dueDate,
  };
}

export function getActiveCardRows(db, userId) {
  return db
    .prepare(
      `SELECT id, user_id, card_name, credit_limit, outstanding_balance,
              minimum_due, overdue_amount, annual_interest_rate, due_date,
              is_archived, archived_at, updated_at
       FROM credit_cards
       WHERE user_id = ? AND is_archived = 0
       ORDER BY id ASC`
    )
    .all(userId);
}

/**
 * Marks pending actions in active plans as stale after an unrelated portfolio edit
 * (adding or editing a card's financially relevant fields).
 */
function markActivePlanPendingActionsStale(db, userId) {
  const result = db
    .prepare(
      `UPDATE repayment_actions
       SET status = 'stale'
       WHERE status = 'pending'
         AND plan_id IN (
           SELECT id FROM repayment_plans WHERE user_id = ? AND status = 'active'
         )`
    )
    .run(userId);
  return result.changes;
}

export function listActiveCards(db, userId, todayIso = getTodayIsoDate()) {
  const rows = getActiveCardRows(db, userId);
  return {
    currency: 'INR',
    monetaryUnit: 'paise',
    portfolioVersion: computePortfolioVersion(rows),
    cards: rows.map((row) => formatCardResponse(row, todayIso)),
  };
}

export function createCard(db, userId, payload, todayIso = getTodayIsoDate()) {
  const validated = validateCardPayload(payload, { isUpdate: false });
  const nowIso = new Date().toISOString();

  const transaction = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO credit_cards (
           user_id, card_name, credit_limit, outstanding_balance,
           minimum_due, overdue_amount, annual_interest_rate, due_date,
           is_archived, archived_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?)`
      )
      .run(
        userId,
        validated.cardName,
        validated.creditLimit,
        validated.outstandingBalance,
        validated.minimumDue,
        validated.overdueAmount,
        validated.annualInterestRate,
        validated.dueDate,
        nowIso
      );

    markActivePlanPendingActionsStale(db, userId);
    recordCreditHealthSnapshot(db, userId, nowIso);

    const createdRow = db
      .prepare('SELECT * FROM credit_cards WHERE id = ? AND user_id = ?')
      .get(info.lastInsertRowid, userId);
    const activeRows = getActiveCardRows(db, userId);

    return {
      currency: 'INR',
      monetaryUnit: 'paise',
      portfolioVersion: computePortfolioVersion(activeRows),
      card: formatCardResponse(createdRow, todayIso),
    };
  });

  return transaction();
}

export function updateCard(db, userId, rawCardId, payload, todayIso = getTodayIsoDate()) {
  const cardId = parsePositiveIntId(rawCardId, 'card');
  const nowIso = new Date().toISOString();

  const transaction = db.transaction(() => {
    const existingRow = db
      .prepare('SELECT * FROM credit_cards WHERE id = ? AND user_id = ? AND is_archived = 0')
      .get(cardId, userId);

    if (!existingRow) {
      throw new NotFoundError(`Active credit card ${cardId} not found.`, 'CARD_NOT_FOUND');
    }

    const validated = validateCardPayload(payload, { isUpdate: true, existingRow });
    const financialFieldChanged =
      validated.creditLimit !== Number(existingRow.credit_limit) ||
      validated.outstandingBalance !== Number(existingRow.outstanding_balance) ||
      validated.minimumDue !== Number(existingRow.minimum_due) ||
      validated.overdueAmount !== Number(existingRow.overdue_amount) ||
      validated.annualInterestRate !== Number(existingRow.annual_interest_rate) ||
      validated.dueDate !== existingRow.due_date;

    db.prepare(
      `UPDATE credit_cards
       SET card_name = ?, credit_limit = ?, outstanding_balance = ?,
           minimum_due = ?, overdue_amount = ?, annual_interest_rate = ?,
           due_date = ?, updated_at = ?
       WHERE id = ? AND user_id = ? AND is_archived = 0`
    ).run(
      validated.cardName,
      validated.creditLimit,
      validated.outstandingBalance,
      validated.minimumDue,
      validated.overdueAmount,
      validated.annualInterestRate,
      validated.dueDate,
      nowIso,
      cardId,
      userId
    );

    let invalidatedPendingActionCount = 0;
    if (financialFieldChanged) {
      invalidatedPendingActionCount = markActivePlanPendingActionsStale(db, userId);
      recordCreditHealthSnapshot(db, userId, nowIso);
    }

    const updatedRow = db
      .prepare('SELECT * FROM credit_cards WHERE id = ? AND user_id = ?')
      .get(cardId, userId);
    const activeRows = getActiveCardRows(db, userId);

    return {
      currency: 'INR',
      monetaryUnit: 'paise',
      portfolioVersion: computePortfolioVersion(activeRows),
      invalidatedPendingActionCount,
      card: formatCardResponse(updatedRow, todayIso),
    };
  });

  return transaction();
}

export function archiveCard(db, userId, rawCardId) {
  const cardId = parsePositiveIntId(rawCardId, 'card');
  const nowIso = new Date().toISOString();

  const transaction = db.transaction(() => {
    const existingRow = db
      .prepare('SELECT * FROM credit_cards WHERE id = ? AND user_id = ? AND is_archived = 0')
      .get(cardId, userId);

    if (!existingRow) {
      throw new NotFoundError(`Active credit card ${cardId} not found.`, 'CARD_NOT_FOUND');
    }

    if (Number(existingRow.outstanding_balance) > 0) {
      throw new ConflictError(
        `Cannot archive ${existingRow.card_name} while it has an outstanding balance. Resolve outstanding obligations first.`,
        'CARD_HAS_BALANCE'
      );
    }

    const pendingCountRow = db
      .prepare(
        `SELECT COUNT(*) AS count
         FROM repayment_actions ra
         INNER JOIN repayment_plans rp ON rp.id = ra.plan_id
         WHERE ra.card_id = ? AND rp.user_id = ? AND rp.status = 'active' AND ra.status = 'pending'`
      )
      .get(cardId, userId);

    if (Number(pendingCountRow.count) > 0) {
      throw new ConflictError(
        `Cannot archive ${existingRow.card_name} while it has pending repayment actions in an active plan.`,
        'CARD_HAS_PENDING_ACTIONS'
      );
    }

    db.prepare(
      `UPDATE credit_cards
       SET is_archived = 1, archived_at = ?, updated_at = ?
       WHERE id = ? AND user_id = ? AND is_archived = 0`
    ).run(nowIso, nowIso, cardId, userId);

    markActivePlanPendingActionsStale(db, userId);
    recordCreditHealthSnapshot(db, userId, nowIso);

    const activeRows = getActiveCardRows(db, userId);
    return {
      archived: true,
      cardId,
      cardName: existingRow.card_name,
      archivedAt: nowIso,
      portfolioVersion: computePortfolioVersion(activeRows),
    };
  });

  return transaction();
}
