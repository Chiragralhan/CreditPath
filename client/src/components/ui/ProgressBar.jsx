import { cn } from '../../utils/cn.js';

export function getUtilizationTone(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'neutral';
  if (value <= 30) return 'success';
  if (value <= 65) return 'warning';
  return 'error';
}

const FILL_CLASSES = {
  success: 'bg-action',
  warning: 'bg-[#C4821B]',
  error: 'bg-[#B54747]',
  forest: 'bg-forest',
  neutral: 'bg-line-strong',
};

export function ProgressBar({
  value = 0,
  max = 100,
  tone,
  targetMarker = null,
  height = 'sm',
  label,
  className,
}) {
  const numericValue = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  const clampedPercent = Math.max(0, Math.min(100, (numericValue / max) * 100));
  const resolvedTone = tone ?? getUtilizationTone(numericValue);
  const heightClass = height === 'lg' ? 'h-3' : height === 'md' ? 'h-2.5' : 'h-2';

  return (
    <div className={cn('relative w-full', className)}>
      <div
        role="progressbar"
        aria-label={label ?? 'Progress indicator'}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={Math.round(numericValue * 10) / 10}
        className={cn('w-full overflow-hidden rounded-full bg-surface-subtle', heightClass)}
      >
        <div
          className={cn(
            'h-full rounded-full transition-[width] duration-300 ease-out',
            FILL_CLASSES[resolvedTone] ?? FILL_CLASSES.forest
          )}
          style={{ width: `${clampedPercent}%` }}
        />
      </div>
      {typeof targetMarker === 'number' && targetMarker > 0 && targetMarker < max && (
        <div
          aria-hidden="true"
          className="absolute -top-1 bottom-0 w-0.5 rounded-full bg-forest/70"
          style={{
            left: `${(targetMarker / max) * 100}%`,
            height: height === 'lg' ? '1.25rem' : height === 'md' ? '1.125rem' : '1rem',
          }}
          title={`${targetMarker}% reference marker`}
        />
      )}
    </div>
  );
}
