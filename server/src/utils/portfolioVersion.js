import crypto from 'node:crypto';
import { compareCardIds } from './financialCalculations.js';

function canonicalCardPayload(card) {
  return {
    id: card.id,
    creditLimit: card.creditLimit ?? card.credit_limit,
    outstandingBalance: card.outstandingBalance ?? card.outstanding_balance,
    minimumDue: card.minimumDue ?? card.minimum_due,
    overdueAmount: card.overdueAmount ?? card.overdue_amount,
    annualInterestRate: card.annualInterestRate ?? card.annual_interest_rate,
    dueDate: card.dueDate ?? card.due_date,
    isArchived: Boolean(card.isArchived ?? card.is_archived ?? false),
  };
}

/**
 * Computes a deterministic SHA-256 fingerprint for a single credit card's
 * financially relevant state.
 */
export function computeCardVersion(card) {
  const payload = JSON.stringify(canonicalCardPayload(card));
  return crypto.createHash('sha256').update(payload).digest('hex');
}

/**
 * Computes a deterministic SHA-256 fingerprint for the entire active portfolio.
 * Ordering is stabilized by card ID so SQL row order never changes the version.
 */
export function computePortfolioVersion(cards) {
  const canonicalList = cards
    .map(canonicalCardPayload)
    .sort((a, b) => compareCardIds(a.id, b.id));

  const payload = JSON.stringify(canonicalList);
  return crypto.createHash('sha256').update(payload).digest('hex');
}
