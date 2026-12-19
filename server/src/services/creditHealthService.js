import {
  calculateOverallUtilization,
  calculateTotalCreditLimit,
  calculateTotalOutstanding,
} from '../utils/financialCalculations.js';

/**
 * Records a point-in-time credit health snapshot for the user based on active cards.
 * Skips insertion if there are no active cards because the schema enforces
 * total_credit_limit > 0.
 */
export function recordCreditHealthSnapshot(db, userId, recordedAt = new Date().toISOString()) {
  const rows = db
    .prepare(
      `SELECT credit_limit, outstanding_balance, overdue_amount
       FROM credit_cards
       WHERE user_id = ? AND is_archived = 0`
    )
    .all(userId);

  if (rows.length === 0) {
    return null;
  }

  const normalized = rows.map((row) => ({
    creditLimit: Number(row.credit_limit),
    outstandingBalance: Number(row.outstanding_balance),
    overdueAmount: Number(row.overdue_amount),
  }));

  const totalCreditLimit = calculateTotalCreditLimit(normalized);
  const totalOutstanding = calculateTotalOutstanding(normalized);
  const totalOverdue = normalized.reduce((sum, row) => sum + row.overdueAmount, 0);
  const overallUtilization = calculateOverallUtilization(totalOutstanding, totalCreditLimit) ?? 0;

  const info = db
    .prepare(
      `INSERT INTO credit_health_history (
         user_id, total_outstanding, total_credit_limit,
         overall_utilization, total_overdue, recorded_at
       ) VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(userId, totalOutstanding, totalCreditLimit, overallUtilization, totalOverdue, recordedAt);

  return {
    id: Number(info.lastInsertRowid),
    totalOutstanding,
    totalCreditLimit,
    overallUtilization,
    totalOverdue,
    recordedAt,
  };
}

export function getCreditHealthHistory(db, userId) {
  const rows = db
    .prepare(
      `SELECT id, total_outstanding, total_credit_limit, overall_utilization, total_overdue, recorded_at
       FROM credit_health_history
       WHERE user_id = ?
       ORDER BY recorded_at ASC, id ASC`
    )
    .all(userId);

  return rows.map((row) => ({
    id: Number(row.id),
    totalOutstanding: Number(row.total_outstanding),
    totalCreditLimit: Number(row.total_credit_limit),
    overallUtilization: Number(row.overall_utilization),
    totalOverdue: Number(row.total_overdue),
    recordedAt: row.recorded_at,
  }));
}
