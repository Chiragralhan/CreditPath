import { ArrowDownRight, ArrowUpRight, Minus, Plus, ShieldCheck } from 'lucide-react';
import {
  formatObservationFreshness,
  formatScoreChangeSentence,
  SCORE_MAX,
  SCORE_MIN,
} from '../../utils/creditScoreUtils.js';
import { formatIsoDate } from '../../utils/formatters.js';
import { Button } from '../ui/Button.jsx';
import { Card } from '../ui/Card.jsx';
import { StatusBadge } from '../ui/StatusBadge.jsx';

function getArcColor(score) {
  if (score >= 750) return '#167D5A';
  if (score >= 650) return '#C4821B';
  return '#B54747';
}

export function CreditScoreHero({
  bureau,
  bureauSummary,
  evaluationDate,
  onRecordScore,
}) {
  const latest = bureauSummary?.latestScore ?? null;
  const previous = bureauSummary?.previousScore ?? null;
  const delta = bureauSummary?.changeSincePrevious ?? null;

  if (!latest) {
    return (
      <Card className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-surface-subtle text-forest">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-ink">No {bureau} score recorded yet</h2>
            <p className="mt-1 max-w-lg text-xs leading-5 text-ink-secondary">
              CreditPath tracks scores separately for each bureau because scoring models and reporting
              dates differ. Add an observation if you have obtained your {bureau} score elsewhere.
            </p>
          </div>
        </div>
        <Button onClick={() => onRecordScore(bureau)} className="shrink-0">
          <Plus className="h-4 w-4" aria-hidden="true" />
          Record new score
        </Button>
      </Card>
    );
  }

  const clamped = Math.max(SCORE_MIN, Math.min(SCORE_MAX, latest.score));
  const fraction = (clamped - SCORE_MIN) / (SCORE_MAX - SCORE_MIN);
  const strokeColor = getArcColor(clamped);
  const radius = 82;
  const circumference = Math.PI * radius;
  const dashOffset = circumference * (1 - fraction);
  const freshness = formatObservationFreshness(latest.recordedDate, evaluationDate);

  return (
    <Card className="grid gap-6 md:grid-cols-[260px_1fr] md:items-center">
      {/* Semicircular 300-900 Gauge */}
      <div className="flex flex-col items-center justify-center">
        <div
          role="img"
          aria-label={`Latest recorded ${bureau} credit score is ${latest.score} on a scale from ${SCORE_MIN} to ${SCORE_MAX}.`}
          className="relative w-full max-w-[240px]"
        >
          <svg viewBox="0 0 210 118" className="w-full overflow-visible">
            <path
              d="M 23 102 A 82 82 0 0 1 187 102"
              fill="none"
              stroke="#E9EFEA"
              strokeWidth="15"
              strokeLinecap="round"
            />
            <path
              d="M 23 102 A 82 82 0 0 1 187 102"
              fill="none"
              stroke={strokeColor}
              strokeWidth="15"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-[stroke-dashoffset] duration-500 ease-out"
            />
            <text x="23" y="116" fontSize="10" fill="#6E7F78" textAnchor="middle">
              {SCORE_MIN}
            </text>
            <text x="105" y="10" fontSize="10" fill="#6E7F78" textAnchor="middle">
              600
            </text>
            <text x="187" y="116" fontSize="10" fill="#6E7F78" textAnchor="middle">
              {SCORE_MAX}
            </text>
          </svg>
          <div className="pointer-events-none absolute inset-x-0 bottom-3 flex flex-col items-center">
            <span className="cp-tabular text-[44px] font-semibold leading-none tracking-tight text-ink">
              {latest.score}
            </span>
            <span className="mt-1 text-[11px] font-medium uppercase tracking-wider text-ink-muted">
              {bureau}
            </span>
          </div>
        </div>
      </div>

      {/* Provenance, change, and CTA */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold tracking-tight text-ink">
                Latest recorded {bureau} score
              </h2>
              <StatusBadge
                tone={latest.isDemoData ? 'info' : 'success'}
                label={latest.isDemoData ? 'Synthetic demo history' : 'Manually recorded'}
                showIcon={false}
              />
            </div>
            <p className="text-xs text-ink-secondary">
              Observation date: <strong className="font-medium text-ink">{formatIsoDate(latest.recordedDate)}</strong>
              {freshness ? ` · ${freshness}` : ''}
            </p>
          </div>
          <Button onClick={() => onRecordScore(bureau)} size="sm" className="shrink-0">
            <Plus className="h-4 w-4" aria-hidden="true" />
            Record new score
          </Button>
        </div>

        {/* Same-bureau change sentence */}
        <div className="flex items-start gap-2.5 rounded-control border border-line bg-canvas px-3.5 py-2.5 text-xs leading-5 text-ink-secondary">
          {delta !== null ? (
            delta > 0 ? (
              <ArrowUpRight className="mt-0.5 h-4 w-4 shrink-0 text-action" aria-hidden="true" />
            ) : delta < 0 ? (
              <ArrowDownRight className="mt-0.5 h-4 w-4 shrink-0 text-status-errorText" aria-hidden="true" />
            ) : (
              <Minus className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" aria-hidden="true" />
            )
          ) : (
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-forest" aria-hidden="true" />
          )}
          <span>
            {formatScoreChangeSentence(
              bureau,
              delta,
              previous ? formatIsoDate(previous.recordedDate) : ''
            )}
          </span>
        </div>

        <p className="text-xs leading-5 text-ink-secondary">
          Your recorded score is one part of your overall credit profile. Your repayment history,
          credit utilization, and other factors can influence future bureau observations.
        </p>

        <p className="text-[11px] leading-4 text-ink-muted">
          CreditPath records scores you enter manually — it does not fetch or independently verify
          bureau reports, and never predicts score increases or loan approval eligibility.
        </p>
      </div>
    </Card>
  );
}
