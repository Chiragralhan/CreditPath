import { ArrowDownRight, ArrowUpRight, Minus, ShieldCheck } from 'lucide-react';
import { formatIsoDate } from '../../utils/formatters.js';
import { Card } from '../ui/Card.jsx';
import { StatusBadge } from '../ui/StatusBadge.jsx';

const MIN_SCORE = 300;
const MAX_SCORE = 900;

function getArcColor(score) {
  if (score >= 750) return '#167D5A';
  if (score >= 650) return '#C4821B';
  return '#B54747';
}

export function CreditScoreGauge({ latestScore, recentScoreHistory = [] }) {
  if (!latestScore) {
    return (
      <Card className="flex h-full flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-ink">Credit Score</h2>
          <StatusBadge tone="neutral" label="No score recorded" showIcon={false} />
        </div>
        <div className="flex flex-1 flex-col items-center justify-center py-6 text-center">
          <ShieldCheck className="h-8 w-8 text-ink-muted" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium text-ink">No bureau observation yet</p>
          <p className="mt-1 max-w-xs text-xs text-ink-secondary">
            Record your latest score manually from the Credit Score page.
          </p>
        </div>
      </Card>
    );
  }

  const clampedScore = Math.max(MIN_SCORE, Math.min(MAX_SCORE, latestScore.score));
  const fraction = (clampedScore - MIN_SCORE) / (MAX_SCORE - MIN_SCORE);
  const strokeColor = getArcColor(clampedScore);

  // Semicircle path radius = 78, centered at (100, 96)
  const radius = 78;
  const circumference = Math.PI * radius;
  const dashOffset = circumference * (1 - fraction);

  // Same-bureau delta from recorded history (only if >= 2 observations exist)
  const sameBureau = recentScoreHistory.filter((item) => item.bureau === latestScore.bureau);
  const previous = sameBureau.length >= 2 ? sameBureau[sameBureau.length - 2] : null;
  const delta = previous ? latestScore.score - previous.score : null;

  return (
    <Card className="flex h-full flex-col justify-between">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-ink">Credit Score</h2>
          <p className="mt-0.5 text-xs text-ink-secondary">
            {latestScore.bureau} · Observed {formatIsoDate(latestScore.recordedDate)}
          </p>
        </div>
        {latestScore.isDemoData && (
          <StatusBadge tone="info" label="Synthetic history" showIcon={false} />
        )}
      </div>

      <div className="mt-2 flex flex-col items-center">
        <div
          role="img"
          aria-label={`Latest recorded ${latestScore.bureau} credit score is ${latestScore.score} on a scale from 300 to 900.`}
          className="relative w-full max-w-[240px]"
        >
          <svg viewBox="0 0 200 112" className="w-full overflow-visible">
            {/* Background track */}
            <path
              d="M 22 96 A 78 78 0 0 1 178 96"
              fill="none"
              stroke="#E9EFEA"
              strokeWidth="14"
              strokeLinecap="round"
            />
            {/* Active progress arc */}
            <path
              d="M 22 96 A 78 78 0 0 1 178 96"
              fill="none"
              stroke={strokeColor}
              strokeWidth="14"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-[stroke-dashoffset] duration-500 ease-out"
            />
            <text x="22" y="110" fontSize="10" fill="#6E7F78" textAnchor="middle">
              300
            </text>
            <text x="100" y="10" fontSize="10" fill="#6E7F78" textAnchor="middle">
              600
            </text>
            <text x="178" y="110" fontSize="10" fill="#6E7F78" textAnchor="middle">
              900
            </text>
          </svg>
          <div className="pointer-events-none absolute inset-x-0 bottom-2 flex flex-col items-center">
            <span className="cp-tabular text-[38px] font-semibold leading-none tracking-tight text-ink">
              {latestScore.score}
            </span>
            {delta !== null && (
              <span className="mt-1.5 inline-flex items-center gap-0.5 text-xs font-medium text-ink-secondary">
                {delta > 0 ? (
                  <ArrowUpRight className="h-3.5 w-3.5 text-action" aria-hidden="true" />
                ) : delta < 0 ? (
                  <ArrowDownRight className="h-3.5 w-3.5 text-status-errorText" aria-hidden="true" />
                ) : (
                  <Minus className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                )}
                <span
                  className={
                    delta > 0
                      ? 'text-action'
                      : delta < 0
                        ? 'text-status-errorText'
                        : 'text-ink-secondary'
                  }
                >
                  {delta > 0 ? `+${delta}` : delta} pts
                </span>
                <span className="text-ink-muted">vs {formatIsoDate(previous.recordedDate)}</span>
              </span>
            )}
          </div>
        </div>
      </div>

      <p className="mt-3 border-t border-line/70 pt-2.5 text-[11px] leading-4 text-ink-muted">
        Scores range from 300 to 900; bureau scoring models are proprietary. CreditPath never predicts or fabricates score increases.
      </p>
    </Card>
  );
}
