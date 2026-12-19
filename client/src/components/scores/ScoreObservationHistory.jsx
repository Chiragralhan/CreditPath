import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { useState } from 'react';
import { annotateSameBureauChanges } from '../../utils/creditScoreUtils.js';
import { formatIsoDate } from '../../utils/formatters.js';
import { Button } from '../ui/Button.jsx';
import { Card } from '../ui/Card.jsx';
import { StatusBadge } from '../ui/StatusBadge.jsx';

const INITIAL_VISIBLE = 8;

export function ScoreObservationHistory({ bureau, entries = [] }) {
  const [showAll, setShowAll] = useState(false);

  // Compute same-bureau deltas strictly in ascending chronological order, then display newest first.
  const annotated = annotateSameBureauChanges(entries).reverse();
  const visible = showAll ? annotated : annotated.slice(0, INITIAL_VISIBLE);

  return (
    <Card className="space-y-3">
      <div className="border-b border-line/70 pb-3">
        <h2 className="text-sm font-semibold text-ink">
          {bureau} observation history
        </h2>
        <p className="mt-0.5 text-xs text-ink-secondary">
          Changes compare only against the preceding observation from {bureau}.
        </p>
      </div>

      {annotated.length === 0 ? (
        <p className="py-4 text-xs text-ink-secondary">
          No {bureau} score observations have been recorded yet.
        </p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[440px] text-left text-xs">
              <thead>
                <tr className="border-b border-line text-[11px] font-medium text-ink-muted">
                  <th className="pb-2 pr-3">Observation date</th>
                  <th className="pb-2 pr-3">Bureau</th>
                  <th className="pb-2 pr-3">Score</th>
                  <th className="pb-2 pr-3">Change vs prev.</th>
                  <th className="pb-2 text-right">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {visible.map((entry) => {
                  const delta = entry.deltaFromPrevious;
                  return (
                    <tr key={entry.id} className="hover:bg-canvas/70">
                      <td className="cp-tabular py-2.5 pr-3 text-ink">
                        {formatIsoDate(entry.recordedDate)}
                      </td>
                      <td className="py-2.5 pr-3 text-ink-secondary">{entry.bureau}</td>
                      <td className="cp-tabular py-2.5 pr-3 font-semibold text-ink">
                        {entry.score}
                      </td>
                      <td className="cp-tabular py-2.5 pr-3">
                        {delta === null ? (
                          <span className="text-ink-muted">First entry</span>
                        ) : delta > 0 ? (
                          <span className="inline-flex items-center gap-0.5 font-medium text-action">
                            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />+{delta} pts
                          </span>
                        ) : delta < 0 ? (
                          <span className="inline-flex items-center gap-0.5 font-medium text-status-errorText">
                            <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
                            {delta} pts
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 text-ink-secondary">
                            <Minus className="h-3.5 w-3.5" aria-hidden="true" />0 pts
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 text-right">
                        <StatusBadge
                          tone={entry.isDemoData ? 'info' : 'success'}
                          label={entry.isDemoData ? 'Synthetic demo' : 'Manually recorded'}
                          showIcon={false}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {annotated.length > INITIAL_VISIBLE && (
            <div className="pt-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowAll((prev) => !prev)}
              >
                {showAll
                  ? 'Show fewer observations'
                  : `Show all ${annotated.length} observations`}
              </Button>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
