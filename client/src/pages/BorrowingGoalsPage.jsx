import { Plus, Target } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { BorrowingGoalHero } from '../components/goals/BorrowingGoalHero.jsx';
import { GoalFeasibilityNotice } from '../components/goals/GoalFeasibilityNotice.jsx';
import { GoalFinancialGap } from '../components/goals/GoalFinancialGap.jsx';
import { GoalFormModal } from '../components/goals/GoalFormModal.jsx';
import { GoalTimeline } from '../components/goals/GoalTimeline.jsx';
import { LoanImpactSimulator } from '../components/goals/LoanImpactSimulator.jsx';
import { PageHeading } from '../components/layout/PageHeading.jsx';
import { Button } from '../components/ui/Button.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Skeleton } from '../components/ui/Skeleton.jsx';
import { useAppData } from '../context/AppContext.jsx';
import { createGoal, fetchGoals, updateGoal } from '../services/api.js';

export function BorrowingGoalsPage() {
  const { refreshTick, refreshAll, showToast } = useAppData();

  const [goalsData, setGoalsData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [modalState, setModalState] = useState({ open: false, mode: 'edit' });

  const loadGoals = useCallback(async (signal) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchGoals(signal);
      setGoalsData(data);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      setError(err.message || 'Unable to load borrowing goals.');
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadGoals(controller.signal);
    return () => controller.abort();
  }, [loadGoals, refreshTick]);

  const activeGoal = goalsData?.activeGoal ?? null;

  async function handleSaveGoal(payload) {
    if (modalState.mode === 'edit' && activeGoal) {
      await updateGoal(activeGoal.id, payload);
      setModalState({ open: false, mode: 'edit' });
      refreshAll();
      showToast({
        type: 'success',
        title: 'Borrowing goal updated',
        message: 'Your target utilization gap and timeline estimate have been refreshed.',
      });
    } else {
      await createGoal(payload);
      setModalState({ open: false, mode: 'edit' });
      refreshAll();
      showToast({
        type: 'success',
        title: 'Borrowing goal created',
        message: 'Your new planning goal is now active.',
      });
    }
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="Build towards your next big goal"
        description="Understand what needs to change in your credit health before your next borrowing decision."
        action={
          !activeGoal &&
          !loading && (
            <Button onClick={() => setModalState({ open: true, mode: 'create' })}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create goal
            </Button>
          )
        }
      />

      {loading && !goalsData && (
        <div className="space-y-4" aria-busy="true" aria-label="Loading borrowing goal">
          <Skeleton className="h-48 rounded-card" />
          <Skeleton className="h-56 rounded-card" />
          <Skeleton className="h-36 rounded-card" />
        </div>
      )}

      {error && !goalsData && (
        <ErrorState
          title="Unable to load borrowing goals"
          message={error}
          onRetry={() => loadGoals()}
          retrying={loading}
        />
      )}

      {goalsData && !activeGoal && (
        <EmptyState
          icon={Target}
          title="No active borrowing goal yet"
          description="Set a target loan amount, intended application date, and utilization target to see your simplified timeline."
          action={
            <Button onClick={() => setModalState({ open: true, mode: 'create' })}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create borrowing goal
            </Button>
          }
        />
      )}

      {activeGoal && (
        <div className="space-y-5">
          <BorrowingGoalHero
            goal={activeGoal}
            onEdit={() => setModalState({ open: true, mode: 'edit' })}
          />
          <GoalFeasibilityNotice
            goal={activeGoal}
            onEditGoal={() => setModalState({ open: true, mode: 'edit' })}
          />
          <GoalFinancialGap goal={activeGoal} />
          <GoalTimeline goal={activeGoal} />
        </div>
      )}

      {/* Loan impact simulator works with or without an active goal */}
      {goalsData && <LoanImpactSimulator activeGoal={activeGoal} />}

      <GoalFormModal
        open={modalState.open}
        mode={modalState.mode}
        goal={modalState.mode === 'edit' ? activeGoal : null}
        onClose={() => setModalState({ open: false, mode: 'edit' })}
        onSubmit={handleSaveGoal}
      />
    </div>
  );
}
