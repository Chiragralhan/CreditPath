import { parseRupeesToPaise } from './formatters.js';

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoCalendarDate(value) {
  if (typeof value !== 'string' || !ISO_DATE_PATTERN.test(value)) {
    return false;
  }
  const [y, m, d] = value.split('-').map((part) => Number.parseInt(part, 10));
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const parsed = new Date(Date.UTC(y, m - 1, d));
  return (
    parsed.getUTCFullYear() === y &&
    parsed.getUTCMonth() === m - 1 &&
    parsed.getUTCDate() === d
  );
}

/**
 * Validates the Add/Edit credit card form and produces exact integer-paise payload.
 * Returns { valid: true, payload, fieldErrors: {} } or { valid: false, payload: null, fieldErrors }.
 */
export function validateCardForm(values) {
  const fieldErrors = {};

  const cardName = String(values.cardName ?? '').trim();
  if (!cardName) {
    fieldErrors.cardName = 'Enter a card name (e.g., HDFC, ICICI, Axis).';
  }

  const limitResult = parseRupeesToPaise(values.creditLimit);
  if (!limitResult.ok) {
    fieldErrors.creditLimit = limitResult.error;
  } else if (limitResult.paise <= 0) {
    fieldErrors.creditLimit = 'Credit limit must be greater than ₹0.';
  }

  const balanceResult = parseRupeesToPaise(values.outstandingBalance);
  if (!balanceResult.ok) {
    fieldErrors.outstandingBalance = balanceResult.error;
  }

  const minDueRaw =
    String(values.minimumDue ?? '').trim() === '' ? '0' : values.minimumDue;
  const minDueResult = parseRupeesToPaise(minDueRaw);
  if (!minDueResult.ok) {
    fieldErrors.minimumDue = minDueResult.error;
  } else if (balanceResult.ok && minDueResult.paise > balanceResult.paise) {
    fieldErrors.minimumDue = 'Minimum due cannot exceed the outstanding balance.';
  }

  const overdueRaw =
    String(values.overdueAmount ?? '').trim() === '' ? '0' : values.overdueAmount;
  const overdueResult = parseRupeesToPaise(overdueRaw);
  if (!overdueResult.ok) {
    fieldErrors.overdueAmount = overdueResult.error;
  } else if (minDueResult.ok && overdueResult.paise > minDueResult.paise) {
    fieldErrors.overdueAmount = 'Overdue amount cannot exceed minimum due (overdue is included in minimum due).';
  }

  const aprRaw = String(values.annualInterestRate ?? '').trim();
  const apr = aprRaw === '' ? Number.NaN : Number(aprRaw);
  if (!aprRaw || !Number.isFinite(apr) || apr < 0 || apr > 100) {
    fieldErrors.annualInterestRate = 'Enter an annual interest rate between 0 and 100.';
  }

  const dueDate = String(values.dueDate ?? '').trim();
  if (!isValidIsoCalendarDate(dueDate)) {
    fieldErrors.dueDate = 'Choose a valid due date.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { valid: false, payload: null, fieldErrors };
  }

  return {
    valid: true,
    fieldErrors: {},
    payload: {
      cardName,
      creditLimit: limitResult.paise,
      outstandingBalance: balanceResult.paise,
      minimumDue: minDueResult.paise,
      overdueAmount: overdueResult.paise,
      annualInterestRate: apr,
      dueDate,
    },
  };
}
