import { EyeOff } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card } from '../ui/Card.jsx';
import { StatusBadge } from '../ui/StatusBadge.jsx';

export function CreditHealthFactors({ observable = [], unavailable = [] }) {
  return (
    <section aria-label="Credit health factor analysis" className="space-y-4">
      <div>
        <h2 className="text-base font-semibold tracking-tight text-ink">
          What could be affecting your credit health?
        </h2>
        <p className="mt-0.5 text-xs text-ink-secondary">
          Separated honestly between factors observable in CreditPath and factors that require a full credit report. No arbitrary score weights are assigned.
        </p>
      </div>

      {/* Observable factors */}
      <div className="grid gap-3.5 md:grid-cols-3">
        {observable.map((factor) => (
          <Card key={factor.id} padding="sm" className="flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-semibold text-ink">{factor.title}</h3>
                <StatusBadge tone={factor.tone} label={factor.statusLabel} showIcon={false} />
              </div>
              <p className="cp-tabular text-xs font-semibold text-forest">{factor.metric}</p>
              <p className="text-xs leading-5 text-ink-secondary">{factor.explanation}</p>
            </div>

            {factor.links?.length > 0 && (
              <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line/70 pt-2.5">
                {factor.links.map((link) => (
                  <Link
                    key={`${factor.id}-${link.to}-${link.label}`}
                    to={link.to}
                    className="text-xs font-medium text-action hover:text-forest hover:underline"
                  >
                    {link.label} →
                  </Link>
                ))}
              </div>
            )}
          </Card>
        ))}
      </div>

      {/* Factors not observable in CreditPath */}
      <Card className="space-y-3 bg-canvas/80">
        <div className="flex items-center gap-2">
          <EyeOff className="h-4 w-4 text-ink-muted shrink-0" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-ink">
            Factors requiring a full credit report
          </h3>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {unavailable.map((factor) => (
            <div
              key={factor.id}
              className="rounded-control border border-line bg-surface p-3 space-y-1"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink">{factor.title}</span>
                <StatusBadge tone="neutral" label={factor.statusLabel} showIcon={false} />
              </div>
              <p className="text-[11px] leading-4 text-ink-secondary">{factor.explanation}</p>
            </div>
          ))}
        </div>
      </Card>
    </section>
  );
}
