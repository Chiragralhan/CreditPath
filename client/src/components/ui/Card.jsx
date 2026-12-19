import { cn } from '../../utils/cn.js';

export function Card({ children, className, padding = 'md', ...props }) {
  const paddingClass =
    padding === 'none' ? 'p-0' : padding === 'sm' ? 'p-4' : padding === 'lg' ? 'p-6' : 'p-5';

  return (
    <div
      className={cn(
        'rounded-card border border-line bg-surface shadow-card',
        paddingClass,
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}
