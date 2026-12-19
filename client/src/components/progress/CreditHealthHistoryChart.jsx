import { TrendingDown } from 'lucide-react';
import { useState } from 'react';
import {
  formatCompactINR,
  formatIsoDate,
  formatPaiseToINR,
  formatUtilization,
} from '../../utils/formatters.js';
import { computeSnapshotDeltas } from '../../utils/goalsProgressUtils.js';
import { cn } from '../../utils/cn.js';
import { Card } from '../ui/Card.jsx';

const SVG_WIDTH = 640;
const SVG_HEIGHT = 220;
const PAD = { top: 20, right: 24, bottom: 38, left: 60 };
const PLOT_W = SVG_WIDTH - PAD.left - PAD.right;
const PLOT_H = SVG_HEIGHT - PAD.top - PAD.bottom;

export function CreditHealthHistoryChart({ snapshots = [], targetUtilization = null }) {
  const [mode, setMode] = useState('utilization'); // 'utilization' | 'outstanding'
  const deltas = computeSnapshotDeltas(snapshots);
  const { ordered, hasHistory, hasChange, first, latest } = deltas;

  const isUtil = mode === 'utilization';

  let yMin = 0;
  let yMax = 100;
  if (hasHistory) {
    if (isUtil) {
      const vals = ordered.map((s) => s.overallUtilization);
      if (targetUtilization !== null) vals.push(targetUtilization);
      const maxVal = Math.max(...vals, 100);
      yMin = 0;
      yMax = Math.ceil(maxVal / 10) * 10;
    } else {
      const vals = ordered.map((s) => s.totalOutstanding);
      const maxVal = Math.max(...vals, 100);
      yMin = 0;
      yMax = maxVal === 0 ? 100000 : Math.ceil((maxVal * 1.1) / 100000) * 100000;
    }
  }

  const getY = (val) => {
    if (yMax === yMin) return PAD.top + PLOT_H / 2;
    const ratio = (val - yMin) / (yMax - yMin);
    return PAD.top + PLOT_H - ratio * PLOT_H;
  };

  const getX = (index) => {
    if (ordered.length <= 1) return PAD.left + PLOT_W / 2;
    return PAD.left + (index / (ordered.length - 1)) * PLOT_W;
  };

  const points = ordered.map((snap, index) => ({
    snap,
    x: getX(index),
    y: getY(isUtil ? snap.overallUtilization : snap.totalOutstanding),
    value: isUtil ? snap.overallUtilization : snap.totalOutstanding,
    dateLabel: formatIsoDate(snap.recordedAt?.slice(0, 10)),
  }));

  const linePath = points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');

  const areaPath =
    points.length >= 2
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(PAD.top + PLOT_H).toFixed(1)} L ${points[0].x.toFixed(1)} ${(PAD.top + PLOT_H).toFixed(1)} Z`
      : '';

  const tickValues = [yMin, yMin + (yMax - yMin) / 2, yMax];
  const targetY =
    isUtil && typeof targetUtilization === 'number' && targetUtilization >= yMin && targetUtilization <= yMax
      ? getY(targetUtilization)
      : null;

  return (
    <Card className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-ink">
            Credit health history
          </h2>
          <p className="mt-0.5 text-xs text-ink-secondary">
            Actual recorded snapshots plotted sequentially by event (not interpolated over time).
          </p>
        </div>

        <div
          role="group"
          aria-label="Chart metric"
          className="inline-flex self-start rounded-control border border-line bg-surface-subtle p-0.5"
        >
          <button
            type="button"
            onClick={() => setMode('utilization')}
            aria-pressed={isUtil}
            className={cn(
              'rounded-[8px] px-3 py-1 text-xs font-medium transition-colors',
              isUtil
                ? 'bg-surface text-forest shadow-sm'
                : 'text-ink-secondary hover:text-ink'
            )}
          >
            Utilization (%)
          </button>
          <button
            type="button"
            onClick={() => setMode('outstanding')}
            aria-pressed={!isUtil}
            className={cn(
              'rounded-[8px] px-3 py-1 text-xs font-medium transition-colors',
              !isUtil
                ? 'bg-surface text-forest shadow-sm'
                : 'text-ink-secondary hover:text-ink'
            )}
          >
            Outstanding (₹)
          </button>
        </div>
      </div>

      {!hasHistory ? (
        <div className="flex flex-col items-center justify-center rounded-control border border-dashed border-line-strong bg-canvas px-6 py-10 text-center">
          <TrendingDown className="h-7 w-7 text-ink-muted" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium text-ink">No recorded history snapshots yet</p>
          <p className="mt-1 max-w-sm text-xs text-ink-secondary">
            Add credit cards or record a repayment to begin tracking credit health snapshots over time.
          </p>
        </div>
      ) : (
        <>
          <div className="grid gap-3 rounded-control border border-line bg-canvas p-3 text-xs sm:grid-cols-3">
            <div>
              <p className="text-ink-muted">First recorded</p>
              <p className="cp-tabular mt-0.5 font-semibold text-ink">
                {isUtil
                  ? formatUtilization(first.overallUtilization, { maxDecimals: 2 })
                  : formatPaiseToINR(first.totalOutstanding)}
              </p>
              <p className="text-[11px] text-ink-muted">
                {formatIsoDate(first.recordedAt?.slice(0, 10))}
              </p>
            </div>
            <div>
              <p className="text-ink-muted">Latest recorded</p>
              <p className="cp-tabular mt-0.5 font-semibold text-forest">
                {isUtil
                  ? formatUtilization(latest.overallUtilization, { maxDecimals: 2 })
                  : formatPaiseToINR(latest.totalOutstanding)}
              </p>
              <p className="text-[11px] text-ink-muted">
                {formatIsoDate(latest.recordedAt?.slice(0, 10))}
              </p>
            </div>
            <div>
              <p className="text-ink-muted">Net change</p>
              <p
                className={cn(
                  'cp-tabular mt-0.5 font-semibold',
                  !hasChange
                    ? 'text-ink-muted'
                    : (isUtil ? deltas.netUtilizationChangePoints : deltas.netBalanceChange) < 0
                      ? 'text-action'
                      : (isUtil ? deltas.netUtilizationChangePoints : deltas.netBalanceChange) > 0
                        ? 'text-status-errorText'
                        : 'text-ink'
                )}
              >
                {!hasChange
                  ? '1 snapshot so far'
                  : isUtil
                    ? `${deltas.netUtilizationChangePoints > 0 ? '+' : ''}${deltas.netUtilizationChangePoints} pp`
                    : `${deltas.netBalanceChange > 0 ? '+' : ''}${formatPaiseToINR(deltas.netBalanceChange)}`}
              </p>
              {hasChange && (
                <p className="text-[11px] text-ink-muted">
                  Includes card edits and recorded repayments
                </p>
              )}
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
              role="img"
              aria-label={`Sequential ${isUtil ? 'overall utilization percentage' : 'total outstanding balance'} chart showing ${ordered.length} recorded snapshot${ordered.length === 1 ? '' : 's'}. Latest value is ${isUtil ? formatUtilization(latest.overallUtilization, { maxDecimals: 2 }) : formatPaiseToINR(latest.totalOutstanding)}.`}
              className="w-full min-w-[320px] max-w-full"
            >
              {/* Grid lines and Y ticks */}
              {tickValues.map((tick) => {
                const y = getY(tick);
                return (
                  <g key={tick}>
                    <line
                      x1={PAD.left}
                      y1={y}
                      x2={SVG_WIDTH - PAD.right}
                      y2={y}
                      stroke="#E3E9E4"
                      strokeDasharray={tick === 0 ? undefined : '4 4'}
                    />
                    <text
                      x={PAD.left - 8}
                      y={y + 4}
                      textAnchor="end"
                      fontSize="11"
                      fill="#6E7F78"
                      className="cp-tabular"
                    >
                      {isUtil ? `${Math.round(tick)}%` : formatCompactINR(Math.round(tick))}
                    </text>
                  </g>
                );
              })}

              {/* Reference line for target utilization */}
              {targetY !== null && (
                <g>
                  <line
                    x1={PAD.left}
                    y1={targetY}
                    x2={SVG_WIDTH - PAD.right}
                    y2={targetY}
                    stroke="#167D5A"
                    strokeWidth="1.5"
                    strokeDasharray="6 4"
                  />
                  <text
                    x={SVG_WIDTH - PAD.right}
                    y={targetY - 5}
                    textAnchor="end"
                    fontSize="10"
                    fill="#145E41"
                    fontWeight="600"
                  >
                    {formatUtilization(targetUtilization)} target
                  </text>
                </g>
              )}

              {/* Area and line */}
              {areaPath && (
                <path d={areaPath} fill="#123C32" fillOpacity="0.08" />
              )}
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

              {/* Data points & sequential x-labels */}
              {points.map((pt, idx) => {
                const showLabel =
                  points.length <= 6 || idx === 0 || idx === points.length - 1 || idx % 2 === 0;
                return (
                  <g key={pt.snap.id ?? idx}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={idx === points.length - 1 ? 5.5 : 4}
                      fill={idx === points.length - 1 ? '#167D5A' : '#FFFFFF'}
                      stroke="#123C32"
                      strokeWidth="2"
                    >
                      <title>
                        {pt.dateLabel}:{' '}
                        {isUtil
                          ? formatUtilization(pt.value, { maxDecimals: 2 })
                          : formatPaiseToINR(pt.value)}
                      </title>
                    </circle>
                    {(points.length <= 4 || idx === 0 || idx === points.length - 1) && (
                      <text
                        x={pt.x}
                        y={pt.y - 11}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="600"
                        fill="#172B25"
                        className="cp-tabular"
                      >
                        {isUtil
                          ? formatUtilization(pt.value, { maxDecimals: 1 })
                          : formatCompactINR(pt.value)}
                      </text>
                    )}
                    {showLabel && (
                      <text
                        x={pt.x}
                        y={SVG_HEIGHT - 12}
                        textAnchor="middle"
                        fontSize="10"
                        fill="#6E7F78"
                      >
                        #{idx + 1} · {pt.dateLabel.replace(/ \d{4}$/, '')}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          {ordered.length === 1 && (
            <p className="rounded-control border border-status-infoBorder bg-status-infoBg px-3.5 py-2.5 text-xs text-status-infoText">
              Only one snapshot is recorded so far. Confirm repayments or update card balances to build your historical trend — CreditPath never invents past data points.
            </p>
          )}
        </>
      )}
    </Card>
  );
}
