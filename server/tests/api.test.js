import Database from 'better-sqlite3';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createDatabase, initializeSchema } from '../src/database/db.js';
import { DEMO_USER_ID, seedDemoData } from '../src/database/seed.js';
import { calculateLoanScenario } from '../src/services/loanCalculator.js';
import { completeRepaymentAction } from '../src/services/planService.js';

function setupTestServer() {
  const db = createDatabase(':memory:');
  seedDemoData(db, new Date('2026-12-19T10:00:00.000Z'));
  const app = createApp({ db, clientDistDir: null });
  return { db, app };
}

describe('Credit Cards & Migration APIs', () => {
  it('migrates a legacy schema cleanly without dropping existing data', () => {
    const db = new Database(':memory:');
    db.pragma('foreign_keys = ON');
    db.exec(`
      CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, monthly_repayment_budget INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
      CREATE TABLE credit_cards (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, card_name TEXT NOT NULL, credit_limit INTEGER NOT NULL, outstanding_balance INTEGER NOT NULL, minimum_due INTEGER NOT NULL DEFAULT 0, overdue_amount INTEGER NOT NULL DEFAULT 0, annual_interest_rate REAL NOT NULL, due_date TEXT NOT NULL, is_archived INTEGER NOT NULL DEFAULT 0, archived_at TEXT, updated_at TEXT NOT NULL);
      CREATE TABLE repayment_plans (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, budget INTEGER NOT NULL, strategy TEXT NOT NULL, total_allocated INTEGER NOT NULL, initial_utilization REAL NOT NULL, projected_utilization REAL NOT NULL, status TEXT NOT NULL DEFAULT 'active', created_at TEXT NOT NULL);
      CREATE TABLE repayment_actions (id INTEGER PRIMARY KEY AUTOINCREMENT, plan_id INTEGER NOT NULL, card_id INTEGER NOT NULL, recommended_amount INTEGER NOT NULL, completed_amount INTEGER NOT NULL DEFAULT 0, reason TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', completed_at TEXT);
      CREATE TABLE credit_score_history (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, score INTEGER NOT NULL, bureau TEXT NOT NULL, recorded_date TEXT NOT NULL, is_demo_data INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE financial_goals (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, goal_type TEXT NOT NULL, target_loan_amount INTEGER NOT NULL, target_date TEXT NOT NULL, target_utilization REAL NOT NULL, loan_tenure_months INTEGER NOT NULL);
      CREATE TABLE credit_health_history (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, total_outstanding INTEGER NOT NULL, total_credit_limit INTEGER NOT NULL, overall_utilization REAL NOT NULL, total_overdue INTEGER NOT NULL DEFAULT 0, recorded_at TEXT NOT NULL);
      INSERT INTO users VALUES (1, 'LegacyUser', 1000000, '2026-01-01T00:00:00.000Z');
      INSERT INTO repayment_plans VALUES (1, 1, 1000000, 'balanced', 500000, 50, 40, 'active', '2026-01-02T00:00:00.000Z');
    `);

    try {
      // Idempotent repeatable migration
      initializeSchema(db);
      initializeSchema(db);

      const user = db.prepare('SELECT name FROM users WHERE id = 1').get();
      expect(user.name).toBe('LegacyUser');

      const plan = db.prepare('SELECT * FROM repayment_plans WHERE id = 1').get();
      expect(plan.portfolio_version).toBeNull();
      expect(plan.warnings_json).toBe('[]');
    } finally {
      db.close();
    }
  });

  it('lists, creates, validates, updates, and archives credit cards safely', async () => {
    const { db, app } = setupTestServer();
    try {
      const listRes = await request(app).get('/api/cards').expect(200);
      expect(listRes.body.cards).toHaveLength(3);
      expect(listRes.body.cards[0].cardName).toBe('HDFC');
      expect(listRes.body.cards[0].utilization).toBe(90);
      expect(listRes.body.portfolioVersion).toBeTruthy();

      // Reject sensitive fields
      const sensitiveRes = await request(app)
        .post('/api/cards')
        .send({
          cardName: 'Axis',
          creditLimit: 5000000,
          outstandingBalance: 0,
          annualInterestRate: 36,
          dueDate: '2027-01-20',
          cvv: '123',
        })
        .expect(400);
      expect(sensitiveRes.body.error.code).toBe('VALIDATION_ERROR');

      // Reject invalid calendar date & overdue > minimumDue
      await request(app)
        .post('/api/cards')
        .send({
          cardName: 'Axis',
          creditLimit: 5000000,
          outstandingBalance: 1000000,
          minimumDue: 100000,
          overdueAmount: 200000,
          annualInterestRate: 36,
          dueDate: '2026-02-30',
        })
        .expect(400);

      // Create valid paid-off card
      const createRes = await request(app)
        .post('/api/cards')
        .send({
          cardName: 'Axis Zero',
          creditLimit: 4000000,
          outstandingBalance: 0,
          minimumDue: 0,
          overdueAmount: 0,
          annualInterestRate: 38,
          dueDate: '2027-01-20',
        })
        .expect(201);
      const axisId = createRes.body.card.id;
      expect(createRes.body.card.paymentStatus).toBe('paid_off');

      // Over-limit balance allowed on update
      const updateRes = await request(app)
        .put(`/api/cards/${axisId}`)
        .send({ outstandingBalance: 4500000, minimumDue: 200000 })
        .expect(200);
      expect(updateRes.body.card.utilization).toBe(112.5);
      expect(updateRes.body.card.availableCredit).toBe(0);

      // Reject archival with nonzero debt
      const archiveDebtRes = await request(app).delete(`/api/cards/${axisId}`).expect(409);
      expect(archiveDebtRes.body.error.code).toBe('CARD_HAS_BALANCE');

      // Pay off via update, then archive successfully
      await request(app)
        .put(`/api/cards/${axisId}`)
        .send({ outstandingBalance: 0, minimumDue: 0, overdueAmount: 0 })
        .expect(200);

      await request(app).delete(`/api/cards/${axisId}`).expect(200);

      // Archived card excluded from active list and cannot be updated again
      const afterArchive = await request(app).get('/api/cards').expect(200);
      expect(afterArchive.body.cards).toHaveLength(3);
      await request(app).put(`/api/cards/${axisId}`).send({ cardName: 'Ghost' }).expect(404);
      await request(app).put('/api/cards/9999').send({ cardName: 'Missing' }).expect(404);
    } finally {
      db.close();
    }
  });
});

describe('Dashboard, Simulation & Synthetic Demo Profile', () => {
  it('returns distinct outcomes for all three strategies on revised Rahul baseline', async () => {
    const { db, app } = setupTestServer();
    try {
      const simRes = await request(app)
        .post('/api/plans/simulate')
        .send({ budget: 2500000, evaluationDate: '2026-12-19' })
        .expect(200);

      expect(simRes.body.mode).toBe('comparison');
      const chf = simRes.body.strategies.credit_health_first;
      const isf = simRes.body.strategies.interest_savings_first;
      const bal = simRes.body.strategies.balanced;

      // Common baseline
      for (const plan of [chf, isf, bal]) {
        expect(plan.currentTotalOutstanding).toBe(13000000);
        expect(plan.totalCreditLimit).toBe(20000000);
        expect(plan.currentOverallUtilization).toBe(65);
        expect(plan.projectedTotalOutstanding).toBe(10500000);
        expect(plan.projectedOverallUtilization).toBe(52.5);
        expect(plan.totalRequiredObligations).toBe(650000);
        expect(plan.discretionaryBudget).toBe(1850000);
      }

      const chfHdfc = chf.recommendations.find((r) => r.cardName === 'HDFC').totalRecommendedRepayment;
      const isfHdfc = isf.recommendations.find((r) => r.cardName === 'HDFC').totalRecommendedRepayment;
      const balHdfc = bal.recommendations.find((r) => r.cardName === 'HDFC').totalRecommendedRepayment;

      // All three strategies produce distinct HDFC allocations, highest utilizations, and interest savings!
      expect(new Set([chfHdfc, isfHdfc, balHdfc]).size).toBe(3);
      expect(chf.projectedHighestUtilization).toBeLessThan(bal.projectedHighestUtilization);
      expect(bal.projectedHighestUtilization).toBeLessThan(isf.projectedHighestUtilization);
      expect(isf.estimatedMonthlyInterestSavings).toBeGreaterThan(
        bal.estimatedMonthlyInterestSavings
      );
      expect(bal.estimatedMonthlyInterestSavings).toBeGreaterThan(
        chf.estimatedMonthlyInterestSavings
      );

      // Single-strategy mode & ignoring client-supplied fake cards/allocations
      const singleRes = await request(app)
        .post('/api/plans/simulate')
        .send({
          budget: 400000,
          strategy: 'balanced',
          cards: [{ id: 1, outstandingBalance: 1, creditLimit: 99999999 }],
          totalAllocatedRepayment: 1,
        })
        .expect(200);

      expect(singleRes.body.mode).toBe('single');
      expect(singleRes.body.plan.insufficientBudget).toBe(true);
      expect(singleRes.body.plan.requiredPaymentShortfall).toBe(250000);
      expect(singleRes.body.plan.currentTotalOutstanding).toBe(13000000);

      // Simulation leaves database completely untouched
      expect(db.prepare('SELECT COUNT(*) AS n FROM repayment_plans').get().n).toBe(0);
      expect(db.prepare('SELECT COUNT(*) AS n FROM repayment_actions').get().n).toBe(0);
      expect(db.prepare('SELECT COUNT(*) AS n FROM credit_health_history').get().n).toBe(1);
    } finally {
      db.close();
    }
  });

  it('handles empty card portfolios gracefully in dashboard and goals', async () => {
    const db = createDatabase(':memory:');
    db.prepare(
      `INSERT INTO users (id, name, monthly_repayment_budget, created_at) VALUES (?, 'EmptyUser', 0, '2026-12-19T00:00:00.000Z')`
    ).run(DEMO_USER_ID);
    const app = createApp({ db, clientDistDir: null });

    try {
      const dash = await request(app).get('/api/dashboard').expect(200);
      expect(dash.body.summary.activeCardCount).toBe(0);
      expect(dash.body.summary.overallUtilization).toBeNull();
      expect(dash.body.latestScore).toBeNull();
      expect(dash.body.insights[0].code).toBe('NO_ACTIVE_CARDS');
    } finally {
      db.close();
    }
  });
});

describe('Plan Persistence, Stale Protection & Transactional Completion', () => {
  it('saves, protects against stale state & duplicate completion, preserves completed history, and keeps remaining actions valid', async () => {
    const { db, app } = setupTestServer();
    try {
      const sim = await request(app)
        .post('/api/plans/simulate')
        .send({ budget: 2500000, evaluationDate: '2026-12-19' })
        .expect(200);

      const version = sim.body.portfolioVersion;

      // Reject saving zero-action plan
      await request(app)
        .post('/api/plans')
        .send({ budget: 0, strategy: 'balanced', expectedPortfolioVersion: version })
        .expect(400);

      // Save Balanced plan (all 3 cards have positive actions)
      const saveRes = await request(app)
        .post('/api/plans')
        .send({
          budget: 2500000,
          strategy: 'balanced',
          expectedPortfolioVersion: version,
          evaluationDate: '2026-12-19',
        })
        .expect(201);

      const planId = saveRes.body.id;
      expect(saveRes.body.actions).toHaveLength(3);
      expect(saveRes.body.status).toBe('active');

      // Saving does NOT reduce card balances
      const cardsAfterSave = await request(app).get('/api/cards').expect(200);
      expect(cardsAfterSave.body.cards.reduce((s, c) => s + c.outstandingBalance, 0)).toBe(13000000);

      // Active-plan conflict without replaceActivePlan: true
      const conflictSave = await request(app)
        .post('/api/plans')
        .send({
          budget: 2500000,
          strategy: 'credit_health_first',
          expectedPortfolioVersion: version,
        })
        .expect(409);
      expect(conflictSave.body.error.code).toBe('ACTIVE_PLAN_EXISTS');

      // Complete Action 1 (HDFC)
      const action1 = saveRes.body.actions[0];
      const action2 = saveRes.body.actions[1];
      const complete1 = await request(app).patch(`/api/actions/${action1.id}/complete`).expect(200);

      expect(complete1.body.action.status).toBe('completed');
      expect(complete1.body.cardUpdate.newOutstanding).toBe(
        complete1.body.cardUpdate.previousOutstanding - action1.recommendedAmount
      );
      expect(complete1.body.plan.status).toBe('active');

      // Duplicate completion rejected with 409 and NO second deduction
      const dupRes = await request(app).patch(`/api/actions/${action1.id}/complete`).expect(409);
      expect(dupRes.body.error.code).toBe('ACTION_ALREADY_COMPLETED');

      const hdfcAfterDup = db.prepare('SELECT outstanding_balance FROM credit_cards WHERE id = ?').get(action1.cardId);
      expect(hdfcAfterDup.outstanding_balance).toBe(complete1.body.cardUpdate.newOutstanding);

      // Completing Action 1 must NOT invalidate remaining Action 2 in the same plan
      const planAfterOne = await request(app).get(`/api/plans/${planId}`).expect(200);
      const action2Refreshed = planAfterOne.body.actions.find((a) => a.id === action2.id);
      expect(action2Refreshed.isStale).toBe(false);

      // Score must NEVER change automatically on repayment completion
      const scoresAfter = await request(app).get('/api/scores').expect(200);
      expect(scoresAfter.body.history).toHaveLength(6);
      expect(scoresAfter.body.latestScore.score).toBe(680);

      // Replace active plan cleanly — completed action preserved, pending skipped
      const newSim = await request(app)
        .post('/api/plans/simulate')
        .send({ budget: 1500000, evaluationDate: '2026-12-19' })
        .expect(200);

      await request(app)
        .post('/api/plans')
        .send({
          budget: 1500000,
          strategy: 'interest_savings_first',
          expectedPortfolioVersion: version, // stale token!
          replaceActivePlan: true,
        })
        .expect(409);

      const replacedRes = await request(app)
        .post('/api/plans')
        .send({
          budget: 1500000,
          strategy: 'interest_savings_first',
          expectedPortfolioVersion: newSim.body.portfolioVersion,
          replaceActivePlan: true,
        })
        .expect(201);

      expect(replacedRes.body.status).toBe('active');
      const oldPlan = await request(app).get(`/api/plans/${planId}`).expect(200);
      expect(oldPlan.body.status).toBe('superseded');
      expect(oldPlan.body.actions.find((a) => a.id === action1.id).status).toBe('completed');
      expect(oldPlan.body.actions.find((a) => a.id === action2.id).status).toBe('skipped');

      // Editing a card marks remaining pending actions stale & blocks completion with 409
      const targetAction = replacedRes.body.actions[0];
      await request(app)
        .put(`/api/cards/${targetAction.cardId}`)
        .send({ annualInterestRate: 39 })
        .expect(200);

      const staleComplete = await request(app)
        .patch(`/api/actions/${targetAction.id}/complete`)
        .expect(409);
      expect(staleComplete.body.error.code).toBe('ACTION_STALE');
    } finally {
      db.close();
    }
  });

  it('reduces overdue subset inside minimum due without double-counting and rolls back atomically on failure', async () => {
    const { db, app } = setupTestServer();
    try {
      // Set overdue ₹2,000 inside min due ₹5,000 on HDFC (outstanding ₹20,000)
      db.prepare(
        `UPDATE credit_cards SET outstanding_balance = 2000000, minimum_due = 500000, overdue_amount = 200000 WHERE card_name = 'HDFC'`
      ).run();
      db.prepare(
        `UPDATE credit_cards SET outstanding_balance = 0, minimum_due = 0, overdue_amount = 0 WHERE card_name != 'HDFC'`
      ).run();

      const sim = await request(app)
        .post('/api/plans/simulate')
        .send({ budget: 300000, strategy: 'credit_health_first', evaluationDate: '2026-12-19' })
        .expect(200);

      const saved = await request(app)
        .post('/api/plans')
        .send({
          budget: 300000,
          strategy: 'credit_health_first',
          expectedPortfolioVersion: sim.body.portfolioVersion,
          evaluationDate: '2026-12-19',
        })
        .expect(201);

      const actionId = saved.body.actions[0].id;
      const healthCountBefore = db.prepare('SELECT COUNT(*) AS n FROM credit_health_history').get().n;

      // Inject failure before commit -> entire transaction MUST roll back!
      expect(() =>
        completeRepaymentAction(db, DEMO_USER_ID, actionId, {
          _beforeCommitHook: () => {
            throw new Error('Simulated crash before commit');
          },
        })
      ).toThrow('Simulated crash before commit');

      const hdfcAfterRollback = db
        .prepare(`SELECT outstanding_balance, minimum_due, overdue_amount FROM credit_cards WHERE card_name = 'HDFC'`)
        .get();
      expect(hdfcAfterRollback).toEqual({
        outstanding_balance: 2000000,
        minimum_due: 500000,
        overdue_amount: 200000,
      });
      expect(db.prepare('SELECT status, completed_amount FROM repayment_actions WHERE id = ?').get(actionId)).toEqual({
        status: 'pending',
        completed_amount: 0,
      });
      expect(db.prepare('SELECT COUNT(*) AS n FROM credit_health_history').get().n).toBe(healthCountBefore);

      // Now complete normally: ₹3,000 against ₹20,000 / min ₹5,000 / overdue ₹2,000
      const ok = await request(app).patch(`/api/actions/${actionId}/complete`).expect(200);
      expect(ok.body.cardUpdate.newOutstanding).toBe(1700000); // ₹17,000
      expect(ok.body.cardUpdate.newMinimumDue).toBe(200000); // ₹2,000
      expect(ok.body.cardUpdate.newOverdueAmount).toBe(0); // ₹0
      expect(ok.body.plan.status).toBe('completed');
      expect(db.prepare('SELECT COUNT(*) AS n FROM credit_health_history').get().n).toBe(
        healthCountBefore + 1
      );
    } finally {
      db.close();
    }
  });
});

describe('Scores, Goals, EMI Calculator, Progress & Demo Reset', () => {
  it('validates score history, separates bureaus, rejects future & duplicate entries', async () => {
    const { db, app } = setupTestServer();
    try {
      await request(app)
        .post('/api/scores')
        .send({ score: 950, bureau: 'CIBIL', recordedDate: '2026-12-18' })
        .expect(400);

      await request(app)
        .post('/api/scores')
        .send({ score: 700, bureau: 'CIBIL', recordedDate: '2099-01-01' })
        .expect(400);

      // Duplicate on the actual latest seeded CIBIL observation date rejected (2026-12-05)
      await request(app)
        .post('/api/scores')
        .send({ score: 690, bureau: 'CIBIL', recordedDate: '2026-12-05' })
        .expect(409);

      // Today (2026-12-19) IS open for recording a new live CIBIL observation!
      const cibilToday = await request(app)
        .post('/api/scores')
        .send({ score: 692, bureau: 'CIBIL', recordedDate: '2026-12-19' })
        .expect(201);
      expect(cibilToday.body.entry.isDemoData).toBe(false);

      // Same date on different bureau allowed & marked non-demo
      const expRes = await request(app)
        .post('/api/scores')
        .send({ score: 712, bureau: 'Experian', recordedDate: '2026-12-19' })
        .expect(201);
      expect(expRes.body.entry.isDemoData).toBe(false);

      const filtered = await request(app).get('/api/scores?bureau=Experian').expect(200);
      expect(filtered.body.history).toHaveLength(1);
      expect(filtered.body.bureaus.Experian.changeSincePrevious).toBeNull();
    } finally {
      db.close();
    }
  });

  it('computes goal timelines, achieved/expired states, and exact EMI reference values', async () => {
    const { db, app } = setupTestServer();
    try {
      const goalsRes = await request(app).get('/api/goals').expect(200);
      const goal = goalsRes.body.activeGoal;
      // Total limit ₹2,00,000, target 30% => ₹60,000; current ₹1,30,000 => reduction ₹70,000; budget ₹25,000 => ceil(70/25) = 3 months
      expect(goal.progress.targetOutstanding).toBe(6000000);
      expect(goal.progress.requiredBalanceReduction).toBe(7000000);
      expect(goal.progress.estimatedMonthsToTarget).toBe(3);

      // Update to expired date
      const expiredRes = await request(app)
        .put(`/api/goals/${goal.id}`)
        .send({ targetDate: '2020-01-01' })
        .expect(200);
      expect(expiredRes.body.goal.progress.isExpired).toBe(true);
      expect(expiredRes.body.goal.progress.status).toBe('expired');

      // Zero budget handled cleanly without division by zero
      db.prepare('UPDATE users SET monthly_repayment_budget = 0 WHERE id = ?').run(DEMO_USER_ID);
      const zeroBudgetGoal = await request(app).get('/api/goals').expect(200);
      expect(zeroBudgetGoal.body.activeGoal.progress.estimatedMonthsToTarget).toBeNull();

      // Already achieved goal
      const achievedRes = await request(app)
        .put(`/api/goals/${goal.id}`)
        .send({ targetUtilization: 80 })
        .expect(200);
      expect(achievedRes.body.goal.progress.isTargetAchieved).toBe(true);
      expect(achievedRes.body.goal.progress.requiredBalanceReduction).toBe(0);
      expect(achievedRes.body.goal.progress.estimatedMonthsToTarget).toBe(0);

      // Standard EMI reference: ₹10,00,000 (100000000 p), 60 mo, 10% p.a. => ₹21,247.04 (2124704 p)
      const emi10 = calculateLoanScenario({
        principal: 100000000,
        tenureMonths: 60,
        annualInterestRate: 10,
      });
      expect(emi10.monthlyEmi).toBe(2124704);

      // Zero-interest loan: ₹1,20,000 / 12 => ₹10,000
      const simLoan = await request(app)
        .post('/api/goals/loan-simulation')
        .send({
          principal: 12000000,
          tenureMonths: 12,
          firstAnnualInterestRate: 12,
          secondAnnualInterestRate: 0,
        })
        .expect(200);
      expect(simLoan.body.secondScenario.monthlyEmi).toBe(1000000);
      expect(simLoan.body.secondScenario.totalInterest).toBe(0);
      expect(simLoan.body.firstScenario.totalInterest).toBeGreaterThan(0);

      // Invalid loan inputs rejected
      await request(app)
        .post('/api/goals/loan-simulation')
        .send({
          principal: 0,
          tenureMonths: 12,
          firstAnnualInterestRate: 10,
          secondAnnualInterestRate: 8,
        })
        .expect(400);
    } finally {
      db.close();
    }
  });

  it('returns progress summary and enforces explicit demo reset confirmation', async () => {
    const { db, app } = setupTestServer();
    try {
      const progress = await request(app).get('/api/progress').expect(200);
      expect(progress.body.summary.totalUserRecordedRepayments).toBe(0);
      expect(progress.body.creditHealthHistory).toHaveLength(1);
      expect(progress.body.scoreHistory.history).toHaveLength(6);

      // Mutate and reject reset without confirm: true
      await request(app).put('/api/cards/1').send({ outstandingBalance: 1000000, minimumDue: 0 }).expect(200);
      await request(app).post('/api/demo/reset').send({}).expect(400);
      await request(app).post('/api/demo/reset').send({ confirm: false }).expect(400);

      // Reset with explicit confirm: true restores exact revised baseline
      const reset1 = await request(app).post('/api/demo/reset').send({ confirm: true }).expect(200);
      expect(reset1.body.reset).toBe(true);

      const reset2 = await request(app).post('/api/demo/reset').send({ confirm: true }).expect(200);
      expect(reset2.body.reset).toBe(true);

      const dashAfter = await request(app).get('/api/dashboard').expect(200);
      expect(dashAfter.body.summary.totalOutstanding).toBe(13000000);
      expect(dashAfter.body.summary.overallUtilization).toBe(65);
      expect(dashAfter.body.cards.find((c) => c.cardName === 'HDFC').creditLimit).toBe(5000000);
      expect(dashAfter.body.cards.find((c) => c.cardName === 'ICICI').creditLimit).toBe(10000000);
      expect(dashAfter.body.latestScore.score).toBe(680);
    } finally {
      db.close();
    }
  });

  it('prevents double deduction under concurrent duplicate action completion requests', async () => {
    const { db, app } = setupTestServer();
    try {
      const sim = await request(app)
        .post('/api/plans/simulate')
        .send({ budget: 2500000, evaluationDate: '2026-12-19' })
        .expect(200);

      const saved = await request(app)
        .post('/api/plans')
        .send({
          budget: 2500000,
          strategy: 'credit_health_first',
          expectedPortfolioVersion: sim.body.portfolioVersion,
          evaluationDate: '2026-12-19',
        })
        .expect(201);

      const action1 = saved.body.actions[0];
      const beforeBal = db
        .prepare('SELECT outstanding_balance FROM credit_cards WHERE id = ?')
        .get(action1.cardId).outstanding_balance;

      const [resA, resB] = await Promise.all([
        request(app).patch(`/api/actions/${action1.id}/complete`),
        request(app).patch(`/api/actions/${action1.id}/complete`),
      ]);

      const statuses = [resA.status, resB.status].sort((a, b) => a - b);
      expect(statuses).toEqual([200, 409]);

      const afterBal = db
        .prepare('SELECT outstanding_balance FROM credit_cards WHERE id = ?')
        .get(action1.cardId).outstanding_balance;
      expect(afterBal).toBe(beforeBal - action1.recommendedAmount);
    } finally {
      db.close();
    }
  });

  it('persists saved plans and completed repayments across DB restart', async () => {
    const fs = await import('node:fs');
    const os = await import('node:os');
    const path = await import('node:path');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'creditpath-restart-'));
    const dbPath = path.join(dir, 'restart.db');

    try {
      // Boot 1: save plan and complete 1 action
      const db1 = createDatabase(dbPath);
      seedDemoData(db1, new Date('2026-12-19T10:00:00.000Z'));
      const app1 = createApp({ db: db1, clientDistDir: null });

      const sim = await request(app1)
        .post('/api/plans/simulate')
        .send({ budget: 2500000, evaluationDate: '2026-12-19' })
        .expect(200);
      const saved = await request(app1)
        .post('/api/plans')
        .send({
          budget: 2500000,
          strategy: 'credit_health_first',
          expectedPortfolioVersion: sim.body.portfolioVersion,
          evaluationDate: '2026-12-19',
        })
        .expect(201);
      await request(app1).patch(`/api/actions/${saved.body.actions[0].id}/complete`).expect(200);
      db1.close();

      // Boot 2: verify full persistence
      const db2 = createDatabase(dbPath);
      seedDemoData(db2, new Date('2026-12-19T10:00:00.000Z')); // must be no-op
      const app2 = createApp({ db: db2, clientDistDir: null });

      const progress = await request(app2).get('/api/progress').expect(200);
      expect(progress.body.summary.completedActionCount).toBe(1);
      expect(progress.body.summary.pendingActionCount).toBe(2);
      expect(progress.body.activePlan.status).toBe('active');
      expect(progress.body.scoreHistory.latestScore.score).toBe(680);
      db2.close();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
