import { CheckCircle2, Info, Percent, Scale, ShieldCheck } from 'lucide-react';
import { cn } from '../../utils/cn.js';
import { formatPaiseToINR, formatUtilization } from '../../utils/formatters.js';
import { STRATEGY_META, STRATEGY_ORDER } from '../../utils/plannerUtils.js';

const STRATEGY_ICONS = {
  credit_health_first: ShieldCheck,
  balanced: Scale,
  interest_savings_first: Percent,
};

function StrategyCard({ strategyId, plan, selected, onSelect, isInsufficient }) {
  const meta = STRATEGY_META[strategyId];
  const Icon = STRATEGY_ICONS[strategyId] ?? ShieldCheck;
  const highestUtil = plan?.projectedHighestUtilization;
  const interestSavings = plan?.estimatedMonthlyInterestSavings ?? 0;

  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={() => onSelect(strategyId)}
      className={cn(
        'flex h-full flex-col justify-between rounded-card border p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2',
        selected
          ? 'border-forest bg-[#F2F7F4] shadow-card ring-1 ring-forest'
          : 'border-line bg-surface hover:border-line-strong hover:bg-canvas'
      )}
    >
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div
            className={cn(
              'flex h-9 w-9 shrink-0 items-center justify-center rounded-control',
              selected ? 'bg-forest text-white' : 'bg-surface-subtle text-forest'
            )}
          >
            <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
          </div>
          <span
            className={cn(
              'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium',
              selected
                ? 'border-forest bg-forest text-white'
                : 'border-line bg-surface text-ink-muted'
            )}
          >
            {selected && <CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
            {selected ? 'Selected' : 'Select'}
          </span>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-ink">{meta.name}</h3>
          <p className="mt-1 text-xs leading-5 text-ink-secondary">{meta.description}</p>
        </div>
      </div>

      <div className="mt-4 space-y-2.5 border-t border-line/80 pt-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-[11px] text-ink-muted">Highest card util.</p>
            <p
              className={cn(
                'cp-tabular mt-0.5 text-base font-semibold',
                meta.primaryMetric === 'highest_utilization' || meta.primaryMetric === 'both'
                  ? 'text-forest'
                  : 'text-ink'
              )}
            >
              {highestUtil !== null && highestUtil !== undefined
                ? formatUtilization(highestUtil, { maxDecimals: 2 })
                : '—'}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-ink-muted">Est. monthly interest saved</p>
            <p
              className={cn(
                'cp-tabular mt-0.5 text-base font-semibold',
                meta.primaryMetric === 'interest_savings' || meta.primaryMetric === 'both'
                  ? 'text-action'
                  : 'text-ink'
              )}
            >
              {formatPaiseToINR(interestSavings)}
            </p>
          </div>
        </div>
        <p className="text-[11px] leading-4 text-ink-muted">
          {isInsufficient
            ? 'Identical required-payment allocation while budget is below minimum dues.'
            : meta.tradeoff}
        </p>
      </div>
    </button>
  );
}

export function StrategyComparison({
  strategies,
  selectedStrategy,
  onSelectStrategy,
  stale = false,
}) {
  if (!strategies) return null;

  const chf = strategies.credit_health_first;
  const isInsufficient = Boolean(chf?.insufficientBudget);
  const overallUtil = chf?.projectedOverallUtilization;

  return (
    <section aria-label="Strategy comparison" className="space-y-3">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-ink">
            Compare repayment strategies
          </h2>
          <p className="text-xs text-ink-secondary">
            Credit Health First is pre-selected to help lower your highest individual card utilization. Strategies are planning heuristics, not bureau scoring algorithms.
          </p>
        </div>
      </div>

      <div
        role="radiogroup"
        aria-label="Repayment strategy"
        className={cn(
          'grid gap-3.5 lg:grid-cols-3 transition-opacity',
          stale && 'opacity-70'
        )}
      >
        {STRATEGY_ORDER.map((strategyId) => (
          <StrategyCard
            key={strategyId}
            strategyId={strategyId}
            plan={strategies[strategyId]}
            selected={selectedStrategy === strategyId}
            onSelect={onSelectStrategy}
            isInsufficient={isInsufficient}
          />
        ))}
      </div>

      {!isInsufficient && overallUtil !== null && overallUtil !== undefined && (
        <div className="flex items-start gap-2.5 rounded-control border border-status-infoBorder bg-status-infoBg px-3.5 py-2.5 text-xs leading-5 text-status-infoText">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            <strong className="font-semibold text-ink">
              The total repayment is the same. What changes is where your money goes.
            </strong>{' '}
            All three strategies move your overall utilization to{' '}
            <strong className="cp-tabular font-semibold text-ink">
              {formatUtilization(overallUtil, { maxDecimals: 2 })}
            </strong>
            , while individual card utilization and estimated monthly interest savings differ.
          </span>
        </div>
      )}
    </section>
  );
}
