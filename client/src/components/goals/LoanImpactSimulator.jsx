import { Loader2, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { simulateLoan } from '../../services/api.js';
import { formatPaiseToINR, paiseToRupeeInput } from '../../utils/formatters.js';
import {
  summarizeLoanComparison,
  validateLoanSimulationForm,
} from '../../utils/goalsProgressUtils.js';
import { isLatestRequest } from '../../utils/plannerUtils.js';
import { cn } from '../../utils/cn.js';
import { Button } from '../ui/Button.jsx';
import { Card } from '../ui/Card.jsx';
import { ErrorState } from '../ui/ErrorState.jsx';
import { StatusBadge } from '../ui/StatusBadge.jsx';

const DEFAULT_PRINCIPAL_PAISE = 100000000; // ₹10,00,000
const DEFAULT_TENURE_MONTHS = 60;
const DEFAULT_RATE_A = '12';
const DEFAULT_RATE_B = '9';
const DEBOUNCE_MS = 300;

const INPUT_CLASSES =
  'cp-tabular h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-sm font-medium text-ink transition-colors focus:border-action focus:outline-none focus:ring-2 focus:ring-action/20';

function LoanScenarioCard({ label, scenario, isLowerCost, isEqual }) {
  return (
    <div
      className={cn(
        'flex flex-col justify-between rounded-card border p-4',
        isLowerCost && !isEqual
          ? 'border-action bg-status-successBg/30'
          : 'border-line bg-canvas'
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-ink">{label}</p>
          <p className="cp-tabular text-xs text-ink-secondary">
            {scenario.annualInterestRate}% p.a. · {scenario.tenureMonths} months
          </p>
        </div>
        {isLowerCost && !isEqual && (
          <StatusBadge tone="success" label="Lower cost" showIcon={false} />
        )}
      </div>

      <div className="mt-3">
        <p className="text-[11px] text-ink-muted">Estimated monthly EMI</p>
        <p className="cp-tabular mt-0.5 text-2xl font-semibold tracking-tight text-ink">
          {formatPaiseToINR(scenario.monthlyEmi)}
        </p>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-line/80 pt-3 text-xs">
        <div>
          <dt className="text-ink-muted">Total interest</dt>
          <dd className="cp-tabular mt-0.5 font-semibold text-ink">
            {formatPaiseToINR(scenario.totalInterest)}
          </dd>
        </div>
        <div>
          <dt className="text-ink-muted">Total repayment</dt>
          <dd className="cp-tabular mt-0.5 font-semibold text-ink">
            {formatPaiseToINR(scenario.totalRepayment)}
          </dd>
        </div>
      </dl>
    </div>
  );
}

function LoanCostComparisonBar({ label, scenario, maxTotal, interestColorClass }) {
  const principalPct = maxTotal > 0 ? (scenario.principal / maxTotal) * 100 : 0;
  const interestPct = maxTotal > 0 ? (scenario.totalInterest / maxTotal) * 100 : 0;

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
        <span className="font-medium text-ink">
          {label} ({scenario.annualInterestRate}% p.a.)
        </span>
        <span className="cp-tabular text-ink-secondary">
          Total: <strong className="font-semibold text-ink">{formatPaiseToINR(scenario.totalRepayment)}</strong>
        </span>
      </div>
      <div
        role="img"
        aria-label={`${label}: principal ${formatPaiseToINR(scenario.principal)}, interest ${formatPaiseToINR(scenario.totalInterest)}, total ${formatPaiseToINR(scenario.totalRepayment)}.`}
        className="flex h-4 w-full overflow-hidden rounded-full bg-surface-subtle"
      >
        <div
          className="h-full bg-forest transition-[width] duration-300"
          style={{ width: `${principalPct}%` }}
          title={`Principal: ${formatPaiseToINR(scenario.principal)}`}
        />
        {scenario.totalInterest > 0 && (
          <div
            className={cn('h-full transition-[width] duration-300', interestColorClass)}
            style={{ width: `${interestPct}%` }}
            title={`Total interest: ${formatPaiseToINR(scenario.totalInterest)}`}
          />
        )}
      </div>
    </div>
  );
}

export function LoanImpactSimulator({ activeGoal }) {
  const goalPrincipalPaise = activeGoal?.targetLoanAmount ?? DEFAULT_PRINCIPAL_PAISE;
  const goalTenureMonths = activeGoal?.loanTenureMonths ?? DEFAULT_TENURE_MONTHS;

  const [values, setValues] = useState({
    principal: paiseToRupeeInput(goalPrincipalPaise),
    tenureMonths: String(goalTenureMonths),
    firstAnnualInterestRate: DEFAULT_RATE_A,
    secondAnnualInterestRate: DEFAULT_RATE_B,
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [simulation, setSimulation] = useState(null);
  const [isSimulating, setIsSimulating] = useState(false);
  const [simError, setSimError] = useState(null);
  const [initializedFromGoalId, setInitializedFromGoalId] = useState(activeGoal?.id ?? null);

  const requestSeqRef = useRef(0);
  const abortRef = useRef(null);
  const debounceRef = useRef(null);

  // Sync defaults only when switching to a different goal ID
  useEffect(() => {
    if (activeGoal && activeGoal.id !== initializedFromGoalId) {
      setValues({
        principal: paiseToRupeeInput(activeGoal.targetLoanAmount),
        tenureMonths: String(activeGoal.loanTenureMonths),
        firstAnnualInterestRate: DEFAULT_RATE_A,
        secondAnnualInterestRate: DEFAULT_RATE_B,
      });
      setInitializedFromGoalId(activeGoal.id);
    }
  }, [activeGoal, initializedFromGoalId]);

  const runSimulation = useCallback(async (payload) => {
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const seq = requestSeqRef.current + 1;
    requestSeqRef.current = seq;

    setIsSimulating(true);
    setSimError(null);
    try {
      const result = await simulateLoan(payload, controller.signal);
      if (!isLatestRequest(seq, requestSeqRef.current)) return;
      setSimulation(result);
    } catch (error) {
      if (error?.name === 'AbortError' || !isLatestRequest(seq, requestSeqRef.current)) return;
      setSimError(error.message || 'Unable to run hypothetical loan simulation.');
    } finally {
      if (isLatestRequest(seq, requestSeqRef.current)) {
        setIsSimulating(false);
      }
    }
  }, []);

  useEffect(() => {
    const validation = validateLoanSimulationForm(values);
    setFieldErrors(validation.fieldErrors);
    if (!validation.valid) {
      return undefined;
    }

    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (simulation === null) {
      runSimulation(validation.payload);
      return undefined;
    }

    debounceRef.current = setTimeout(() => {
      runSimulation(validation.payload);
    }, DEBOUNCE_MS);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values, runSimulation]);

  useEffect(() => () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (abortRef.current) abortRef.current.abort();
  }, []);

  function handleChange(field) {
    return (event) => {
      setValues((prev) => ({ ...prev, [field]: event.target.value }));
    };
  }

  function handleResetToGoal() {
    setValues({
      principal: paiseToRupeeInput(goalPrincipalPaise),
      tenureMonths: String(goalTenureMonths),
      firstAnnualInterestRate: DEFAULT_RATE_A,
      secondAnnualInterestRate: DEFAULT_RATE_B,
    });
  }

  const comparison = summarizeLoanComparison(simulation);
  const maxTotal = simulation
    ? Math.max(
        simulation.firstScenario.totalRepayment,
        simulation.secondScenario.totalRepayment
      )
    : 0;
  const hasValidationErrors = Object.keys(fieldErrors).length > 0;
  const isOutdated = isSimulating || hasValidationErrors;

  return (
    <Card className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold tracking-tight text-ink">
              See what better borrowing terms could mean
            </h2>
            <StatusBadge tone="info" label="Hypothetical estimate" showIcon={false} />
          </div>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Compare two hypothetical interest rates to understand how borrowing costs can change.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isSimulating && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-action">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              Recalculating…
            </span>
          )}
          <Button variant="ghost" size="sm" onClick={handleResetToGoal}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset to goal
          </Button>
        </div>
      </div>

      {/* Editable inputs */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1">
          <label htmlFor="loan-sim-principal" className="block text-xs font-medium text-ink">
            Loan amount (₹)
          </label>
          <input
            id="loan-sim-principal"
            type="text"
            inputMode="decimal"
            value={values.principal}
            onChange={handleChange('principal')}
            className={INPUT_CLASSES}
          />
          {fieldErrors.principal && (
            <p role="alert" className="text-[11px] font-medium text-status-errorText">
              {fieldErrors.principal}
            </p>
          )}
        </div>

        <div className="space-y-1">
          <label htmlFor="loan-sim-tenure" className="block text-xs font-medium text-ink">
            Tenure (months)
          </label>
          <input
            id="loan-sim-tenure"
            type="number"
            min="1"
            max="480"
            step="1"
            value={values.tenureMonths}
            onChange={handleChange('tenureMonths')}
            className={INPUT_CLASSES}
          />
          {fieldErrors.tenureMonths && (
            <p role="alert" className="text-[11px] font-medium text-status-errorText">
              {fieldErrors.tenureMonths}
            </p>
          )}
        </div>

        <div className="space-y-1">
          <label htmlFor="loan-sim-rate-a" className="block text-xs font-medium text-ink">
            Scenario A rate (% p.a.)
          </label>
          <input
            id="loan-sim-rate-a"
            type="number"
            min="0"
            max="100"
            step="0.25"
            value={values.firstAnnualInterestRate}
            onChange={handleChange('firstAnnualInterestRate')}
            className={INPUT_CLASSES}
          />
          {fieldErrors.firstAnnualInterestRate && (
            <p role="alert" className="text-[11px] font-medium text-status-errorText">
              {fieldErrors.firstAnnualInterestRate}
            </p>
          )}
        </div>

        <div className="space-y-1">
          <label htmlFor="loan-sim-rate-b" className="block text-xs font-medium text-ink">
            Scenario B rate (% p.a.)
          </label>
          <input
            id="loan-sim-rate-b"
            type="number"
            min="0"
            max="100"
            step="0.25"
            value={values.secondAnnualInterestRate}
            onChange={handleChange('secondAnnualInterestRate')}
            className={INPUT_CLASSES}
          />
          {fieldErrors.secondAnnualInterestRate && (
            <p role="alert" className="text-[11px] font-medium text-status-errorText">
              {fieldErrors.secondAnnualInterestRate}
            </p>
          )}
        </div>
      </div>

      {simError && (
        <ErrorState
          title="Loan simulation failed"
          message={simError}
          onRetry={() => {
            const v = validateLoanSimulationForm(values);
            if (v.valid) runSimulation(v.payload);
          }}
          retrying={isSimulating}
        />
      )}

      {simulation && comparison && (
        <div className={cn('space-y-4 transition-opacity', isOutdated && 'opacity-70')}>
          <div className="grid gap-3.5 md:grid-cols-2">
            <LoanScenarioCard
              label="Scenario A"
              scenario={simulation.firstScenario}
              isLowerCost={comparison.winner === 'first'}
              isEqual={comparison.winner === 'equal'}
            />
            <LoanScenarioCard
              label="Scenario B"
              scenario={simulation.secondScenario}
              isLowerCost={comparison.winner === 'second'}
              isEqual={comparison.winner === 'equal'}
            />
          </div>

          <div className="rounded-control border border-line bg-surface-subtle/60 px-4 py-3 text-xs">
            <p className="font-semibold text-ink">{comparison.headline}</p>
            <p className="cp-tabular mt-0.5 text-ink-secondary">{comparison.summary}</p>
          </div>

          {/* Shared-scale stacked horizontal cost comparison */}
          <div className="space-y-3 rounded-control border border-line bg-canvas p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-ink">
                Total borrowing cost comparison (shared scale)
              </p>
              <div className="flex items-center gap-4 text-[11px] text-ink-secondary">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-forest" aria-hidden="true" />
                  Principal
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-[#C4821B]" aria-hidden="true" />
                  Higher-cost interest
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-action" aria-hidden="true" />
                  Lower-cost interest
                </span>
              </div>
            </div>

            <LoanCostComparisonBar
              label="Scenario A"
              scenario={simulation.firstScenario}
              maxTotal={maxTotal}
              interestColorClass={comparison.winner === 'first' ? 'bg-action' : 'bg-[#C4821B]'}
            />
            <LoanCostComparisonBar
              label="Scenario B"
              scenario={simulation.secondScenario}
              maxTotal={maxTotal}
              interestColorClass={comparison.winner === 'second' ? 'bg-action' : 'bg-[#C4821B]'}
            />
          </div>
        </div>
      )}

      <p className="border-t border-line/70 pt-3 text-[11px] leading-4 text-ink-muted">
        Interest rates are hypothetical user-adjustable examples, not lender offers. EMI estimates use
        the standard reducing-balance formula (or principal ÷ tenure for 0%), exclude fees/charges,
        and never map credit scores or utilization to guaranteed loan rates or approval.
      </p>
    </Card>
  );
}
