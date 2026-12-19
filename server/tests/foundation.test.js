import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import {
  createDatabase,
  getExistingTables,
  LOGICAL_TABLES,
  verifyForeignKeysEnabled,
} from '../src/database/db.js';
import { DEMO_USER_ID, resetDemoData, seedDemoData } from '../src/database/seed.js';

const tempDirs = [];

function makeTempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'creditpath-test-'));
  tempDirs.push(dir);
  return dir;
}

function makeTempDbPath() {
  return path.join(makeTempDir(), 'test-creditpath.db');
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('Database Foundation', () => {
  it('initializes all seven logical tables with foreign key enforcement enabled', () => {
    const db = createDatabase(':memory:');
    try {
      const tables = getExistingTables(db);
      expect(tables).toEqual([...LOGICAL_TABLES].sort());
      expect(tables).toHaveLength(7);
      expect(verifyForeignKeysEnabled(db)).toBe(true);
    } finally {
      db.close();
    }
  });

  it('seeds Rahul synthetic demonstration baseline accurately in integer paise', () => {
    const db = createDatabase(':memory:');
    try {
      const referenceDate = new Date('2026-12-19T10:00:00.000Z');
      const result = seedDemoData(db, referenceDate);

      expect(result.seeded).toBe(true);
      expect(result.userId).toBe(DEMO_USER_ID);
      expect(result.cardCount).toBe(3);
      expect(result.scoreCount).toBe(6);

      const user = db.prepare('SELECT * FROM users WHERE id = ?').get(DEMO_USER_ID);
      expect(user.name).toBe('Rahul');
      expect(user.monthly_repayment_budget).toBe(2500000); // ₹25,000

      const cards = db
        .prepare('SELECT * FROM credit_cards WHERE user_id = ? ORDER BY id ASC')
        .all(DEMO_USER_ID);
      expect(cards.map((c) => c.card_name)).toEqual(['HDFC', 'ICICI', 'SBI']);

      const totalLimit = cards.reduce((sum, c) => sum + c.credit_limit, 0);
      const totalOutstanding = cards.reduce((sum, c) => sum + c.outstanding_balance, 0);
      const totalMinDue = cards.reduce((sum, c) => sum + c.minimum_due, 0);
      const totalOverdue = cards.reduce((sum, c) => sum + c.overdue_amount, 0);
      const utilization = (totalOutstanding / totalLimit) * 100;
      const discretionaryBudget = user.monthly_repayment_budget - totalMinDue;
      const projectedOutstanding = totalOutstanding - user.monthly_repayment_budget;
      const projectedUtilization = (projectedOutstanding / totalLimit) * 100;

      expect(totalLimit).toBe(20000000); // ₹2,00,000
      expect(totalOutstanding).toBe(13000000); // ₹1,30,000
      expect(utilization).toBe(65);
      expect(totalMinDue).toBe(650000); // ₹6,500
      expect(totalOverdue).toBe(0);
      expect(discretionaryBudget).toBe(1850000); // ₹18,500
      expect(projectedOutstanding).toBe(10500000); // ₹1,05,000
      expect(projectedUtilization).toBe(52.5);

      const latestScore = db
        .prepare(
          'SELECT * FROM credit_score_history WHERE user_id = ? ORDER BY recorded_date DESC, id DESC LIMIT 1'
        )
        .get(DEMO_USER_ID);
      expect(latestScore.score).toBe(680);
      expect(latestScore.bureau).toBe('CIBIL');
      expect(latestScore.is_demo_data).toBe(1);

      const goal = db.prepare('SELECT * FROM financial_goals WHERE user_id = ?').get(DEMO_USER_ID);
      expect(goal.goal_type).toBe('car_loan');
      expect(goal.target_loan_amount).toBe(100000000); // ₹10,00,000
      expect(goal.target_utilization).toBe(30);
      expect(goal.loan_tenure_months).toBe(60);
      expect(goal.target_date).toBe('2027-06-19');

      const snapshot = db
        .prepare('SELECT * FROM credit_health_history WHERE user_id = ?')
        .get(DEMO_USER_ID);
      expect(snapshot.total_outstanding).toBe(13000000);
      expect(snapshot.total_credit_limit).toBe(20000000);
      expect(snapshot.overall_utilization).toBe(65);
      expect(snapshot.total_overdue).toBe(0);
    } finally {
      db.close();
    }
  });

  it('does not create duplicate records on repeated seeding', () => {
    const db = createDatabase(':memory:');
    try {
      const first = seedDemoData(db);
      const second = seedDemoData(db);
      const third = seedDemoData(db);

      expect(first.seeded).toBe(true);
      expect(second.seeded).toBe(false);
      expect(third.seeded).toBe(false);

      expect(db.prepare('SELECT COUNT(*) AS n FROM users').get().n).toBe(1);
      expect(db.prepare('SELECT COUNT(*) AS n FROM credit_cards').get().n).toBe(3);
      expect(db.prepare('SELECT COUNT(*) AS n FROM credit_score_history').get().n).toBe(6);
      expect(db.prepare('SELECT COUNT(*) AS n FROM financial_goals').get().n).toBe(1);
      expect(db.prepare('SELECT COUNT(*) AS n FROM credit_health_history').get().n).toBe(1);
    } finally {
      db.close();
    }
  });

  it('preserves persisted changes across simulated server restarts', () => {
    const dbPath = makeTempDbPath();

    // First boot
    const db1 = createDatabase(dbPath);
    seedDemoData(db1);
    db1
      .prepare('UPDATE credit_cards SET outstanding_balance = ? WHERE card_name = ?')
      .run(3500000, 'HDFC');
    db1.prepare('UPDATE users SET name = ?, monthly_repayment_budget = ? WHERE id = ?').run(
      'Rahul Sharma',
      3000000,
      DEMO_USER_ID
    );
    db1.close();

    // Second boot (restart)
    const db2 = createDatabase(dbPath);
    try {
      const reseed = seedDemoData(db2);
      expect(reseed.seeded).toBe(false);

      const user = db2.prepare('SELECT name, monthly_repayment_budget FROM users WHERE id = ?').get(DEMO_USER_ID);
      expect(user.name).toBe('Rahul Sharma');
      expect(user.monthly_repayment_budget).toBe(3000000);

      const hdfc = db2
        .prepare('SELECT outstanding_balance FROM credit_cards WHERE card_name = ?')
        .get('HDFC');
      expect(hdfc.outstanding_balance).toBe(3500000);
    } finally {
      db2.close();
    }
  });

  it('restores the baseline dataset on explicit database reset', () => {
    const db = createDatabase(':memory:');
    try {
      seedDemoData(db);

      // Mutate persisted state and add extra records
      db.prepare('UPDATE users SET name = ? WHERE id = ?').run('Modified User', DEMO_USER_ID);
      db.prepare('UPDATE credit_cards SET outstanding_balance = 3000000 WHERE card_name = ?').run(
        'HDFC'
      );
      db.prepare(
        `INSERT INTO repayment_plans (
           user_id, budget, strategy, total_allocated,
           initial_utilization, projected_utilization, status, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(DEMO_USER_ID, 2500000, 'balanced', 2500000, 65, 52.5, 'active', '2026-12-19T00:00:00.000Z');

      const resetResult = resetDemoData(db);
      expect(resetResult.reset).toBe(true);

      const user = db.prepare('SELECT name, monthly_repayment_budget FROM users WHERE id = ?').get(DEMO_USER_ID);
      expect(user.name).toBe('Rahul');
      expect(user.monthly_repayment_budget).toBe(2500000);

      const hdfc = db
        .prepare('SELECT outstanding_balance FROM credit_cards WHERE card_name = ?')
        .get('HDFC');
      expect(hdfc.outstanding_balance).toBe(4500000);
      expect(db.prepare('SELECT COUNT(*) AS n FROM repayment_plans').get().n).toBe(0);
      expect(db.prepare('SELECT COUNT(*) AS n FROM credit_cards').get().n).toBe(3);
      expect(db.prepare('SELECT COUNT(*) AS n FROM credit_score_history').get().n).toBe(6);
    } finally {
      db.close();
    }
  });

  it('enforces schema CHECK and FOREIGN KEY constraints while allowing over-limit balances', () => {
    const db = createDatabase(':memory:');
    try {
      seedDemoData(db);
      const now = new Date().toISOString();

      const insertCard = db.prepare(
        `INSERT INTO credit_cards (
           user_id, card_name, credit_limit, outstanding_balance,
           minimum_due, overdue_amount, annual_interest_rate, due_date, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );

      // Over-limit balance MUST be allowed
      expect(() =>
        insertCard.run(DEMO_USER_ID, 'OverLimitTest', 5000000, 6500000, 500000, 0, 36, '2027-01-10', now)
      ).not.toThrow();

      // Invalid foreign key user_id
      expect(() =>
        insertCard.run(999, 'GhostUser', 5000000, 1000000, 50000, 0, 36, '2027-01-10', now)
      ).toThrow();

      // Non-positive credit limit
      expect(() =>
        insertCard.run(DEMO_USER_ID, 'ZeroLimit', 0, 0, 0, 0, 36, '2027-01-10', now)
      ).toThrow();

      // Negative outstanding balance
      expect(() =>
        insertCard.run(DEMO_USER_ID, 'NegativeBal', 5000000, -100, 0, 0, 36, '2027-01-10', now)
      ).toThrow();

      // Minimum due exceeding outstanding balance
      expect(() =>
        insertCard.run(DEMO_USER_ID, 'BadMinDue', 5000000, 100000, 200000, 0, 36, '2027-01-10', now)
      ).toThrow();

      // Overdue amount exceeding minimum due
      expect(() =>
        insertCard.run(DEMO_USER_ID, 'BadOverdue', 5000000, 500000, 100000, 150000, 36, '2027-01-10', now)
      ).toThrow();

      // Invalid APR (> 100 or < 0)
      expect(() =>
        insertCard.run(DEMO_USER_ID, 'HighApr', 5000000, 100000, 50000, 0, 150, '2027-01-10', now)
      ).toThrow();

      // Invalid credit score range
      expect(() =>
        db
          .prepare(
            'INSERT INTO credit_score_history (user_id, score, bureau, recorded_date) VALUES (?, ?, ?, ?)'
          )
          .run(DEMO_USER_ID, 950, 'CIBIL', '2026-12-19')
      ).toThrow();
      expect(() =>
        db
          .prepare(
            'INSERT INTO credit_score_history (user_id, score, bureau, recorded_date) VALUES (?, ?, ?, ?)'
          )
          .run(DEMO_USER_ID, 250, 'CIBIL', '2026-12-19')
      ).toThrow();

      // Invalid repayment strategy
      expect(() =>
        db
          .prepare(
            `INSERT INTO repayment_plans (
               user_id, budget, strategy, total_allocated,
               initial_utilization, projected_utilization, status, created_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(DEMO_USER_ID, 1000000, 'invalid_strategy', 500000, 65, 60, 'active', now)
      ).toThrow();

      // Total allocated exceeding budget
      expect(() =>
        db
          .prepare(
            `INSERT INTO repayment_plans (
               user_id, budget, strategy, total_allocated,
               initial_utilization, projected_utilization, status, created_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(DEMO_USER_ID, 1000000, 'balanced', 1200000, 65, 59, 'active', now)
      ).toThrow();

      // Valid plan + action protects card from hard deletion while allowing archival
      const planInfo = db
        .prepare(
          `INSERT INTO repayment_plans (
             user_id, budget, strategy, total_allocated,
             initial_utilization, projected_utilization, status, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(DEMO_USER_ID, 1000000, 'credit_health_first', 1000000, 65, 60, 'active', now);

      const hdfcCard = db
        .prepare('SELECT id FROM credit_cards WHERE card_name = ?')
        .get('HDFC');

      // Completed action without completed_at rejected
      expect(() =>
        db
          .prepare(
            `INSERT INTO repayment_actions (
               plan_id, card_id, recommended_amount, completed_amount, reason, status, completed_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?)`
          )
          .run(planInfo.lastInsertRowid, hdfcCard.id, 500000, 500000, 'Test', 'completed', null)
      ).toThrow();

      db.prepare(
        `INSERT INTO repayment_actions (
           plan_id, card_id, recommended_amount, completed_amount, reason, status, completed_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(planInfo.lastInsertRowid, hdfcCard.id, 500000, 0, 'Test allocation', 'pending', null);

      // Hard deleting card with repayment_actions is blocked
      expect(() => db.prepare('DELETE FROM credit_cards WHERE id = ?').run(hdfcCard.id)).toThrow();

      // Archiving preserves historical records
      db.prepare('UPDATE credit_cards SET is_archived = 1, archived_at = ? WHERE id = ?').run(
        now,
        hdfcCard.id
      );
      expect(
        db.prepare('SELECT COUNT(*) AS n FROM repayment_actions WHERE card_id = ?').get(hdfcCard.id)
          .n
      ).toBe(1);
    } finally {
      db.close();
    }
  });
});

describe('Express API Foundation', () => {
  it('GET /api/health confirms backend and SQLite database connectivity', async () => {
    const db = createDatabase(':memory:');
    seedDemoData(db);
    const app = createApp({ db, clientDistDir: null });

    try {
      const response = await request(app).get('/api/health').expect(200);
      expect(response.body.status).toBe('ok');
      expect(response.body.database.status).toBe('connected');
      expect(response.body.database.foreignKeysEnabled).toBe(true);
      expect(response.body.database.tableCount).toBe(7);
      expect(response.body.database.expectedTableCount).toBe(7);
      expect(response.body.database.missingTables).toEqual([]);
    } finally {
      db.close();
    }
  });

  it('GET /api/dashboard computes summary dynamically from database records', async () => {
    const db = createDatabase(':memory:');
    seedDemoData(db);
    const app = createApp({ db, clientDistDir: null });

    try {
      const baseline = await request(app).get('/api/dashboard').expect(200);
      expect(baseline.body.isDemoProfile).toBe(true);
      expect(baseline.body.customer.name).toBe('Rahul');
      expect(baseline.body.latestScore.score).toBe(680);
      expect(baseline.body.latestScore.bureau).toBe('CIBIL');
      expect(baseline.body.latestScore.isDemoData).toBe(true);
      expect(baseline.body.summary).toMatchObject({
        activeCardCount: 3,
        totalOutstanding: 13000000,
        totalCreditLimit: 20000000,
        availableCredit: 7000000,
        overallUtilization: 65,
        totalMinimumDue: 650000,
        totalOverdue: 0,
      });

      // Mutate database to prove totals are not hardcoded
      db.prepare('UPDATE credit_cards SET outstanding_balance = 2500000 WHERE card_name = ?').run(
        'HDFC'
      );

      const updated = await request(app).get('/api/dashboard').expect(200);
      expect(updated.body.summary.totalOutstanding).toBe(11000000);
      expect(updated.body.summary.availableCredit).toBe(9000000);
      expect(updated.body.summary.overallUtilization).toBeCloseTo(55, 10);
    } finally {
      db.close();
    }
  });

  it('keeps unknown /api routes as JSON 404 even when SPA static fallback is enabled', async () => {
    const tempDist = makeTempDir();
    fs.writeFileSync(path.join(tempDist, 'index.html'), '<html><body>CreditPath SPA</body></html>');

    const db = createDatabase(':memory:');
    seedDemoData(db);
    const app = createApp({ db, clientDistDir: tempDist });

    try {
      const api404 = await request(app).get('/api/does-not-exist').expect(404);
      expect(api404.body.error.code).toBe('NOT_FOUND');

      const spaRes = await request(app).get('/some-client-route').expect(200);
      expect(spaRes.text).toContain('CreditPath SPA');
    } finally {
      db.close();
    }
  });
});
