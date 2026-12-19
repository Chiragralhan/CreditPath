import { getTodayIsoDate } from '../utils/dateUtils.js';
import {
  calculateAvailableCredit,
  calculateHighestIndividualUtilization,
  calculateOverallUtilization,
  calculateRequiredObligations,
  calculateTotalCreditLimit,
  calculateTotalOutstanding,
} from '../utils/financialCalculations.js';
import { getActiveCardRows, mapCardRowToEngineInput } from './cardService.js';
import { getCreditHealthHistory } from './creditHealthService.js';
import { getGoalsSummary } from './goalService.js';
import { listRepaymentPlans } from './planService.js';
import { listCreditScores } from './scoreService.js';

export function getProgressSummary(db, userId, evaluationDate = getTodayIsoDate()) {
  const activeRows = getActiveCardRows(db, userId);
  const engineCards = activeRows.map(mapCardRowToEngineInput);
  const totalCreditLimit = calculateTotalCreditLimit(engineCards);
  const totalOutstanding = calculateTotalOutstanding(engineCards);
  const availableCredit = calculateAvailableCredit(totalCreditLimit, totalOutstanding);
  const overallUtilization = calculateOverallUtilization(totalOutstanding, totalCreditLimit);
  const highestIndividualUtilization = calculateHighestIndividualUtilization(engineCards);
  const obligations = calculateRequiredObligations(engineCards);

  const plansResult = listRepaymentPlans(db, userId);
  const activePlan = plansResult.plans.find((p) => p.status === 'active') ?? null;

  const actionRows = db
    .prepare(
      `SELECT ra.*, rp.strategy, rp.status AS plan_status, cc.card_name, cc.is_archived
       FROM repayment_actions ra
       INNER JOIN repayment_plans rp ON rp.id = ra.plan_id
       INNER JOIN credit_cards cc ON cc.id = ra.card_id
       WHERE rp.user_id = ?
       ORDER BY ra.id ASC`
    )
    .all(userId);

  const mapAction = (row) => ({
    id: Number(row.id),
    planId: Number(row.plan_id),
    planStatus: row.plan_status,
    strategy: row.strategy,
    cardId: Number(row.card_id),
    cardName: row.card_name,
    cardIsArchived: row.is_archived === 1,
    recommendedAmount: Number(row.recommended_amount),
    completedAmount: Number(row.completed_amount),
    reason: row.reason,
    status: row.status,
    completedAt: row.completed_at,
  });

  const pendingActions = actionRows
    .filter((row) => row.status === 'pending' && row.plan_status === 'active')
    .map(mapAction);
  const completedActions = actionRows.filter((row) => row.status === 'completed').map(mapAction);
  const staleActionCount = actionRows.filter((row) => row.status === 'stale').length;

  const totalUserRecordedRepayments = completedActions.reduce(
    (sum, action) => sum + action.completedAmount,
    0
  );

  const creditHealthHistory = getCreditHealthHistory(db, userId);
  const scoreHistory = listCreditScores(db, userId);
  const goalsSummary = getGoalsSummary(db, userId, evaluationDate);

  return {
    currency: 'INR',
    monetaryUnit: 'paise',
    summary: {
      totalUserRecordedRepayments,
      completedActionCount: completedActions.length,
      pendingActionCount: pendingActions.length,
      staleActionCount,
      projectedUtilizationFromActivePlan: activePlan ? activePlan.projectedUtilization : null,
      projectedRemainingAllocation: activePlan
        ? pendingActions.reduce((sum, a) => sum + a.recommendedAmount, 0)
        : 0,
    },
    currentCreditHealth: {
      activeCardCount: engineCards.length,
      totalOutstanding,
      totalCreditLimit,
      availableCredit,
      overallUtilization,
      highestIndividualUtilization,
      totalMinimumDue: obligations.totalRequired,
      totalOverdue: obligations.totalOverdue,
    },
    activePlan,
    savedPlans: plansResult.plans,
    pendingActions,
    completedActions,
    creditHealthHistory,
    scoreHistory,
    activeGoal: goalsSummary.activeGoal,
    disclosures: [
      'Projected utilization values come from simulated/saved plans and are separate from recorded repayments.',
      'Completed repayment totals reflect only user-confirmed external payments.',
      'Actual credit scores are manually observed and never automatically changed by repayment completion.',
    ],
  };
}
