import { cn } from '../../utils/cn.js';

/**
 * Original geometric CreditPath emblem representing steady directional progress.
 */
export function BrandMark({ className = 'h-8 w-8' }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('shrink-0', className)}
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="9" fill="#123C32" />
      <path
        d="M8.5 22.5H13.5C15.1569 22.5 16.5 21.1569 16.5 19.5V16C16.5 14.3431 17.8431 13 19.5 13H22.5"
        stroke="#CFE8DA"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M19.5 9.5L23.5 13L19.5 16.5"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="8.5" cy="22.5" r="2.2" fill="#5FC499" />
    </svg>
  );
}
