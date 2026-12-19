import { ArrowRight, CreditCard } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CardSummaryTile } from '../components/dashboard/CardSummaryTile.jsx';
import { CreditScoreGauge } from '../components/dashboard/CreditScoreGauge.jsx';
import { GoalPreviewCard } from '../components/dashboard/GoalPreviewCard.jsx';
import { InsightCard } from '../components/dashboard/InsightCard.jsx';
import { MetricCard } from '../components/dashboard/MetricCard.jsx';
import { RecommendedActionCard } from '../components/dashboard/RecommendedActionCard.jsx';
import { UpcomingPaymentsList } from '../components/dashboard/UpcomingPaymentsList.jsx';
import { UtilizationCard } from '../components/dashboard/UtilizationCard.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Skeleton } from '../components/ui/Skeleton.jsx';
import { useAppData } from '../context/AppContext.jsx';
import { formatPaiseToINR, getGreetingByHour } from '../utils/formatters.js';

function OverviewSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading dashboard">
      <div className="space-y-2">
        <Skeleton className="h-7 w-60" />
        <Skeleton className="h-4 w-80" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-[220px] rounded-card" />
        <Skeleton className="h-[220px] rounded-card" />
      </div>
      <Skeleton className="h-[104px] rounded-card" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Skeleton className="h-[92px] rounded-card" />
        <Skeleton className="h-[92px] rounded-card" />
        <Skeleton className="h-[92px] rounded-card" />
        <Skeleton className="h-[92px] rounded-card" />
      </div>
    </div>
  );
}

export function OverviewPage() {
  const { dashboard, dashboardLoading, dashboardError, reloadDashboard } = useAppData();

  if (dashboardLoading && !dashboard) {
    return <OverviewSkeleton />;
  }

  if (dashboardError && !dashboard) {
    return (
      <ErrorState
        title="Unable to load credit health overview"
        message={dashboardError}
        onRetry={reloadDashboard}
        retrying={dashboardLoading}
      />
    );
  }

  if (!dashboard) {
    return null;
  }

  const {
    customer,
    latestScore,
    recentScoreHistory = [],
    summary,
    cards = [],
    upcomingObligations = [],
    activeGoal,
    pendingActionsSummary,
    insights = [],
    recommendedNextAction,
  } = dashboard;

  const greeting = getGreetingByHour();
  const targetUtilization = activeGoal?.targetUtilization ?? 30;
  const requiredBalanceReduction = activeGoal?.progress?.hasActiveCards
    ? activeGoal.progress.requiredBalanceReduction
    : null;

  return (
    <div className="space-y-5">
      {/* Section A: Welcome header */}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">
          {greeting}, {customer.name}.
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Let&apos;s take the next step towards better credit health.
        </p>
      </div>

      {dashboardError && (
        <ErrorState
          title="Could not refresh dashboard"
          message={dashboardError}
          onRetry={reloadDashboard}
          retrying={dashboardLoading}
        />
      )}

      {/* Section B: Credit score & utilization overview */}
      <div className="grid gap-4 lg:grid-cols-2">
        <CreditScoreGauge
          latestScore={latestScore}
          recentScoreHistory={recentScoreHistory}
        />
        <UtilizationCard
          overallUtilization={summary.overallUtilization}
          totalOutstanding={summary.totalOutstanding}
          totalCreditLimit={summary.totalCreditLimit}
          highestIndividualUtilization={summary.highestIndividualUtilization}
          targetUtilization={targetUtilization}
          requiredBalanceReduction={requiredBalanceReduction}
          activeCardCount={summary.activeCardCount}
        />
      </div>

      {/* Section D: Primary Recommended Next Action */}
      <RecommendedActionCard
        recommendedNextAction={recommendedNextAction}
        monthlyRepaymentBudget={customer.monthlyRepaymentBudget}
        pendingActionsSummary={pendingActionsSummary}
        totalOverdue={summary.totalOverdue}
        totalMinimumDue={summary.totalMinimumDue}
      />

      {/* Section C: Financial summary */}
      <section aria-label="Financial summary" className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Total outstanding"
          value={formatPaiseToINR(summary.totalOutstanding)}
          helper={`Across ${summary.activeCardCount} active card${summary.activeCardCount === 1 ? '' : 's'}`}
        />
        <MetricCard
          label="Available credit"
          value={formatPaiseToINR(summary.availableCredit)}
          helper={`Of ${formatPaiseToINR(summary.totalCreditLimit)} total limit`}
        />
        <MetricCard
          label="Minimum payments due"
          value={formatPaiseToINR(summary.totalMinimumDue)}
          tone={summary.totalOverdue > 0 ? 'error' : 'default'}
          helper={
            summary.totalOverdue > 0
              ? `Includes ${formatPaiseToINR(summary.totalOverdue)} overdue`
              : 'Required monthly obligations'
          }
        />
        <MetricCard
          label="Monthly repayment budget"
          value={formatPaiseToINR(customer.monthlyRepaymentBudget)}
          tone="success"
          helper="Saved planning budget"
        />
      </section>

      {/* Section E: Credit card portfolio */}
      <section aria-label="Credit card portfolio" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-ink">Your credit cards</h2>
            <p className="text-xs text-ink-secondary">
              Individual balances and utilization ratios
            </p>
          </div>
          <Link
            to="/cards"
            className="inline-flex items-center gap-1 text-xs font-medium text-action hover:text-forest hover:underline"
          >
            View all cards
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {cards.length === 0 ? (
          <EmptyState
            icon={CreditCard}
            title="No active credit cards"
            description="Add your credit card profiles to calculate utilization and receive repayment recommendations."
            action={
              <Link to="/cards">
                <Button size="sm">Add your first card</Button>
              </Link>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {cards.map((card) => (
              <CardSummaryTile key={card.id} card={card} />
            ))}
          </div>
        )}
      </section>

      {/* Sections F, G, H: Insights, Upcoming Payments, Borrowing Goal */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="flex flex-col gap-3">
          <div className="border-b border-line/70 pb-3">
            <h2 className="text-sm font-semibold text-ink">Credit Health Insights</h2>
            <p className="mt-0.5 text-xs text-ink-secondary">
              Generated from your current recorded balances
            </p>
          </div>
          <div className="space-y-2.5">
            {insights.map((insight) => (
              <InsightCard key={insight.code} insight={insight} />
            ))}
          </div>
        </Card>

        <UpcomingPaymentsList obligations={upcomingObligations} />

        <GoalPreviewCard goal={activeGoal} />
      </div>
    </div>
  );
}
