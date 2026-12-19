const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function getTodayIsoDate(referenceDate = new Date()) {
  const year = referenceDate.getUTCFullYear();
  const month = String(referenceDate.getUTCMonth() + 1).padStart(2, '0');
  const day = String(referenceDate.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isoDateToUtcMs(isoDate) {
  const [year, month, day] = isoDate.split('-').map((part) => Number.parseInt(part, 10));
  return Date.UTC(year, month - 1, day);
}

/**
 * Signed integer day difference: toIso - fromIso.
 * Negative means toIso is in the past relative to fromIso.
 */
export function daysBetweenIsoDates(fromIso, toIso) {
  return Math.round((isoDateToUtcMs(toIso) - isoDateToUtcMs(fromIso)) / MS_PER_DAY);
}
