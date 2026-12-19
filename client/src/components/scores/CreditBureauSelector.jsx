import { cn } from '../../utils/cn.js';

export function CreditBureauSelector({
  bureaus = [],
  bureauSummaries = {},
  selectedBureau,
  onSelectBureau,
}) {
  return (
    <div
      role="tablist"
      aria-label="Credit bureau selector"
      className="flex flex-wrap gap-2"
    >
      {bureaus.map((bureau) => {
        const isSelected = bureau === selectedBureau;
        const count = bureauSummaries[bureau]?.history?.length ?? 0;

        return (
          <button
            key={bureau}
            type="button"
            role="tab"
            aria-selected={isSelected}
            onClick={() => onSelectBureau(bureau)}
            className={cn(
              'inline-flex items-center gap-2 rounded-control border px-3.5 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-1',
              isSelected
                ? 'border-forest bg-forest text-white shadow-sm'
                : 'border-line bg-surface text-ink-secondary hover:border-line-strong hover:text-ink'
            )}
          >
            <span>{bureau}</span>
            <span
              className={cn(
                'cp-tabular rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none',
                isSelected ? 'bg-white/20 text-white' : 'bg-surface-subtle text-ink-muted'
              )}
            >
              {count}
            </span>
          </button>
        );
      })}
    </div>
  );
}
