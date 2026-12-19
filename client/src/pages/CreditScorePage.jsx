import { Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { PageHeading } from '../components/layout/PageHeading.jsx';
import { CreditBureauSelector } from '../components/scores/CreditBureauSelector.jsx';
import { CreditEducationAccordion } from '../components/scores/CreditEducationAccordion.jsx';
import { CreditHealthFactors } from '../components/scores/CreditHealthFactors.jsx';
import { CreditImprovementActions } from '../components/scores/CreditImprovementActions.jsx';
import { CreditScoreHero } from '../components/scores/CreditScoreHero.jsx';
import { CreditScoreHistoryChart } from '../components/scores/CreditScoreHistoryChart.jsx';
import { RecordScoreModal } from '../components/scores/RecordScoreModal.jsx';
import { ScoreObservationHistory } from '../components/scores/ScoreObservationHistory.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Skeleton } from '../components/ui/Skeleton.jsx';
import { useAppData } from '../context/AppContext.jsx';
import { fetchScores, recordScore } from '../services/api.js';
import {
  buildCreditHealthFactors,
  buildCreditImprovementActions,
  getTodayUtcIso,
  SUPPORTED_BUREAUS,
} from '../utils/creditScoreUtils.js';

export function CreditScorePage() {
  const { dashboard, refreshTick, refreshAll, showToast } = useAppData();

  const [scoresData, setScoresData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedBureau, setSelectedBureau] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);

  const loadScores = useCallback(async (signal) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchScores(null, signal);
      setScoresData(data);
      setSelectedBureau((current) => current ?? data.latestScore?.bureau ?? 'CIBIL');
    } catch (err) {
      if (err?.name === 'AbortError') return;
      setError(err.message || 'Unable to load credit score observations.');
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadScores(controller.signal);
    return () => controller.abort();
  }, [loadScores, refreshTick]);

  const supportedBureaus = scoresData?.supportedBureaus ?? [...SUPPORTED_BUREAUS];
  const activeBureau = selectedBureau ?? scoresData?.latestScore?.bureau ?? supportedBureaus[0];
  const bureauSummaries = scoresData?.bureaus ?? {};
  const activeBureauSummary = bureauSummaries[activeBureau] ?? null;
  const activeBureauEntries = activeBureauSummary?.history ?? [];

  const factors = useMemo(() => buildCreditHealthFactors(dashboard), [dashboard]);
  const improvementActions = useMemo(
    () => buildCreditImprovementActions(dashboard),
    [dashboard]
  );

  const maxDateIso = dashboard?.evaluationDate ?? getTodayUtcIso();

  async function handleSaveScore(payload) {
    const result = await recordScore(payload);
    setModalOpen(false);
    setSelectedBureau(result.entry.bureau);
    refreshAll();
    showToast({
      type: 'success',
      title: `${result.entry.bureau} score recorded`,
      message: `Saved observation of ${result.entry.score}. Card balances were not modified.`,
    });
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="Understand your credit score"
        description="Track your reported credit score, understand relevant credit health factors, and take meaningful steps towards improvement."
        action={
          <Button onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Record new score
          </Button>
        }
      />

      {loading && !scoresData && (
        <div className="space-y-5" aria-busy="true" aria-label="Loading credit score data">
          <Skeleton className="h-10 w-80 rounded-control" />
          <Skeleton className="h-52 rounded-card" />
          <Skeleton className="h-64 rounded-card" />
        </div>
      )}

      {error && !scoresData && (
        <ErrorState
          title="Unable to load credit score history"
          message={error}
          onRetry={() => loadScores()}
          retrying={loading}
        />
      )}

      {scoresData && (
        <>
          <CreditBureauSelector
            bureaus={supportedBureaus}
            bureauSummaries={bureauSummaries}
            selectedBureau={activeBureau}
            onSelectBureau={setSelectedBureau}
          />

          <CreditScoreHero
            bureau={activeBureau}
            bureauSummary={activeBureauSummary}
            evaluationDate={maxDateIso}
            onRecordScore={() => setModalOpen(true)}
          />

          <div className="grid gap-4 lg:grid-cols-2">
            <CreditScoreHistoryChart
              bureau={activeBureau}
              entries={activeBureauEntries}
            />
            <ScoreObservationHistory
              bureau={activeBureau}
              entries={activeBureauEntries}
            />
          </div>

          <CreditHealthFactors
            observable={factors.observable}
            unavailable={factors.unavailable}
          />

          <CreditImprovementActions
            actions={improvementActions}
            onOpenRecordScore={() => setModalOpen(true)}
          />

          <CreditEducationAccordion />
        </>
      )}

      <RecordScoreModal
        open={modalOpen}
        defaultBureau={activeBureau}
        maxDateIso={maxDateIso}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSaveScore}
      />
    </div>
  );
}
