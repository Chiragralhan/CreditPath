import { getTodayIsoDate } from '../utils/dateUtils.js';
import { ConflictError, NotFoundError, ValidationError } from '../utils/errors.js';
import { isValidIsoCalendarDate } from '../utils/financialCalculations.js';
import { computeCardVersion, computePortfolioVersion } from '../utils/portfolioVersion.js';
import { getActiveCardRows, mapCardRowToEngineInput, parsePositiveIntId } from './cardService.js';
import { recordCreditHealthSnapshot } from './creditHealthService.js';
import {
  calculateRepaymentPlan,
  compareRepaymentStrategies,
  REPAYMENT_STRATEGIES,
} from './repaymentEngine.js';

function safeJsonParse(raw, fallback) {
  if (typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function resolveEvaluationDate(evaluationDate) {
  if (evaluationDate === undefined || evaluationDate === null) {
    return getTodayIsoDate();
  }
  if (!isValidIsoCalendarDate(evaluationDate)) {
    throw new ValidationError('evaluationDate must be a valid calendar date in ISO YYYY-MM-DD format.');
  }
  return evaluationDate;
}

function formatActionRow(row, livePortfolioVersion, planRow) {
  const cardIsArchived = row.is_archived === 1;
  const liveCardVersion = computeCardVersion({
    id: row.card_id,
    credit_limit: row.credit_limit,
    outstanding_balance: row.outstanding_balance,
    minimum_due: row.minimum_due,
    overdue_amount: row.overdue_amount,
    annual_interest_rate: row.annual_interest_rate,
    due_date: row.due_date,
    is_archived: row.is_archived,
  });

  const versionMismatch =
    row.status === 'pending' &&
    planRow.status === 'active' &&
    ((planRow.portfolio_version && planRow.portfolio_version !== livePortfolioVersion) ||
      (row.expected_card_version && row.expected_card_version !== liveCardVersion) ||
      cardIsArchived);

  return {
    id: Number(row.id),
    planId: Number(row.plan_id),
    cardId: Number(row.card_id),
    cardName: row.card_name,
    cardIsArchived,
    recommendedAmount: Number(row.recommended_amount),
    completedAmount: Number(row.completed_amount),
    overdueAllocated: Number(row.overdue_allocated ?? 0),
    remainingMinimumAllocated: Number(row.remaining_minimum_allocated ?? 0),
    creditHealthDiscretionary: Number(row.credit_health_discretionary ?? 0),
    interestSavingsDiscretionary: Number(row.interest_savings_discretionary ?? 0),
    reason: row.reason,
    reasonCodes: safeJsonParse(row.reason_codes_json, []),
    status: row.status,
    isStale: row.status === 'stale' || versionMismatch,
    completedAt: row.completed_at,
  };
}

function fetchActionsForPlan(db, planRow, livePortfolioVersion) {
  const rows = db
    .prepare(
      `SELECT ra.*, cc.card_name, cc.credit_limit, cc.outstanding_balance,
              cc.minimum_due, cc.overdue_amount, cc.annual_interest_rate,
              cc.due_date, cc.is_archived
       FROM repayment_actions ra
       INNER JOIN credit_cards cc ON cc.id = ra.card_id
       WHERE ra.plan_id = ?
       ORDER BY ra.id ASC`
    )
    .all(planRow.id);

  return rows.map((row) => formatActionRow(row, livePortfolioVersion, planRow));
}

function formatPlanSummary(planRow, actions) {
  const completedActions = actions.filter((a) => a.status === 'completed');
  const pendingActions = actions.filter((a) => a.status === 'pending');
  const staleActions = actions.filter((a) => a.isStale);
  const completedAmountTotal = completedActions.reduce((sum, a) => sum + a.completedAmount, 0);
  const pendingAmountTotal = pendingActions.reduce((sum, a) => sum + a.recommendedAmount, 0);

  return {
    id: Number(planRow.id),
    currency: 'INR',
    monetaryUnit: 'paise',
    budget: Number(planRow.budget),
    strategy: planRow.strategy,
    totalAllocated: Number(planRow.total_allocated),
    initialUtilization: Number(planRow.initial_utilization),
    projectedUtilization: Number(planRow.projected_utilization),
    requiredObligationsCovered: Number(planRow.required_obligations_covered ?? 0),
    requiredPaymentShortfall: Number(planRow.required_payment_shortfall ?? 0),
    discretionaryBudget: Number(planRow.discretionary_budget ?? 0),
    estimatedMonthlyInterestSavings: Number(planRow.estimated_monthly_interest_savings ?? 0),
    warnings: safeJsonParse(planRow.warnings_json, []),
    portfolioVersion: planRow.portfolio_version,
    evaluationDate: planRow.evaluation_date,
    status: planRow.status,
    createdAt: planRow.created_at,
    progress: {
      totalActionCount: actions.length,
      completedActionCount: completedActions.length,
      pendingActionCount: pendingActions.length,
      staleActionCount: staleActions.length,
      completedAmountTotal,
      pendingAmountTotal,
      hasStaleActions: staleActions.length > 0,
    },
  };
}

/**
 * Authoritative read-only simulation using live active cards from SQLite.
 * Client-supplied card balances, APRs, or allocations are strictly ignored.
 * Never persists any database state.
 */
export function simulateRepaymentPlans(db, userId, payload = {}) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ValidationError('Request body must be a JSON object.');
  }

  const { budget, strategy, evaluationDate } = payload;
  if (!Number.isSafeInteger(budget) || budget < 0) {
    throw new ValidationError('budget must be a non-negative safe integer in paise.');
  }
  if (strategy !== undefined && strategy !== null) {
    if (typeof strategy !== 'string' || !REPAYMENT_STRATEGIES.includes(strategy)) {
      throw new ValidationError(`strategy must be one of: ${REPAYMENT_STRATEGIES.join(', ')}.`);
    }
  }

  const resolvedDate = resolveEvaluationDate(evaluationDate);
  const activeRows = getActiveCardRows(db, userId);
  const engineCards = activeRows.map(mapCardRowToEngineInput);
  const portfolioVersion = computePortfolioVersion(activeRows);

  if (strategy !== undefined && strategy !== null) {
    const plan = calculateRepaymentPlan({
      cards: engineCards,
      budget,
      strategy,
      evaluationDate: resolvedDate,
    });
    return {
      isSimulation: true,
      mode: 'single',
      currency: 'INR',
      monetaryUnit: 'paise',
      portfolioVersion,
      evaluationDate: resolvedDate,
      plan,
    };
  }

  const comparison = compareRepaymentStrategies({
    cards: engineCards,
    budget,
    evaluationDate: resolvedDate,
  });

  return {
    isSimulation: true,
    mode: 'comparison',
    currency: 'INR',
    monetaryUnit: 'paise',
    portfolioVersion,
    evaluationDate: resolvedDate,
    budget: comparison.budget,
    strategies: comparison.strategies,
  };
}

/**
 * Saves a selected repayment plan after recomputing allocations authoritatively on the server.
 * Enforces portfolioVersion consistency and the single-active-actionable-plan policy atomically.
 * Never deducts card balances.
 */
export function saveRepaymentPlan(db, userId, payload = {}) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ValidationError('Request body must be a JSON object.');
  }

  const {
    budget,
    strategy,
    expectedPortfolioVersion,
    replaceActivePlan = false,
    evaluationDate,
  } = payload;

  const errors = [];
  if (!Number.isSafeInteger(budget) || budget < 0) {
    errors.push('budget must be a non-negative safe integer in paise.');
  }
  if (typeof strategy !== 'string' || !REPAYMENT_STRATEGIES.includes(strategy)) {
    errors.push(`strategy must be one of: ${REPAYMENT_STRATEGIES.join(', ')}.`);
  }
  if (typeof expectedPortfolioVersion !== 'string' || expectedPortfolioVersion.trim().length === 0) {
    errors.push('expectedPortfolioVersion must be a non-empty string returned by /api/plans/simulate.');
  }
  if (typeof replaceActivePlan !== 'boolean') {
    errors.push('replaceActivePlan must be a boolean.');
  }
  if (errors.length > 0) {
    throw new ValidationError(`Invalid save plan request: ${errors[0]}`, errors);
  }

  const resolvedDate = resolveEvaluationDate(evaluationDate);
  const nowIso = new Date().toISOString();

  const transaction = db.transaction(() => {
    const activeRows = getActiveCardRows(db, userId);
    const livePortfolioVersion = computePortfolioVersion(activeRows);

    if (livePortfolioVersion !== expectedPortfolioVersion.trim()) {
      throw new ConflictError(
        'Card portfolio state has changed since this plan was simulated. Regenerate the simulation before saving.',
        'STALE_PORTFOLIO',
        [{ expectedPortfolioVersion, currentPortfolioVersion: livePortfolioVersion }]
      );
    }

    const engineCards = activeRows.map(mapCardRowToEngineInput);
    const computedPlan = calculateRepaymentPlan({
      cards: engineCards,
      budget,
      strategy,
      evaluationDate: resolvedDate,
    });

    const actionableRecs = computedPlan.recommendations.filter(
      (rec) => rec.totalRecommendedRepayment > 0
    );

    if (actionableRecs.length === 0) {
      throw new ValidationError(
        'Cannot save a repayment plan with no positive repayment actions.',
        ['Adjust the budget or add cards with outstanding balances.'],
        'NO_ACTIONABLE_REPAYMENTS'
      );
    }

    // Check existing active plans with pending actions
    const existingActivePlans = db
      .prepare(`SELECT id FROM repayment_plans WHERE user_id = ? AND status = 'active'`)
      .all(userId);

    for (const existingPlan of existingActivePlans) {
      const pendingCount = Number(
        db
          .prepare(
            `SELECT COUNT(*) AS count FROM repayment_actions WHERE plan_id = ? AND status = 'pending'`
          )
          .get(existingPlan.id).count
      );

      if (pendingCount > 0 && !replaceActivePlan) {
        throw new ConflictError(
          `An active repayment plan (#${existingPlan.id}) still has ${pendingCount} pending action(s). Confirm replacement with replaceActivePlan: true to skip remaining pending actions and save a new plan.`,
          'ACTIVE_PLAN_EXISTS',
          [{ activePlanId: Number(existingPlan.id), pendingActionCount: pendingCount }]
        );
      }
    }

    // Cancel/supersede existing active plans while preserving completed history
    for (const existingPlan of existingActivePlans) {
      const completedCount = Number(
        db
          .prepare(
            `SELECT COUNT(*) AS count FROM repayment_actions WHERE plan_id = ? AND status = 'completed'`
          )
          .get(existingPlan.id).count
      );

      db.prepare(
        `UPDATE repayment_actions
         SET status = 'skipped'
         WHERE plan_id = ? AND status = 'pending'`
      ).run(existingPlan.id);

      const nextPlanStatus = completedCount > 0 ? 'superseded' : 'cancelled';
      db.prepare(`UPDATE repayment_plans SET status = ? WHERE id = ?`).run(
        nextPlanStatus,
        existingPlan.id
      );
    }

    const planInfo = db
      .prepare(
        `INSERT INTO repayment_plans (
           user_id, budget, strategy, total_allocated,
           initial_utilization, projected_utilization, status,
           portfolio_version, evaluation_date,
           required_obligations_covered, required_payment_shortfall,
           discretionary_budget, estimated_monthly_interest_savings,
           warnings_json, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        userId,
        computedPlan.budget,
        computedPlan.strategy,
        computedPlan.totalAllocatedRepayment,
        computedPlan.currentOverallUtilization ?? 0,
        computedPlan.projectedOverallUtilization ?? 0,
        livePortfolioVersion,
        resolvedDate,
        computedPlan.requiredObligationsCovered,
        computedPlan.requiredPaymentShortfall,
        computedPlan.discretionaryBudget,
        computedPlan.estimatedMonthlyInterestSavings,
        JSON.stringify(computedPlan.warnings),
        nowIso
      );

    const planId = Number(planInfo.lastInsertRowid);
    const cardRowById = new Map(activeRows.map((row) => [Number(row.id), row]));

    const insertAction = db.prepare(
      `INSERT INTO repayment_actions (
         plan_id, card_id, recommended_amount, completed_amount,
         reason, status, overdue_allocated, remaining_minimum_allocated,
         credit_health_discretionary, interest_savings_discretionary,
         reason_codes_json, expected_card_version, completed_at
       ) VALUES (?, ?, ?, 0, ?, 'pending', ?, ?, ?, ?, ?, ?, NULL)`
    );

    for (const rec of actionableRecs) {
      const cardRow = cardRowById.get(Number(rec.cardId));
      const cardVersion = computeCardVersion(cardRow);
      const reasonText =
        rec.explanations.length > 0 ? rec.explanations.join(' ') : 'Recommended repayment allocation.';

      insertAction.run(
        planId,
        rec.cardId,
        rec.totalRecommendedRepayment,
        reasonText,
        rec.overdueRepaymentAllocation,
        rec.remainingMinimumRepaymentAllocation,
        rec.creditHealthFirstDiscretionaryAllocation,
        rec.interestSavingsFirstDiscretionaryAllocation,
        JSON.stringify(rec.reasonCodes),
        cardVersion
      );
    }

    const savedPlanRow = db
      .prepare('SELECT * FROM repayment_plans WHERE id = ? AND user_id = ?')
      .get(planId, userId);
    const actions = fetchActionsForPlan(db, savedPlanRow, livePortfolioVersion);

    return {
      ...formatPlanSummary(savedPlanRow, actions),
      actions,
    };
  });

  return transaction();
}

export function listRepaymentPlans(db, userId) {
  const activeRows = getActiveCardRows(db, userId);
  const livePortfolioVersion = computePortfolioVersion(activeRows);
  const planRows = db
    .prepare(
      `SELECT * FROM repayment_plans
       WHERE user_id = ?
       ORDER BY created_at DESC, id DESC`
    )
    .all(userId);

  const plans = planRows.map((planRow) => {
    const actions = fetchActionsForPlan(db, planRow, livePortfolioVersion);
    return formatPlanSummary(planRow, actions);
  });

  return {
    currency: 'INR',
    monetaryUnit: 'paise',
    portfolioVersion: livePortfolioVersion,
    plans,
  };
}

export function getRepaymentPlanById(db, userId, rawPlanId) {
  const planId = parsePositiveIntId(rawPlanId, 'plan');
  const planRow = db
    .prepare('SELECT * FROM repayment_plans WHERE id = ? AND user_id = ?')
    .get(planId, userId);

  if (!planRow) {
    throw new NotFoundError(`Repayment plan ${planId} not found.`, 'PLAN_NOT_FOUND');
  }

  const activeRows = getActiveCardRows(db, userId);
  const livePortfolioVersion = computePortfolioVersion(activeRows);
  const actions = fetchActionsForPlan(db, planRow, livePortfolioVersion);

  return {
    ...formatPlanSummary(planRow, actions),
    actions,
  };
}

/**
 * Atomically confirms full completion of a recommended repayment action made externally.
 * Protects against duplicate completions, stale plans, archived cards, and partial failures.
 *
 * Updates plan.portfolio_version inside the same transaction so completing one action
 * never invalidates remaining legitimate actions in the same plan.
 *
 * Never updates credit_score_history automatically.
 *
 * Note: options._beforeCommitHook is strictly for automated transaction-rollback tests
 * and is never exposed through any HTTP controller.
 */
export function completeRepaymentAction(db, userId, rawActionId, options = {}) {
  const actionId = parsePositiveIntId(rawActionId, 'action');
  const completedAt = options.completedAt ?? new Date().toISOString();

  const transaction = db.transaction(() => {
    const actionRow = db
      .prepare(
        `SELECT ra.*, rp.user_id AS plan_user_id, rp.status AS plan_status,
                rp.portfolio_version AS plan_portfolio_version,
                cc.card_name, cc.credit_limit, cc.outstanding_balance,
                cc.minimum_due, cc.overdue_amount, cc.annual_interest_rate,
                cc.due_date, cc.is_archived
         FROM repayment_actions ra
         INNER JOIN repayment_plans rp ON rp.id = ra.plan_id
         INNER JOIN credit_cards cc ON cc.id = ra.card_id
         WHERE ra.id = ?`
      )
      .get(actionId);

    if (!actionRow || Number(actionRow.plan_user_id) !== userId) {
      throw new NotFoundError(`Repayment action ${actionId} not found.`, 'ACTION_NOT_FOUND');
    }

    if (actionRow.status === 'completed') {
      throw new ConflictError(
        `Repayment action ${actionId} has already been completed on ${actionRow.completed_at}. No duplicate balance deduction was performed.`,
        'ACTION_ALREADY_COMPLETED'
      );
    }

    if (actionRow.status === 'stale') {
      throw new ConflictError(
        `Repayment action ${actionId} is stale because card or portfolio data changed. Regenerate a new repayment plan.`,
        'ACTION_STALE'
      );
    }

    if (actionRow.status !== 'pending') {
      throw new ConflictError(
        `Repayment action ${actionId} has status "${actionRow.status}" and cannot be completed.`,
        'ACTION_NOT_ACTIONABLE'
      );
    }

    if (actionRow.plan_status !== 'active') {
      throw new ConflictError(
        `Repayment plan ${actionRow.plan_id} has status "${actionRow.plan_status}" and is no longer actionable.`,
        'PLAN_NOT_ACTIVE'
      );
    }

    if (actionRow.is_archived === 1) {
      throw new ConflictError(
        `Card "${actionRow.card_name}" is archived and cannot receive repayment completions.`,
        'CARD_ARCHIVED'
      );
    }

    const activeRowsBefore = getActiveCardRows(db, userId);
    const livePortfolioVersionBefore = computePortfolioVersion(activeRowsBefore);
    const liveCardVersionBefore = computeCardVersion({
      id: actionRow.card_id,
      credit_limit: actionRow.credit_limit,
      outstanding_balance: actionRow.outstanding_balance,
      minimum_due: actionRow.minimum_due,
      overdue_amount: actionRow.overdue_amount,
      annual_interest_rate: actionRow.annual_interest_rate,
      due_date: actionRow.due_date,
      is_archived: actionRow.is_archived,
    });

    if (
      (actionRow.plan_portfolio_version &&
        actionRow.plan_portfolio_version !== livePortfolioVersionBefore) ||
      (actionRow.expected_card_version && actionRow.expected_card_version !== liveCardVersionBefore)
    ) {
      db.prepare(`UPDATE repayment_actions SET status = 'stale' WHERE id = ? AND status = 'pending'`).run(
        actionId
      );
      throw new ConflictError(
        `Repayment action ${actionId} is stale because card or portfolio state changed since the plan was saved. Regenerate the plan.`,
        'ACTION_STALE'
      );
    }

    const amount = Number(actionRow.recommended_amount);
    const currentOutstanding = Number(actionRow.outstanding_balance);
    const currentMinimumDue = Number(actionRow.minimum_due);
    const currentOverdue = Number(actionRow.overdue_amount);

    if (amount > currentOutstanding) {
      throw new ConflictError(
        `Recommended repayment (${amount} paise) exceeds current outstanding balance (${currentOutstanding} paise) for ${actionRow.card_name}.`,
        'INSUFFICIENT_CARD_BALANCE'
      );
    }

    // Overdue is a subset of minimum due — never subtract overdue twice.
    const newOutstanding = currentOutstanding - amount;
    const overdueReduction = Math.min(amount, currentOverdue);
    const newOverdue = currentOverdue - overdueReduction;
    const newMinimumDue = Math.min(newOutstanding, Math.max(newOverdue, currentMinimumDue - amount));

    // Guarded conditional transition protects against concurrent/duplicate completion.
    const actionUpdate = db
      .prepare(
        `UPDATE repayment_actions
         SET status = 'completed', completed_amount = ?, completed_at = ?
         WHERE id = ? AND status = 'pending'`
      )
      .run(amount, completedAt, actionId);

    if (actionUpdate.changes !== 1) {
      throw new ConflictError(
        `Repayment action ${actionId} could not be completed because it is no longer pending.`,
        'ACTION_ALREADY_COMPLETED'
      );
    }

    db.prepare(
      `UPDATE credit_cards
       SET outstanding_balance = ?, minimum_due = ?, overdue_amount = ?, updated_at = ?
       WHERE id = ? AND user_id = ? AND is_archived = 0`
    ).run(newOutstanding, newMinimumDue, newOverdue, completedAt, actionRow.card_id, userId);

    // Optional rollback injection hook used strictly by automated tests.
    if (typeof options._beforeCommitHook === 'function') {
      options._beforeCommitHook();
    }

    // Recompute portfolio version after this expected action completion so remaining
    // actions in the SAME plan stay valid.
    const activeRowsAfter = getActiveCardRows(db, userId);
    const newPortfolioVersion = computePortfolioVersion(activeRowsAfter);

    const remainingPendingCount = Number(
      db
        .prepare(
          `SELECT COUNT(*) AS count FROM repayment_actions
           WHERE plan_id = ? AND status = 'pending'`
        )
        .get(actionRow.plan_id).count
    );

    const nextPlanStatus = remainingPendingCount === 0 ? 'completed' : 'active';
    db.prepare(
      `UPDATE repayment_plans
       SET portfolio_version = ?, status = ?
       WHERE id = ?`
    ).run(newPortfolioVersion, nextPlanStatus, actionRow.plan_id);

    const healthSnapshot = recordCreditHealthSnapshot(db, userId, completedAt);
    const updatedPlanRow = db
      .prepare('SELECT * FROM repayment_plans WHERE id = ?')
      .get(actionRow.plan_id);
    const planActions = fetchActionsForPlan(db, updatedPlanRow, newPortfolioVersion);
    const updatedAction = planActions.find((a) => a.id === actionId);

    return {
      currency: 'INR',
      monetaryUnit: 'paise',
      action: updatedAction,
      cardUpdate: {
        cardId: Number(actionRow.card_id),
        cardName: actionRow.card_name,
        previousOutstanding: currentOutstanding,
        newOutstanding,
        previousMinimumDue: currentMinimumDue,
        newMinimumDue,
        previousOverdueAmount: currentOverdue,
        newOverdueAmount: newOverdue,
      },
      plan: formatPlanSummary(updatedPlanRow, planActions),
      healthSnapshot,
      portfolioVersion: newPortfolioVersion,
    };
  });

  return transaction();
}
