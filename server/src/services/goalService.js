import { daysBetweenIsoDates, getTodayIsoDate } from '../utils/dateUtils.js';
import { NotFoundError, ValidationError } from '../utils/errors.js';
import {
  calculateOverallUtilization,
  calculateTotalCreditLimit,
  calculateTotalOutstanding,
  isValidIsoCalendarDate,
} from '../utils/financialCalculations.js';
import { getActiveCardRows, mapCardRowToEngineInput, parsePositiveIntId } from './cardService.js';

export const SUPPORTED_GOAL_TYPES = Object.freeze([
  'car_loan',
  'home_loan',
  'personal_loan',
  'education_loan',
  'business_loan',
  'other',
]);

const ALLOWED_GOAL_FIELDS = new Set([
  'goalType',
  'targetLoanAmount',
  'targetDate',
  'targetUtilization',
  'loanTenureMonths',
]);

const MAX_LOAN_TENURE_MONTHS = 480;

function validateGoalPayload(payload, { isUpdate = false, existingRow = null } = {}) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ValidationError('Request body must be a JSON object.');
  }

  const errors = [];
  for (const key of Object.keys(payload)) {
    if (!ALLOWED_GOAL_FIELDS.has(key)) {
      errors.push(`Unsupported field "${key}".`);
    }
  }

  const merged = isUpdate
    ? {
        goalType: payload.goalType !== undefined ? payload.goalType : existingRow.goal_type,
        targetLoanAmount:
          payload.targetLoanAmount !== undefined
            ? payload.targetLoanAmount
            : Number(existingRow.target_loan_amount),
        targetDate: payload.targetDate !== undefined ? payload.targetDate : existingRow.target_date,
        targetUtilization:
          payload.targetUtilization !== undefined
            ? payload.targetUtilization
            : Number(existingRow.target_utilization),
        loanTenureMonths:
          payload.loanTenureMonths !== undefined
            ? payload.loanTenureMonths
            : Number(existingRow.loan_tenure_months),
      }
    : {
        goalType: payload.goalType,
        targetLoanAmount: payload.targetLoanAmount,
        targetDate: payload.targetDate,
        targetUtilization: payload.targetUtilization,
        loanTenureMonths: payload.loanTenureMonths,
      };

  if (typeof merged.goalType !== 'string' || !SUPPORTED_GOAL_TYPES.includes(merged.goalType)) {
    errors.push(`goalType must be one of: ${SUPPORTED_GOAL_TYPES.join(', ')}.`);
  }
  if (!Number.isSafeInteger(merged.targetLoanAmount) || merged.targetLoanAmount <= 0) {
    errors.push('targetLoanAmount must be a strictly positive safe integer in paise.');
  }
  if (!isValidIsoCalendarDate(merged.targetDate)) {
    errors.push('targetDate must be a valid calendar date in ISO YYYY-MM-DD format.');
  }
  if (
    typeof merged.targetUtilization !== 'number' ||
    !Number.isFinite(merged.targetUtilization) ||
    merged.targetUtilization <= 0 ||
    merged.targetUtilization > 100
  ) {
    errors.push('targetUtilization must be a finite number greater than 0 and at most 100.');
  }
  if (
    !Number.isSafeInteger(merged.loanTenureMonths) ||
    merged.loanTenureMonths <= 0 ||
    merged.loanTenureMonths > MAX_LOAN_TENURE_MONTHS
  ) {
    errors.push(`loanTenureMonths must be an integer between 1 and ${MAX_LOAN_TENURE_MONTHS}.`);
  }

  if (errors.length > 0) {
    throw new ValidationError(`Invalid financial goal data: ${errors[0]}`, errors);
  }

  return merged;
}

export function buildGoalWithProgress(goalRow, cards, monthlyRepaymentBudget, evaluationDate) {
  const totalCreditLimit = calculateTotalCreditLimit(cards);
  const totalOutstanding = calculateTotalOutstanding(cards);
  const currentOverallUtilization = calculateOverallUtilization(totalOutstanding, totalCreditLimit);
  const targetUtilization = Number(goalRow.target_utilization);

  const hasCards = totalCreditLimit > 0;
  const targetOutstanding = hasCards
    ? Math.round((totalCreditLimit * targetUtilization) / 100)
    : 0;
  const requiredBalanceReduction = hasCards
    ? Math.max(0, totalOutstanding - targetOutstanding)
    : 0;
  const isTargetAchieved = hasCards && requiredBalanceReduction === 0;

  let estimatedMonthsToTarget = null;
  if (hasCards) {
    if (isTargetAchieved) {
      estimatedMonthsToTarget = 0;
    } else if (monthlyRepaymentBudget > 0) {
      estimatedMonthsToTarget = Math.ceil(requiredBalanceReduction / monthlyRepaymentBudget);
    }
  }

  let utilizationProgressPercent = null;
  if (hasCards) {
    if (isTargetAchieved) {
      utilizationProgressPercent = 100;
    } else if (totalOutstanding > 0 && currentOverallUtilization > 0) {
      utilizationProgressPercent = Number(
        Math.min(100, (targetUtilization / currentOverallUtilization) * 100).toFixed(2)
      );
    }
  }

  const daysUntilTargetDate = daysBetweenIsoDates(evaluationDate, goalRow.target_date);
  const isExpired = daysUntilTargetDate < 0;
  const estimatedMonthsRemainingUntilTargetDate = isExpired
    ? 0
    : Math.max(1, Math.ceil(daysUntilTargetDate / 30));

  let budgetAppearsSufficientForTargetDate = null;
  if (hasCards && estimatedMonthsToTarget !== null) {
    if (isTargetAchieved) {
      budgetAppearsSufficientForTargetDate = true;
    } else if (isExpired) {
      budgetAppearsSufficientForTargetDate = false;
    } else {
      budgetAppearsSufficientForTargetDate =
        estimatedMonthsToTarget <= estimatedMonthsRemainingUntilTargetDate;
    }
  }

  return {
    id: Number(goalRow.id),
    goalType: goalRow.goal_type,
    targetLoanAmount: Number(goalRow.target_loan_amount),
    targetDate: goalRow.target_date,
    targetUtilization,
    loanTenureMonths: Number(goalRow.loan_tenure_months),
    progress: {
      evaluationDate,
      monthlyRepaymentBudget,
      hasActiveCards: hasCards,
      totalCreditLimit,
      currentTotalOutstanding: totalOutstanding,
      currentOverallUtilization,
      targetOutstanding,
      requiredBalanceReduction,
      utilizationProgressPercent,
      isTargetAchieved,
      estimatedMonthsToTarget,
      daysUntilTargetDate,
      isExpired,
      status: isTargetAchieved ? 'achieved' : isExpired ? 'expired' : 'in_progress',
      budgetAppearsSufficientForTargetDate,
    },
    disclosures: [
      'A 30% utilization target is a general guideline, not a guaranteed credit scoring threshold.',
      'Estimated timelines assume no additional spending, interest charges, or fees.',
      'Achieving a utilization target does not guarantee loan approval or lower interest rates.',
    ],
  };
}

export function getGoalsSummary(db, userId, evaluationDate = getTodayIsoDate()) {
  const userRow = db
    .prepare('SELECT monthly_repayment_budget FROM users WHERE id = ?')
    .get(userId);
  const monthlyRepaymentBudget = userRow ? Number(userRow.monthly_repayment_budget) : 0;

  const cards = getActiveCardRows(db, userId).map(mapCardRowToEngineInput);
  const goalRows = db
    .prepare('SELECT * FROM financial_goals WHERE user_id = ? ORDER BY id DESC')
    .all(userId);

  const goals = goalRows.map((row) =>
    buildGoalWithProgress(row, cards, monthlyRepaymentBudget, evaluationDate)
  );

  return {
    currency: 'INR',
    monetaryUnit: 'paise',
    supportedGoalTypes: [...SUPPORTED_GOAL_TYPES],
    activeGoal: goals[0] ?? null,
    goals,
  };
}

export function createGoal(db, userId, payload, evaluationDate = getTodayIsoDate()) {
  const validated = validateGoalPayload(payload, { isUpdate: false });
  const info = db
    .prepare(
      `INSERT INTO financial_goals (
         user_id, goal_type, target_loan_amount, target_date,
         target_utilization, loan_tenure_months
       ) VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(
      userId,
      validated.goalType,
      validated.targetLoanAmount,
      validated.targetDate,
      validated.targetUtilization,
      validated.loanTenureMonths
    );

  const goalRow = db
    .prepare('SELECT * FROM financial_goals WHERE id = ? AND user_id = ?')
    .get(info.lastInsertRowid, userId);
  const userRow = db
    .prepare('SELECT monthly_repayment_budget FROM users WHERE id = ?')
    .get(userId);
  const cards = getActiveCardRows(db, userId).map(mapCardRowToEngineInput);

  return {
    currency: 'INR',
    monetaryUnit: 'paise',
    goal: buildGoalWithProgress(
      goalRow,
      cards,
      userRow ? Number(userRow.monthly_repayment_budget) : 0,
      evaluationDate
    ),
  };
}

export function updateGoal(db, userId, rawGoalId, payload, evaluationDate = getTodayIsoDate()) {
  const goalId = parsePositiveIntId(rawGoalId, 'goal');
  const existingRow = db
    .prepare('SELECT * FROM financial_goals WHERE id = ? AND user_id = ?')
    .get(goalId, userId);

  if (!existingRow) {
    throw new NotFoundError(`Financial goal ${goalId} not found.`, 'GOAL_NOT_FOUND');
  }

  const validated = validateGoalPayload(payload, { isUpdate: true, existingRow });
  db.prepare(
    `UPDATE financial_goals
     SET goal_type = ?, target_loan_amount = ?, target_date = ?,
         target_utilization = ?, loan_tenure_months = ?
     WHERE id = ? AND user_id = ?`
  ).run(
    validated.goalType,
    validated.targetLoanAmount,
    validated.targetDate,
    validated.targetUtilization,
    validated.loanTenureMonths,
    goalId,
    userId
  );

  const updatedRow = db
    .prepare('SELECT * FROM financial_goals WHERE id = ? AND user_id = ?')
    .get(goalId, userId);
  const userRow = db
    .prepare('SELECT monthly_repayment_budget FROM users WHERE id = ?')
    .get(userId);
  const cards = getActiveCardRows(db, userId).map(mapCardRowToEngineInput);

  return {
    currency: 'INR',
    monetaryUnit: 'paise',
    goal: buildGoalWithProgress(
      updatedRow,
      cards,
      userRow ? Number(userRow.monthly_repayment_budget) : 0,
      evaluationDate
    ),
  };
}
