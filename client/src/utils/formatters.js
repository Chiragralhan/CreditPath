const integerInrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

const decimalInrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const decimalInputFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 2,
  useGrouping: false,
});

/**
 * Converts integer paise to a formatted Indian rupee string.
 * Shows decimals only when paise are non-zero (unless forceDecimals is true).
 */
export function formatPaiseToINR(paise, { forceDecimals = false } = {}) {
  if (typeof paise !== 'number' || !Number.isFinite(paise)) {
    return '—';
  }

  const rupees = paise / 100;
  const hasPaise = Math.abs(Math.round(paise) % 100) !== 0;
  return hasPaise || forceDecimals
    ? decimalInrFormatter.format(rupees)
    : integerInrFormatter.format(rupees);
}

/**
 * Formats large Indian rupee amounts compactly (e.g., ₹10 lakh, ₹1.25 Cr) for goal previews.
 */
export function formatCompactINR(paise) {
  if (typeof paise !== 'number' || !Number.isFinite(paise)) {
    return '—';
  }

  const rupees = paise / 100;
  const absRupees = Math.abs(rupees);
  const sign = rupees < 0 ? '-' : '';

  if (absRupees >= 10000000) {
    const crores = absRupees / 10000000;
    const formatted = Number.isInteger(crores) ? crores.toString() : crores.toFixed(2).replace(/\.?0+$/, '');
    return `${sign}₹${formatted} crore`;
  }
  if (absRupees >= 100000) {
    const lakhs = absRupees / 100000;
    const formatted = Number.isInteger(lakhs) ? lakhs.toString() : lakhs.toFixed(2).replace(/\.?0+$/, '');
    return `${sign}₹${formatted} lakh`;
  }
  return formatPaiseToINR(paise);
}

/**
 * Formats integer paise for editable numeric input fields without grouping commas.
 */
export function paiseToRupeeInput(paise) {
  if (typeof paise !== 'number' || !Number.isFinite(paise)) {
    return '';
  }
  return decimalInputFormatter.format(paise / 100);
}

/**
 * Strictly parses a rupee string (e.g., "1,00,000", "4250.5", "19.99") into exact integer paise
 * using string arithmetic to avoid IEEE-754 floating-point errors.
 *
 * Returns { ok: true, paise } or { ok: false, error }.
 */
export function parseRupeesToPaise(rawInput) {
  if (rawInput === null || rawInput === undefined) {
    return { ok: false, error: 'Enter an amount in rupees.' };
  }

  const cleaned = String(rawInput).trim().replace(/,/g, '');
  if (cleaned.length === 0) {
    return { ok: false, error: 'Enter an amount in rupees.' };
  }

  if (cleaned.startsWith('-')) {
    return { ok: false, error: 'Amount cannot be negative.' };
  }

  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) {
    return { ok: false, error: 'Enter a valid numeric amount (no currency symbols or text).' };
  }

  const [wholePart, fractionPart = ''] = cleaned.split('.');
  if (fractionPart.length > 2) {
    return { ok: false, error: 'Use at most two decimal places.' };
  }

  const normalizedFraction = fractionPart.padEnd(2, '0');
  const paiseStr = `${wholePart}${normalizedFraction}`;
  const paiseBig = BigInt(paiseStr);

  if (paiseBig > BigInt(Number.MAX_SAFE_INTEGER)) {
    return { ok: false, error: 'Amount is too large to process safely.' };
  }

  return { ok: true, paise: Number(paiseBig) };
}

export function formatUtilization(value, { maxDecimals = 1 } = {}) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return '—';
  }

  if (Number.isInteger(value)) {
    return `${value}%`;
  }

  const rounded = value.toFixed(maxDecimals).replace(/\.?0+$/, '');
  return `${rounded}%`;
}

export function formatApr(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return '—';
  }
  const formatted = Number.isInteger(value) ? value.toString() : value.toFixed(2).replace(/\.?0+$/, '');
  return `${formatted}% p.a.`;
}

export function formatIsoDate(isoDate) {
  if (!isoDate) {
    return '—';
  }

  const date = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    return isoDate;
  }

  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

export function formatDueCountdown(daysUntilDue) {
  if (typeof daysUntilDue !== 'number' || !Number.isFinite(daysUntilDue)) {
    return '—';
  }
  if (daysUntilDue < 0) {
    const abs = Math.abs(daysUntilDue);
    return `${abs} day${abs === 1 ? '' : 's'} past due`;
  }
  if (daysUntilDue === 0) {
    return 'Due today';
  }
  if (daysUntilDue === 1) {
    return 'Due tomorrow';
  }
  return `Due in ${daysUntilDue} days`;
}

export function formatGoalTypeLabel(goalType) {
  const labels = {
    car_loan: 'Car loan',
    home_loan: 'Home loan',
    personal_loan: 'Personal loan',
    education_loan: 'Education loan',
    business_loan: 'Business loan',
    other: 'Borrowing goal',
  };
  return labels[goalType] ?? 'Borrowing goal';
}

export function getGreetingByHour(date = new Date()) {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}
