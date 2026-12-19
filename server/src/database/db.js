import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_DB_PATH } from '../config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SCHEMA_PATH = path.resolve(__dirname, 'schema.sql');

export const LOGICAL_TABLES = Object.freeze([
  'users',
  'credit_cards',
  'repayment_plans',
  'repayment_actions',
  'credit_score_history',
  'financial_goals',
  'credit_health_history',
]);

const COLUMN_MIGRATIONS = [
  {
    table: 'repayment_plans',
    column: 'portfolio_version',
    definition: 'TEXT',
  },
  {
    table: 'repayment_plans',
    column: 'evaluation_date',
    definition: 'TEXT',
  },
  {
    table: 'repayment_plans',
    column: 'required_obligations_covered',
    definition: 'INTEGER NOT NULL DEFAULT 0 CHECK (required_obligations_covered >= 0)',
  },
  {
    table: 'repayment_plans',
    column: 'required_payment_shortfall',
    definition: 'INTEGER NOT NULL DEFAULT 0 CHECK (required_payment_shortfall >= 0)',
  },
  {
    table: 'repayment_plans',
    column: 'discretionary_budget',
    definition: 'INTEGER NOT NULL DEFAULT 0 CHECK (discretionary_budget >= 0)',
  },
  {
    table: 'repayment_plans',
    column: 'estimated_monthly_interest_savings',
    definition: 'INTEGER NOT NULL DEFAULT 0 CHECK (estimated_monthly_interest_savings >= 0)',
  },
  {
    table: 'repayment_plans',
    column: 'warnings_json',
    definition: "TEXT NOT NULL DEFAULT '[]'",
  },
  {
    table: 'repayment_actions',
    column: 'overdue_allocated',
    definition: 'INTEGER NOT NULL DEFAULT 0 CHECK (overdue_allocated >= 0)',
  },
  {
    table: 'repayment_actions',
    column: 'remaining_minimum_allocated',
    definition: 'INTEGER NOT NULL DEFAULT 0 CHECK (remaining_minimum_allocated >= 0)',
  },
  {
    table: 'repayment_actions',
    column: 'credit_health_discretionary',
    definition: 'INTEGER NOT NULL DEFAULT 0 CHECK (credit_health_discretionary >= 0)',
  },
  {
    table: 'repayment_actions',
    column: 'interest_savings_discretionary',
    definition: 'INTEGER NOT NULL DEFAULT 0 CHECK (interest_savings_discretionary >= 0)',
  },
  {
    table: 'repayment_actions',
    column: 'reason_codes_json',
    definition: "TEXT NOT NULL DEFAULT '[]'",
  },
  {
    table: 'repayment_actions',
    column: 'expected_card_version',
    definition: 'TEXT',
  },
];

function getTableColumns(db, tableName) {
  return new Set(db.prepare(`PRAGMA table_info(${tableName})`).all().map((col) => col.name));
}

/**
 * Repeatable, non-destructive schema migration for databases created by earlier phases.
 * Never drops tables or deletes existing financial records.
 */
export function runMigrations(db) {
  const migrate = db.transaction(() => {
    for (const { table, column, definition } of COLUMN_MIGRATIONS) {
      const existingColumns = getTableColumns(db, table);
      if (!existingColumns.has(column)) {
        db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
      }
    }
  });

  migrate();
}

export function openDatabase(databasePath = DEFAULT_DB_PATH) {
  const isMemory = databasePath === ':memory:';
  if (!isMemory) {
    fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  }

  const db = new Database(databasePath);

  // Enforce foreign keys on every connection.
  db.pragma('foreign_keys = ON');
  if (!isMemory) {
    db.pragma('journal_mode = WAL');
  }
  db.pragma('busy_timeout = 5000');

  return db;
}

export function initializeSchema(db) {
  const schemaSql = fs.readFileSync(SCHEMA_PATH, 'utf8');
  db.exec(schemaSql);
  runMigrations(db);
  return db;
}

export function createDatabase(databasePath = DEFAULT_DB_PATH) {
  const db = openDatabase(databasePath);
  initializeSchema(db);
  return db;
}

export function getExistingTables(db) {
  const rows = db
    .prepare(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`
    )
    .all();
  return rows.map((row) => row.name);
}

export function verifyForeignKeysEnabled(db) {
  const result = db.pragma('foreign_keys', { simple: true });
  return result === 1;
}
