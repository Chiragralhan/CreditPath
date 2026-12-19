import { Loader2, RotateCcw } from 'lucide-react';
import { formatPaiseToINR } from '../../utils/formatters.js';
import { cn } from '../../utils/cn.js';
import { Button } from '../ui/Button.jsx';
import { Card } from '../ui/Card.jsx';

export function BudgetControl({
  rawInput,
  onInputChange,
  onSliderChange,
  onSelectShortcut,
  onResetBudget,
  savedBudgetPaise,
  currentBudgetPaise,
  sliderConfig,
  shortcuts = [],
  error,
  isSimulating,
}) {
  const isModifiedFromSaved =
    currentBudgetPaise !== null && currentBudgetPaise !== savedBudgetPaise;

  const sliderValue =
    currentBudgetPaise !== null
      ? Math.max(sliderConfig.min, Math.min(sliderConfig.max, currentBudgetPaise))
      : 0;

  return (
    <Card className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <label
            htmlFor="repayment-budget-input"
            className="text-sm font-semibold text-ink"
          >
            Available repayment budget
          </label>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Saved monthly budget:{' '}
            <strong className="cp-tabular font-medium text-ink">
              {formatPaiseToINR(savedBudgetPaise)}
            </strong>
            {isModifiedFromSaved && (
              <span className="ml-2 inline-flex items-center rounded-full border border-status-infoBorder bg-status-infoBg px-2 py-0.5 text-[10px] font-medium text-status-infoText">
                What-if simulation
              </span>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isSimulating && (
            <span
              role="status"
              aria-live="polite"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-action"
            >
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              Recalculating…
            </span>
          )}
          {isModifiedFromSaved && (
            <Button variant="ghost" size="sm" onClick={onResetBudget}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset to {formatPaiseToINR(savedBudgetPaise)}
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="relative w-full sm:w-56 shrink-0">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg font-semibold text-ink-secondary"
          >
            ₹
          </span>
          <input
            id="repayment-budget-input"
            type="text"
            inputMode="decimal"
            value={rawInput}
            onChange={(e) => onInputChange(e.target.value)}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? 'budget-input-error' : 'budget-input-hint'}
            className={cn(
              'cp-tabular h-12 w-full rounded-control border bg-surface pl-8 pr-3 text-xl font-semibold text-ink transition-colors focus:outline-none focus:ring-2',
              error
                ? 'border-status-errorBorder focus:border-[#A93636] focus:ring-[#A93636]/20'
                : 'border-line-strong focus:border-action focus:ring-action/20'
            )}
          />
        </div>

        <div className="flex-1 space-y-1.5">
          <input
            type="range"
            aria-label="Adjust repayment budget"
            min={sliderConfig.min}
            max={sliderConfig.max}
            step={sliderConfig.step}
            value={sliderValue}
            onChange={(e) => onSliderChange(Number(e.target.value))}
            className="h-2 w-full cursor-pointer appearance-none rounded-full bg-surface-subtle accent-[#167D5A]"
          />
          <div className="cp-tabular flex items-center justify-between text-[11px] text-ink-muted">
            <span>{formatPaiseToINR(sliderConfig.min)}</span>
            <span>
              Step {formatPaiseToINR(sliderConfig.step)}
              {currentBudgetPaise !== null && currentBudgetPaise > sliderConfig.max
                ? ' · Entered amount exceeds slider range'
                : ''}
            </span>
            <span>{formatPaiseToINR(sliderConfig.max)}</span>
          </div>
        </div>
      </div>

      {error ? (
        <p
          id="budget-input-error"
          role="alert"
          className="text-xs font-medium text-status-errorText"
        >
          {error}
        </p>
      ) : (
        <p id="budget-input-hint" className="text-[11px] text-ink-muted">
          Simulating different amounts never changes your saved monthly budget or card balances.
        </p>
      )}

      {shortcuts.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t border-line/70 pt-3">
          <span className="text-[11px] font-medium text-ink-muted">Quick amounts:</span>
          {shortcuts.map((shortcut) => {
            const active = currentBudgetPaise === shortcut.paise;
            return (
              <button
                key={shortcut.id}
                type="button"
                onClick={() => onSelectShortcut(shortcut.paise)}
                className={cn(
                  'cp-tabular rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                  active
                    ? 'border-forest bg-forest text-white'
                    : 'border-line bg-surface-subtle/60 text-ink-secondary hover:border-line-strong hover:text-ink'
                )}
              >
                {shortcut.label}
              </button>
            );
          })}
        </div>
      )}
    </Card>
  );
}
