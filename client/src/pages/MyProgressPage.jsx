import { ArrowRight, Target } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PlanHistory } from '../components/actionPlan/PlanHistory.jsx';
import { MetricCard } from '../components/dashboard/MetricCard.jsx';
import { PageHeading } from '../components/layout/PageHeading.jsx';
import { CreditHealthHistoryChart } from '../components/progress/CreditHealthHistoryChart.jsx';
import { FinancialMilestones } from '../components/progress/FinancialMilestones.jsx';
import { RecordedScoreSummary } from '../components/progress/RecordedScoreSummary.jsx';
import { RepaymentActivityList } from '../components/progress/RepaymentActivityList.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Skeleton } from '../components/ui/Skeleton.jsx';
import { useAppData } from '../context/AppContext.jsx';
import { fetchProgress } from '../services/api.js';
import {
  formatCompactINR,
  formatGoalTypeLabel,
  formatPaiseToINR,
  formatUtilization,
} from '../utils/formatters.js';
import {
  computeSnapshotDeltas,
  deriveFinancialMilestones,
} from '../utils/goalsProgressUtils.js';

export function MyProgressPage() {
  const navigate = useNavigate();
  const { refreshTick } = useAppData();

  const [progressData, setProgressData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadProgress = useCallback(async (signal) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchProgress(signal);
      setProgressData(data);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      setError(err.message || 'Unable to load financial progress.');
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadProgress(controller.signal);
    return () => controller.abort();
  }, [loadProgress, refreshTick]);

  if (loading && !progressData) {
    return (
      <div className="space-y-5" aria-busy="true" aria-label="Loading financial progress">
        <Skeleton className="h-8 w-56" />
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-[92px] rounded-card" />
          <Skeleton className="h-[92px] rounded-card" />
          <Skeleton className="h-[92px] rounded-card" />
          <Skeleton className="h-[92px] rounded-card" />
        </div>
        <Skeleton className="h-72 rounded-card" />
      </div>
    );
  }

  if (error && !progressData) {
    return (
      <ErrorState
        title="Unable to load progress history"
        message={error}
        onRetry={() => loadProgress()}
        retrying={loading}
      />
    );
  }

  if (!progressData) return null;

  const {
    summary,
    currentCreditHealth,
    activePlan,
    savedPlans = [],
    completedActions = [],
    creditHealthHistory = [],
    scoreHistory,
    activeGoal,
  } = progressData;

  const completedPlansCount = savedPlans.filter((p) => p.status === 'completed').length;
  const snapshotDeltas = computeSnapshotDeltas(creditHealthHistory);
  const milestones = deriveFinancialMilestones({
    savedPlans,
    completedActions,
    activeGoal,
  });

  return (
    <div className="space-y-6">
      <PageHeading
        title="See how far you've come"
        description="Track your recorded repayments and the changes in your credit health over time."
        action={
          <Link to={activePlan ? '/action-plan' : '/planner'}>
            <Button variant="secondary" size="sm">
              {activePlan ? 'Go to My Action Plan' : 'Build a repayment plan'}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </Link>
        }
      />

      {/* Recorded summary metrics */}
      <section aria-label="Progress summary" className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Total recorded repayments"
          value={formatPaiseToINR(summary.totalUserRecordedRepayments)}
          tone={summary.totalUserRecordedRepayments > 0 ? 'success' : 'default'}
          helper={`${summary.completedActionCount} action${summary.completedActionCount === 1 ? '' : 's'} · ${completedPlansCount} completed plan${completedPlansCount === 1 ? '' : 's'}`}
        />
        <MetricCard
          label="Current outstanding"
          value={formatPaiseToINR(currentCreditHealth.totalOutstanding)}
          helper={
            snapshotDeltas.hasChange
              ? `Net change: ${snapshotDeltas.netBalanceChange > 0 ? '+' : ''}${formatPaiseToINR(snapshotDeltas.netBalanceChange)}`
              : 'Baseline snapshot recorded'
          }
        />
        <MetricCard
          label="Current overall utilization"
          value={
            currentCreditHealth.overallUtilization !== null
              ? formatUtilization(currentCreditHealth.overallUtilization, { maxDecimals: 2 })
              : '—'
          }
          helper={
            snapshotDeltas.hasChange
              ? `Net change: ${snapshotDeltas.netUtilizationChangePoints > 0 ? '+' : ''}${snapshotDeltas.netUtilizationChangePoints} pp`
              : `Of ${formatPaiseToINR(currentCreditHealth.totalCreditLimit)} total limit`
          }
        />
        <MetricCard
          label="Pending planned repayments"
          value={formatPaiseToINR(summary.projectedRemainingAllocation)}
          helper={
            summary.pendingActionCount > 0
              ? `${summary.pendingActionCount} action${summary.pendingActionCount === 1 ? '' : 's'} awaiting confirmation`
              : 'No pending actions'
          }
        />
      </section>

      <p className="text-[11px] leading-4 text-ink-muted">
        Total recorded repayments count only payments you confirmed on My Action Plan. Net balance changes also reflect card profile edits and are never fabricated from simulations.
      </p>

      {/* Historical utilization / outstanding chart */}
      <CreditHealthHistoryChart
        snapshots={creditHealthHistory}
        targetUtilization={activeGoal?.targetUtilization ?? 30}
      />

      {/* Activity + Milestones/Score/Goal */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <RepaymentActivityList
            completedActions={completedActions}
            hasActivePlan={Boolean(activePlan)}
          />
          {savedPlans.length > 0 && (
            <PlanHistory
              plans={savedPlans}
              selectedPlanId={activePlan?.id ?? null}
              onSelectPlan={() => navigate('/action-plan')}
            />
          )}
        </div>

        <div className="space-y-4">
          <FinancialMilestones milestones={milestones} />

          <RecordedScoreSummary latestScore={scoreHistory?.latestScore ?? null} />

          {activeGoal && (
            <Card className="space-y-3">
              <div className="flex items-center gap-2">
                <Target className="h-4 w-4 text-forest shrink-0" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-ink">Borrowing goal gap</h2>
              </div>
              <p className="text-xs text-ink-secondary">
                {formatCompactINR(activeGoal.targetLoanAmount)}{' '}
                {formatGoalTypeLabel(activeGoal.goalType).toLowerCase()} · Target{' '}
                {formatUtilization(activeGoal.targetUtilization)}
              </p>
              <dl className="grid grid-cols-2 gap-3 rounded-control border border-line bg-canvas p-3 text-xs">
                <div>
                  <dt className="text-ink-muted">Reduction needed</dt>
                  <dd className="cp-tabular mt-0.5 font-semibold text-forest">
                    {formatPaiseToINR(activeGoal.progress.requiredBalanceReduction)}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-muted">Est. timeline</dt>
                  <dd className="cp-tabular mt-0.5 font-semibold text-ink">
                    {activeGoal.progress.estimatedMonthsToTarget === null
                      ? '—'
                      : activeGoal.progress.estimatedMonthsToTarget === 0
                        ? 'Achieved'
                        : `~${activeGoal.progress.estimatedMonthsToTarget} mo`}
                  </dd>
                </div>
              </dl>
              <Link
                to="/goals"
                className="inline-flex items-center gap-1 text-xs font-medium text-action hover:text-forest hover:underline"
              >
                Review goal &amp; EMI simulator
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
