import { ArrowRight, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatIsoDate } from '../../utils/formatters.js';
import { Card } from '../ui/Card.jsx';
import { StatusBadge } from '../ui/StatusBadge.jsx';

export function RecordedScoreSummary({ latestScore }) {
  return (
    <Card className="flex flex-col justify-between gap-3">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-forest shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-ink">Latest recorded score</h2>
          </div>
          {latestScore?.isDemoData && (
            <StatusBadge tone="info" label="Synthetic history" showIcon={false} />
          )}
        </div>

        {latestScore ? (
          <div>
            <p className="cp-tabular text-3xl font-semibold tracking-tight text-ink">
              {latestScore.score}
            </p>
            <p className="mt-0.5 text-xs text-ink-secondary">
              {latestScore.bureau} · Observed {formatIsoDate(latestScore.recordedDate)}
            </p>
          </div>
        ) : (
          <p className="text-xs text-ink-secondary">No credit score observations recorded yet.</p>
        )}

        <p className="text-[11px] leading-4 text-ink-muted">
          Credit health indicators can change before those changes are reflected in a newly reported
          credit score. Repayments never alter your recorded score automatically.
        </p>
      </div>

      <Link
        to="/credit-score"
        className="inline-flex items-center gap-1 self-start text-xs font-medium text-action hover:text-forest hover:underline"
      >
        View credit score &amp; history
        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </Link>
    </Card>
  );
}
