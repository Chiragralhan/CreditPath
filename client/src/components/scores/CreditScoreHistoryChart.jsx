import { TrendingUp } from 'lucide-react';
import { SCORE_MAX, SCORE_MIN, sortObservationsChronologically } from '../../utils/creditScoreUtils.js';
import { formatIsoDate } from '../../utils/formatters.js';
import { Card } from '../ui/Card.jsx';

const SVG_WIDTH = 640;
const SVG_HEIGHT = 220;
const PAD = { top: 20, right: 24, bottom: 38, left: 48 };
const PLOT_W = SVG_WIDTH - PAD.left - PAD.right;
const PLOT_H = SVG_HEIGHT - PAD.top - PAD.bottom;

export function CreditScoreHistoryChart({ bureau, entries = [] }) {
  const ordered = sortObservationsChronologically(entries);
  const ticks = [300, 450, 600, 750, 900];

  const getY = (score) => {
    const clamped = Math.max(SCORE_MIN, Math.min(SCORE_MAX, score));
    const ratio = (clamped - SCORE_MIN) / (SCORE_MAX - SCORE_MIN);
    return PAD.top + PLOT_H - ratio * PLOT_H;
  };

  const getX = (index) => {
    if (ordered.length <= 1) return PAD.left + PLOT_W / 2;
    return PAD.left + (index / (ordered.length - 1)) * PLOT_W;
  };

  const points = ordered.map((entry, idx) => ({
    entry,
    x: getX(idx),
    y: getY(entry.score),
    dateLabel: formatIsoDate(entry.recordedDate),
  }));

  const linePath = points
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');

  const areaPath =
    points.length >= 2
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(PAD.top + PLOT_H).toFixed(1)} L ${points[0].x.toFixed(1)} ${(PAD.top + PLOT_H).toFixed(1)} Z`
      : '';

  return (
    <Card className="space-y-4">
      <div>
        <h2 className="text-base font-semibold tracking-tight text-ink">
          {bureau} score history
        </h2>
        <p className="mt-0.5 text-xs text-ink-secondary">
          Sequential recorded observations for {bureau} on the full 300–900 scale (no cross-bureau averaging or extrapolation).
        </p>
      </div>

      {ordered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-control border border-dashed border-line-strong bg-canvas px-6 py-10 text-center">
          <TrendingUp className="h-7 w-7 text-ink-muted" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium text-ink">No {bureau} observations yet</p>
          <p className="mt-1 max-w-sm text-xs text-ink-secondary">
            Record your first {bureau} score observation to start tracking its history separately.
          </p>
        </div>
      ) : (
        <>
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
              role="img"
              aria-label={`Sequential ${bureau} credit score history chart showing ${ordered.length} observation${ordered.length === 1 ? '' : 's'} on the 300 to 900 scale. Latest recorded score is ${ordered[ordered.length - 1].score}.`}
              className="w-full min-w-[320px] max-w-full"
            >
              {ticks.map((tick) => {
                const y = getY(tick);
                return (
                  <g key={tick}>
                    <line
                      x1={PAD.left}
                      y1={y}
                      x2={SVG_WIDTH - PAD.right}
                      y2={y}
                      stroke="#E3E9E4"
                      strokeDasharray={tick === 300 ? undefined : '4 4'}
                    />
                    <text
                      x={PAD.left - 8}
                      y={y + 4}
                      textAnchor="end"
                      fontSize="11"
                      fill="#6E7F78"
                      className="cp-tabular"
                    >
                      {tick}
                    </text>
                  </g>
                );
              })}

              {areaPath && <path d={areaPath} fill="#167D5A" fillOpacity="0.08" />}

              {points.length >= 2 && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="#123C32"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {points.map((pt, idx) => {
                const isLast = idx === points.length - 1;
                const showDate =
                  points.length <= 6 || idx === 0 || isLast || idx % 2 === 0;
                const showScore = points.length <= 7 || idx === 0 || isLast;

                return (
                  <g key={pt.entry.id ?? idx}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isLast ? 5.5 : 4}
                      fill={isLast ? '#167D5A' : '#FFFFFF'}
                      stroke="#123C32"
                      strokeWidth="2"
                    >
                      <title>
                        {pt.entry.bureau} · {pt.dateLabel}: {pt.entry.score} (
                        {pt.entry.isDemoData ? 'Synthetic demo' : 'Manually recorded'})
                      </title>
                    </circle>
                    {showScore && (
                      <text
                        x={pt.x}
                        y={pt.y - 11}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="600"
                        fill="#172B25"
                        className="cp-tabular"
                      >
                        {pt.entry.score}
                      </text>
                    )}
                    {showDate && (
                      <text
                        x={pt.x}
                        y={SVG_HEIGHT - 12}
                        textAnchor="middle"
                        fontSize="10"
                        fill="#6E7F78"
                      >
                        {pt.dateLabel.replace(/ \d{4}$/, '')}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          {ordered.length === 1 && (
            <p className="rounded-control border border-status-infoBorder bg-status-infoBg px-3.5 py-2.5 text-xs text-status-infoText">
              Only one {bureau} observation is recorded. Add future observations to visualize score changes over time.
            </p>
          )}
        </>
      )}
    </Card>
  );
}
