import { getTodayIsoDate } from '../utils/dateUtils.js';
import { ConflictError, ValidationError } from '../utils/errors.js';
import { isValidIsoCalendarDate } from '../utils/financialCalculations.js';

export const SUPPORTED_BUREAUS = Object.freeze([
  'CIBIL',
  'Experian',
  'Equifax',
  'CRIF High Mark',
]);

function mapScoreRow(row) {
  return {
    id: Number(row.id),
    score: Number(row.score),
    bureau: row.bureau,
    recordedDate: row.recorded_date,
    isDemoData: row.is_demo_data === 1,
  };
}

export function listCreditScores(db, userId, { bureau = null } = {}) {
  if (bureau !== null && bureau !== undefined && bureau !== '') {
    if (!SUPPORTED_BUREAUS.includes(bureau)) {
      throw new ValidationError(
        `Unsupported bureau "${bureau}". Supported bureaus: ${SUPPORTED_BUREAUS.join(', ')}.`
      );
    }
  }

  const normalizedBureau = bureau && bureau !== '' ? bureau : null;
  const rows = normalizedBureau
    ? db
        .prepare(
          `SELECT id, score, bureau, recorded_date, is_demo_data
           FROM credit_score_history
           WHERE user_id = ? AND bureau = ?
           ORDER BY recorded_date ASC, id ASC`
        )
        .all(userId, normalizedBureau)
    : db
        .prepare(
          `SELECT id, score, bureau, recorded_date, is_demo_data
           FROM credit_score_history
           WHERE user_id = ?
           ORDER BY recorded_date ASC, id ASC`
        )
        .all(userId);

  const history = rows.map(mapScoreRow);

  // Group by bureau for strictly same-bureau comparisons
  const bureaus = {};
  for (const entry of history) {
    if (!bureaus[entry.bureau]) {
      bureaus[entry.bureau] = {
        bureau: entry.bureau,
        history: [],
        latestScore: null,
        previousScore: null,
        changeSincePrevious: null,
        changeSinceFirst: null,
        hasDemoData: false,
      };
    }
    bureaus[entry.bureau].history.push(entry);
    if (entry.isDemoData) {
      bureaus[entry.bureau].hasDemoData = true;
    }
  }

  for (const summary of Object.values(bureaus)) {
    const { history: bureauHistory } = summary;
    const latest = bureauHistory[bureauHistory.length - 1];
    const previous = bureauHistory.length >= 2 ? bureauHistory[bureauHistory.length - 2] : null;
    const first = bureauHistory[0];

    summary.latestScore = latest;
    summary.previousScore = previous;
    summary.changeSincePrevious = previous ? latest.score - previous.score : null;
    summary.changeSinceFirst = bureauHistory.length >= 2 ? latest.score - first.score : null;
  }

  const latestRow = db
    .prepare(
      `SELECT id, score, bureau, recorded_date, is_demo_data
       FROM credit_score_history
       WHERE user_id = ?
       ORDER BY recorded_date DESC, id DESC
       LIMIT 1`
    )
    .get(userId);

  return {
    supportedBureaus: [...SUPPORTED_BUREAUS],
    duplicatePolicy: 'reject_duplicate_bureau_date',
    selectedBureau: normalizedBureau,
    latestScore: latestRow ? mapScoreRow(latestRow) : null,
    history,
    bureaus,
    disclosures: [
      'Credit bureau scoring models are proprietary. CreditPath never generates automatic score increases from repayments.',
      'Score changes are compared strictly within the same bureau.',
      'Synthetic baseline entries are marked with isDemoData: true.',
    ],
  };
}

export function recordCreditScore(db, userId, payload = {}, todayIso = getTodayIsoDate()) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ValidationError('Request body must be a JSON object.');
  }

  const { score, bureau, recordedDate } = payload;
  const errors = [];

  if (!Number.isSafeInteger(score) || score < 300 || score > 900) {
    errors.push('score must be an integer between 300 and 900.');
  }

  if (typeof bureau !== 'string' || !SUPPORTED_BUREAUS.includes(bureau)) {
    errors.push(`bureau must be one of: ${SUPPORTED_BUREAUS.join(', ')}.`);
  }

  if (!isValidIsoCalendarDate(recordedDate)) {
    errors.push('recordedDate must be a valid calendar date in ISO YYYY-MM-DD format.');
  } else if (recordedDate > todayIso) {
    errors.push(`recordedDate cannot be in the future (after ${todayIso}).`);
  }

  if (errors.length > 0) {
    throw new ValidationError(`Invalid credit score entry: ${errors[0]}`, errors);
  }

  const existing = db
    .prepare(
      `SELECT id FROM credit_score_history
       WHERE user_id = ? AND bureau = ? AND recorded_date = ?`
    )
    .get(userId, bureau, recordedDate);

  if (existing) {
    throw new ConflictError(
      `A ${bureau} score observation already exists for ${recordedDate}. Duplicate observations for the same bureau and date are rejected.`,
      'DUPLICATE_SCORE_OBSERVATION'
    );
  }

  const info = db
    .prepare(
      `INSERT INTO credit_score_history (user_id, score, bureau, recorded_date, is_demo_data)
       VALUES (?, ?, ?, ?, 0)`
    )
    .run(userId, score, bureau, recordedDate);

  const created = db
    .prepare(
      `SELECT id, score, bureau, recorded_date, is_demo_data
       FROM credit_score_history
       WHERE id = ?`
    )
    .get(info.lastInsertRowid);

  return {
    entry: mapScoreRow(created),
    disclosures: [
      'Manually recorded credit score saved with isDemoData: false.',
    ],
  };
}
