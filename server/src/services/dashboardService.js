import { DEMO_USER_ID } from '../database/seed.js';
import { getTodayIsoDate } from '../utils/dateUtils.js';
import { NotFoundError } from '../utils/errors.js';
import {
  calculateAvailableCredit,
  calculateHighestIndividualUtilization,
  calculateOverallUtilization,
  calculateRequiredObligations,
  calculateTotalCreditLimit,
  calculateTotalOutstanding,
} from '../utils/financialCalculations.js';
import { computePortfolioVersion } from '../utils/portfolioVersion.js';
import {
  formatCardResponse,
  getActiveCardRows,
  mapCardRowToEngineInput,
} from './cardService.js';
import { getGoalsSummary } from './goalService.js';
import { listRepaymentPlans } from './planService.js';
import { listCreditScores } from './scoreService.js';

function buildInsights({
  cards,
  overallUtilization,
  highestIndividualUtilization,
  totalMinimumDue,
  totalOverdue,
  monthlyRepaymentBudget,
  activeGoal,
}) {
  const insights = [];

  if (cards.length === 0) {
    insights.push({
      code: 'NO_ACTIVE_CARDS',
      severity: 'info',
      title: 'No active credit cards',
      message: 'Add your active credit card profiles to calculate utilization and build a repayment plan.',
    });
    return insights;
  }

  if (totalOverdue > 0) {
    insights.push({
      code: 'OVERDUE_OBLIGATIONS',
      severity: 'high',
      title: 'Overdue obligations need immediate attention',
      message:
        'At least one card has an explicitly reported overdue balance. Clearing overdue amounts stops further delinquency buildup, though it does not erase historical missed payments.',
    });
  }

  if (totalMinimumDue > monthlyRepaymentBudget) {
    insights.push({
      code: 'INSUFFICIENT_BUDGET',
      severity: 'high',
      title: 'Monthly budget is below total minimum dues',
      message:
        'Your saved monthly repayment budget does not cover all required minimum obligations. Focus on required payments first and contact relevant lenders if you anticipate a shortfall.',
    });
  }

  if (overallUtilization !== null && overallUtilization > 30) {
    insights.push({
      code: 'ELEVATED_OVERALL_UTILIZATION',
      severity: overallUtilization > 60 ? 'high' : 'medium',
      title: 'Overall utilization is above the 30% guideline',
      message: `Your overall utilization is ${overallUtilization.toFixed(1)}%. Keeping utilization lower (30% is a general guideline, not a guaranteed bureau threshold) supports healthier revolving credit metrics.`,
    });
  }

  const highUtilCards = cards.filter((card) => card.utilization > 50);
  if (highUtilCards.length > 0 && highestIndividualUtilization !== null) {
    const highestCard = highUtilCards.reduce((best, card) =>
      card.utilization > best.utilization ? card : best
    );
    insights.push({
      code: 'HIGH_INDIVIDUAL_UTILIZATION',
      severity: highestCard.utilization >= 80 ? 'high' : 'medium',
      title: `${highestCard.cardName} has elevated card utilization`,
      message: `${highestCard.cardName} is at ${highestCard.utilization.toFixed(1)}% utilization. Individual card ratios matter alongside overall utilization.`,
    });
  }

  const dueSoonCards = cards.filter(
    (card) => card.minimumDue > 0 && (card.paymentStatus === 'due_soon' || card.paymentStatus === 'past_due')
  );
  if (dueSoonCards.length > 0) {
    insights.push({
      code: 'UPCOMING_PAYMENT_DEADLINES',
      severity: 'medium',
      title: `${dueSoonCards.length} upcoming or past-due payment deadline(s)`,
      message: 'Review due dates carefully because lender reporting dates and timely minimum payments affect credit health.',
    });
  }

  if (activeGoal && activeGoal.progress.status === 'expired') {
    insights.push({
      code: 'GOAL_EXPIRED',
      severity: 'medium',
      title: 'Borrowing goal target date has passed',
      message: 'Update your borrowing goal date or target utilization to keep timeline estimates relevant.',
    });
  }

  if (insights.length === 0) {
    insights.push({
      code: 'HEALTHY_BASELINE',
      severity: 'info',
      title: 'No urgent utilization or overdue alerts',
      message: 'Continue making timely payments and monitoring utilization before future credit applications.',
    });
  }

  return insights;
}

function deriveRecommendedNextAction({
  cards,
  totalOverdue,
  totalMinimumDue,
  monthlyRepaymentBudget,
  pendingActionsSummary,
}) {
  if (cards.length === 0) {
    return {
      code: 'ADD_CARD',
      title: 'Add a credit card profile',
      description: 'Add your active credit cards (without card numbers or CVVs) to unlock repayment planning.',
    };
  }
  if (totalOverdue > 0) {
    return {
      code: 'CLEAR_OVERDUE',
      title: 'Prioritize overdue obligations first',
      description: 'Run the repayment planner to prioritize reported overdue amounts before discretionary payments.',
    };
  }
  if (pendingActionsSummary.hasStaleActions) {
    return {
      code: 'REGENERATE_PLAN',
      title: 'Regenerate your repayment plan',
      description: 'Card details changed after your plan was saved. Re-run simulation to generate updated allocations.',
    };
  }
  if (pendingActionsSummary.pendingActionCount > 0) {
    return {
      code: 'COMPLETE_PENDING_ACTIONS',
      title: `Confirm ${pendingActionsSummary.pendingActionCount} pending repayment action(s)`,
      description: 'Record completed external repayments to update balances and track actual progress.',
    };
  }
  if (totalMinimumDue > monthlyRepaymentBudget) {
    return {
      code: 'REVIEW_BUDGET_SHORTFALL',
      title: 'Review your repayment budget shortfall',
      description: 'Compare how your budget covers required obligations and consider contacting lenders early.',
    };
  }
  return {
    code: 'SIMULATE_PLAN',
    title: 'Simulate a repayment plan',
    description: 'Compare Credit Health First, Interest Savings First, and Balanced strategies with your monthly budget.',
  };
}

export function getDashboardFoundationSummary(db, todayIso = getTodayIsoDate()) {
  const user = db
    .prepare(
      `SELECT id, name, monthly_repayment_budget, created_at
       FROM users
       WHERE id = ?`
    )
    .get(DEMO_USER_ID);

  if (!user) {
    throw new NotFoundError(
      'No customer profile found in the database. Run npm run db:seed.',
      'USER_NOT_FOUND'
    );
  }

  const activeRows = getActiveCardRows(db, user.id);
  const engineCards = activeRows.map(mapCardRowToEngineInput);
  const formattedCards = activeRows.map((row) => formatCardResponse(row, todayIso));
  const portfolioVersion = computePortfolioVersion(activeRows);

  const totalCreditLimit = calculateTotalCreditLimit(engineCards);
  const totalOutstanding = calculateTotalOutstanding(engineCards);
  const availableCredit = calculateAvailableCredit(totalCreditLimit, totalOutstanding);
  const overallUtilization = calculateOverallUtilization(totalOutstanding, totalCreditLimit);
  const highestIndividualUtilization = calculateHighestIndividualUtilization(engineCards);
  const obligations = calculateRequiredObligations(engineCards);

  const scoresSummary = listCreditScores(db, user.id);
  const latestScore = scoresSummary.latestScore
    ? {
        score: scoresSummary.latestScore.score,
        bureau: scoresSummary.latestScore.bureau,
        recordedDate: scoresSummary.latestScore.recordedDate,
        isDemoData: scoresSummary.latestScore.isDemoData,
      }
    : null;

  const recentScoreHistory =
    latestScore && scoresSummary.bureaus[latestScore.bureau]
      ? scoresSummary.bureaus[latestScore.bureau].history.slice(-6)
      : [];

  const upcomingObligations = formattedCards
    .filter((card) => card.minimumDue > 0)
    .sort((a, b) => (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : a.id - b.id))
    .map((card) => ({
      cardId: card.id,
      cardName: card.cardName,
      minimumDue: card.minimumDue,
      overdueAmount: card.overdueAmount,
      dueDate: card.dueDate,
      daysUntilDue: card.daysUntilDue,
      paymentStatus: card.paymentStatus,
    }));

  const goalsSummary = getGoalsSummary(db, user.id, todayIso);
  const plansSummary = listRepaymentPlans(db, user.id);
  const activePlan = plansSummary.plans.find((plan) => plan.status === 'active') ?? null;

  const pendingActionsSummary = {
    activePlanId: activePlan ? activePlan.id : null,
    activePlanStrategy: activePlan ? activePlan.strategy : null,
    pendingActionCount: activePlan ? activePlan.progress.pendingActionCount : 0,
    totalPendingAmount: activePlan ? activePlan.progress.pendingAmountTotal : 0,
    hasStaleActions: activePlan ? activePlan.progress.hasStaleActions : false,
  };

  const insights = buildInsights({
    cards: formattedCards,
    overallUtilization,
    highestIndividualUtilization,
    totalMinimumDue: obligations.totalRequired,
    totalOverdue: obligations.totalOverdue,
    monthlyRepaymentBudget: Number(user.monthly_repayment_budget),
    activeGoal: goalsSummary.activeGoal,
  });

  const recommendedNextAction = deriveRecommendedNextAction({
    cards: formattedCards,
    totalOverdue: obligations.totalOverdue,
    totalMinimumDue: obligations.totalRequired,
    monthlyRepaymentBudget: Number(user.monthly_repayment_budget),
    pendingActionsSummary,
  });

  return {
    // Core dashboard summary fields:
    isDemoProfile: true,
    currency: 'INR',
    monetaryUnit: 'paise',
    customer: {
      id: user.id,
      name: user.name,
      monthlyRepaymentBudget: Number(user.monthly_repayment_budget),
      createdAt: user.created_at,
    },
    latestScore,
    summary: {
      activeCardCount: formattedCards.length,
      totalOutstanding,
      totalCreditLimit,
      availableCredit,
      overallUtilization,
      highestIndividualUtilization,
      totalMinimumDue: obligations.totalRequired,
      totalOverdue: obligations.totalOverdue,
    },
    // Extended dashboard payload:
    portfolioVersion,
    evaluationDate: todayIso,
    recentScoreHistory,
    cards: formattedCards,
    upcomingObligations,
    activeGoal: goalsSummary.activeGoal,
    pendingActionsSummary,
    insights,
    recommendedNextAction,
  };
}
