-- CreditPath SQLite schema
-- Monetary convention: all monetary values are stored as integer paise (1 INR = 100 paise).
-- Obligation convention: overdue_amount is a subset of minimum_due (never double-counted).
-- Date convention: calendar dates use ISO YYYY-MM-DD; timestamps use ISO-8601 UTC strings.

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  monthly_repayment_budget INTEGER NOT NULL DEFAULT 0 CHECK (monthly_repayment_budget >= 0),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS credit_cards (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  card_name TEXT NOT NULL CHECK (length(trim(card_name)) > 0),
  credit_limit INTEGER NOT NULL CHECK (credit_limit > 0),
  outstanding_balance INTEGER NOT NULL CHECK (outstanding_balance >= 0),
  minimum_due INTEGER NOT NULL DEFAULT 0 CHECK (minimum_due >= 0 AND minimum_due <= outstanding_balance),
  overdue_amount INTEGER NOT NULL DEFAULT 0 CHECK (overdue_amount >= 0 AND overdue_amount <= minimum_due),
  annual_interest_rate REAL NOT NULL CHECK (annual_interest_rate >= 0 AND annual_interest_rate <= 100),
  due_date TEXT NOT NULL CHECK (due_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  is_archived INTEGER NOT NULL DEFAULT 0 CHECK (is_archived IN (0, 1)),
  archived_at TEXT,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS repayment_plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  budget INTEGER NOT NULL CHECK (budget >= 0),
  strategy TEXT NOT NULL CHECK (strategy IN ('credit_health_first', 'interest_savings_first', 'balanced')),
  total_allocated INTEGER NOT NULL CHECK (total_allocated >= 0 AND total_allocated <= budget),
  initial_utilization REAL NOT NULL CHECK (initial_utilization >= 0),
  projected_utilization REAL NOT NULL CHECK (projected_utilization >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'cancelled', 'superseded')),
  portfolio_version TEXT,
  evaluation_date TEXT,
  required_obligations_covered INTEGER NOT NULL DEFAULT 0 CHECK (required_obligations_covered >= 0),
  required_payment_shortfall INTEGER NOT NULL DEFAULT 0 CHECK (required_payment_shortfall >= 0),
  discretionary_budget INTEGER NOT NULL DEFAULT 0 CHECK (discretionary_budget >= 0),
  estimated_monthly_interest_savings INTEGER NOT NULL DEFAULT 0 CHECK (estimated_monthly_interest_savings >= 0),
  warnings_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS repayment_actions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  plan_id INTEGER NOT NULL,
  card_id INTEGER NOT NULL,
  recommended_amount INTEGER NOT NULL CHECK (recommended_amount >= 0),
  completed_amount INTEGER NOT NULL DEFAULT 0 CHECK (completed_amount >= 0 AND completed_amount <= recommended_amount),
  reason TEXT NOT NULL CHECK (length(trim(reason)) > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'skipped', 'stale')),
  overdue_allocated INTEGER NOT NULL DEFAULT 0 CHECK (overdue_allocated >= 0),
  remaining_minimum_allocated INTEGER NOT NULL DEFAULT 0 CHECK (remaining_minimum_allocated >= 0),
  credit_health_discretionary INTEGER NOT NULL DEFAULT 0 CHECK (credit_health_discretionary >= 0),
  interest_savings_discretionary INTEGER NOT NULL DEFAULT 0 CHECK (interest_savings_discretionary >= 0),
  reason_codes_json TEXT NOT NULL DEFAULT '[]',
  expected_card_version TEXT,
  completed_at TEXT,
  CHECK (status != 'completed' OR completed_at IS NOT NULL),
  FOREIGN KEY (plan_id) REFERENCES repayment_plans (id) ON DELETE CASCADE,
  FOREIGN KEY (card_id) REFERENCES credit_cards (id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS credit_score_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  score INTEGER NOT NULL CHECK (score >= 300 AND score <= 900),
  bureau TEXT NOT NULL CHECK (bureau IN ('CIBIL', 'Experian', 'Equifax', 'CRIF High Mark')),
  recorded_date TEXT NOT NULL CHECK (recorded_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  is_demo_data INTEGER NOT NULL DEFAULT 0 CHECK (is_demo_data IN (0, 1)),
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS financial_goals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  goal_type TEXT NOT NULL CHECK (goal_type IN ('car_loan', 'home_loan', 'personal_loan', 'education_loan', 'business_loan', 'other')),
  target_loan_amount INTEGER NOT NULL CHECK (target_loan_amount > 0),
  target_date TEXT NOT NULL CHECK (target_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  target_utilization REAL NOT NULL CHECK (target_utilization > 0 AND target_utilization <= 100),
  loan_tenure_months INTEGER NOT NULL CHECK (loan_tenure_months > 0 AND loan_tenure_months <= 480),
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS credit_health_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  total_outstanding INTEGER NOT NULL CHECK (total_outstanding >= 0),
  total_credit_limit INTEGER NOT NULL CHECK (total_credit_limit > 0),
  overall_utilization REAL NOT NULL CHECK (overall_utilization >= 0),
  total_overdue INTEGER NOT NULL DEFAULT 0 CHECK (total_overdue >= 0 AND total_overdue <= total_outstanding),
  recorded_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

-- Indexes for common access patterns
CREATE INDEX IF NOT EXISTS idx_credit_cards_user_archived
  ON credit_cards (user_id, is_archived);

CREATE INDEX IF NOT EXISTS idx_repayment_plans_user_created
  ON repayment_plans (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_repayment_plans_user_status
  ON repayment_plans (user_id, status);

CREATE INDEX IF NOT EXISTS idx_repayment_actions_plan
  ON repayment_actions (plan_id);

CREATE INDEX IF NOT EXISTS idx_repayment_actions_card
  ON repayment_actions (card_id);

CREATE INDEX IF NOT EXISTS idx_repayment_actions_plan_status
  ON repayment_actions (plan_id, status);

CREATE INDEX IF NOT EXISTS idx_credit_score_history_user_bureau_date
  ON credit_score_history (user_id, bureau, recorded_date DESC, id DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_credit_score_unique_observation
  ON credit_score_history (user_id, bureau, recorded_date);

CREATE INDEX IF NOT EXISTS idx_financial_goals_user
  ON financial_goals (user_id);

CREATE INDEX IF NOT EXISTS idx_credit_health_history_user_recorded
  ON credit_health_history (user_id, recorded_at DESC, id DESC);
