export const DEMO_USER_ID = 1;

function formatIsoDate(date) {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addDays(baseDate, days) {
  const next = new Date(baseDate.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function addMonths(baseDate, months) {
  const next = new Date(baseDate.getTime());
  const originalDay = next.getUTCDate();
  next.setUTCDate(1);
  next.setUTCMonth(next.getUTCMonth() + months);
  const lastDayOfTargetMonth = new Date(
    Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)
  ).getUTCDate();
  next.setUTCDate(Math.min(originalDay, lastDayOfTargetMonth));
  return next;
}

export function buildDemoSeedData(referenceDate = new Date()) {
  const nowIso = referenceDate.toISOString();

  // Configurable demonstration assumptions for Rahul (synthetic profile).
  // Contextual profile details not stored in DB: age 27, monthly income ₹60,000.
  const user = {
    id: DEMO_USER_ID,
    name: 'Rahul',
    monthly_repayment_budget: 2500000, // ₹25,000.00 in paise
    created_at: nowIso,
  };

  // Synthetic demonstration profile configured so all three strategies
  // produce meaningfully distinct allocations while preserving identical baseline totals:
  // Limit ₹2,00,000 | Outstanding ₹1,30,000 | Utilization 65% | Min Due ₹6,500.
  const cards = [
    {
      card_name: 'HDFC',
      credit_limit: 5000000, // ₹50,000
      outstanding_balance: 4500000, // ₹45,000 (90% utilization)
      minimum_due: 225000, // ₹2,250
      overdue_amount: 0,
      annual_interest_rate: 30.0,
      due_date: formatIsoDate(addDays(referenceDate, 9)),
      is_archived: 0,
      archived_at: null,
      updated_at: nowIso,
    },
    {
      card_name: 'ICICI',
      credit_limit: 10000000, // ₹1,00,000
      outstanding_balance: 7500000, // ₹75,000 (75% utilization)
      minimum_due: 375000, // ₹3,750
      overdue_amount: 0,
      annual_interest_rate: 45.0,
      due_date: formatIsoDate(addDays(referenceDate, 14)),
      is_archived: 0,
      archived_at: null,
      updated_at: nowIso,
    },
    {
      card_name: 'SBI',
      credit_limit: 5000000, // ₹50,000
      outstanding_balance: 1000000, // ₹10,000 (20% utilization)
      minimum_due: 50000, // ₹500
      overdue_amount: 0,
      annual_interest_rate: 36.0,
      due_date: formatIsoDate(addDays(referenceDate, 20)),
      is_archived: 0,
      archived_at: null,
      updated_at: nowIso,
    },
  ];

  // End synthetic CIBIL history 14 days before referenceDate so live demos can
  // immediately record a new same-bureau score observation for today without
  // triggering duplicate (bureau, recorded_date) rejection.
  const scoreEndDate = addDays(referenceDate, -14);
  const scoreHistory = [
    { score: 662, bureau: 'CIBIL', recorded_date: formatIsoDate(addMonths(scoreEndDate, -5)), is_demo_data: 1 },
    { score: 668, bureau: 'CIBIL', recorded_date: formatIsoDate(addMonths(scoreEndDate, -4)), is_demo_data: 1 },
    { score: 665, bureau: 'CIBIL', recorded_date: formatIsoDate(addMonths(scoreEndDate, -3)), is_demo_data: 1 },
    { score: 672, bureau: 'CIBIL', recorded_date: formatIsoDate(addMonths(scoreEndDate, -2)), is_demo_data: 1 },
    { score: 676, bureau: 'CIBIL', recorded_date: formatIsoDate(addMonths(scoreEndDate, -1)), is_demo_data: 1 },
    { score: 680, bureau: 'CIBIL', recorded_date: formatIsoDate(scoreEndDate), is_demo_data: 1 },
  ];

  const goal = {
    goal_type: 'car_loan',
    target_loan_amount: 100000000, // ₹10,00,000 in paise
    target_date: formatIsoDate(addMonths(referenceDate, 6)),
    target_utilization: 30.0,
    loan_tenure_months: 60,
  };

  const totalOutstanding = cards.reduce((sum, card) => sum + card.outstanding_balance, 0);
  const totalCreditLimit = cards.reduce((sum, card) => sum + card.credit_limit, 0);
  const totalOverdue = cards.reduce((sum, card) => sum + card.overdue_amount, 0);
  const overallUtilization = Number(((totalOutstanding / totalCreditLimit) * 100).toFixed(2));

  const healthSnapshot = {
    total_outstanding: totalOutstanding,
    total_credit_limit: totalCreditLimit,
    overall_utilization: overallUtilization,
    total_overdue: totalOverdue,
    recorded_at: nowIso,
  };

  return { user, cards, scoreHistory, goal, healthSnapshot };
}

function insertDemoDataset(db, referenceDate = new Date()) {
  const { user, cards, scoreHistory, goal, healthSnapshot } = buildDemoSeedData(referenceDate);

  db.prepare(
    `INSERT INTO users (id, name, monthly_repayment_budget, created_at)
     VALUES (?, ?, ?, ?)`
  ).run(user.id, user.name, user.monthly_repayment_budget, user.created_at);

  const insertCard = db.prepare(
    `INSERT INTO credit_cards (
       user_id, card_name, credit_limit, outstanding_balance,
       minimum_due, overdue_amount, annual_interest_rate, due_date,
       is_archived, archived_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const card of cards) {
    insertCard.run(
      user.id,
      card.card_name,
      card.credit_limit,
      card.outstanding_balance,
      card.minimum_due,
      card.overdue_amount,
      card.annual_interest_rate,
      card.due_date,
      card.is_archived,
      card.archived_at,
      card.updated_at
    );
  }

  const insertScore = db.prepare(
    `INSERT INTO credit_score_history (user_id, score, bureau, recorded_date, is_demo_data)
     VALUES (?, ?, ?, ?, ?)`
  );

  for (const entry of scoreHistory) {
    insertScore.run(user.id, entry.score, entry.bureau, entry.recorded_date, entry.is_demo_data);
  }

  db.prepare(
    `INSERT INTO financial_goals (
       user_id, goal_type, target_loan_amount, target_date,
       target_utilization, loan_tenure_months
     ) VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    user.id,
    goal.goal_type,
    goal.target_loan_amount,
    goal.target_date,
    goal.target_utilization,
    goal.loan_tenure_months
  );

  db.prepare(
    `INSERT INTO credit_health_history (
       user_id, total_outstanding, total_credit_limit,
       overall_utilization, total_overdue, recorded_at
     ) VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    user.id,
    healthSnapshot.total_outstanding,
    healthSnapshot.total_credit_limit,
    healthSnapshot.overall_utilization,
    healthSnapshot.total_overdue,
    healthSnapshot.recorded_at
  );

  return {
    userId: user.id,
    cardCount: cards.length,
    scoreCount: scoreHistory.length,
    goalCount: 1,
    healthSnapshotCount: 1,
  };
}

/**
 * Idempotently seeds Rahul's synthetic demo profile if user ID 1 does not already exist.
 * Never overwrites existing user changes across restarts.
 */
export function seedDemoData(db, referenceDate = new Date()) {
  const transaction = db.transaction(() => {
    const existing = db.prepare('SELECT id FROM users WHERE id = ?').get(DEMO_USER_ID);
    if (existing) {
      return { seeded: false, reason: 'demo_profile_exists', userId: existing.id };
    }

    const summary = insertDemoDataset(db, referenceDate);
    return { seeded: true, ...summary };
  });

  return transaction();
}

/**
 * Safely clears all domain tables and restores Rahul's exact synthetic demo baseline.
 */
export function resetDemoData(db, referenceDate = new Date()) {
  const transaction = db.transaction(() => {
    db.prepare('DELETE FROM repayment_actions').run();
    db.prepare('DELETE FROM repayment_plans').run();
    db.prepare('DELETE FROM credit_score_history').run();
    db.prepare('DELETE FROM financial_goals').run();
    db.prepare('DELETE FROM credit_health_history').run();
    db.prepare('DELETE FROM credit_cards').run();
    db.prepare('DELETE FROM users').run();

    const seqTableExists = db
      .prepare(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'sqlite_sequence'`)
      .get();
    if (seqTableExists) {
      db.prepare('DELETE FROM sqlite_sequence').run();
    }

    const summary = insertDemoDataset(db, referenceDate);
    return { reset: true, ...summary };
  });

  return transaction();
}
