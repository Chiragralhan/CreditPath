import { describe, expect, it } from 'vitest';
import {
  annotateSameBureauChanges,
  buildCreditHealthFactors,
  buildCreditImprovementActions,
  CREDIT_EDUCATION_ITEMS,
  formatObservationFreshness,
  formatScoreChangeSentence,
  sortObservationsChronologically,
  validateScoreForm,
} from '../src/utils/creditScoreUtils.js';

describe('Credit score validation and chronology utilities', () => {
  it('validates score boundaries, integer format, bureau, calendar date, and future restriction', () => {
    expect(
      validateScoreForm(
        { bureau: 'CIBIL', score: '300', recordedDate: '2026-12-19' },
        '2026-12-19'
      ).valid
    ).toBe(true);
    expect(
      validateScoreForm(
        { bureau: 'Experian', score: '900', recordedDate: '2026-12-18' },
        '2026-12-19'
      ).valid
    ).toBe(true);

    expect(
      validateScoreForm({ bureau: 'CIBIL', score: '299', recordedDate: '2026-12-19' }, '2026-12-19').valid
    ).toBe(false);
    expect(
      validateScoreForm({ bureau: 'CIBIL', score: '901', recordedDate: '2026-12-19' }, '2026-12-19').valid
    ).toBe(false);
    expect(
      validateScoreForm({ bureau: 'CIBIL', score: '680.5', recordedDate: '2026-12-19' }, '2026-12-19').valid
    ).toBe(false);
    expect(
      validateScoreForm({ bureau: 'CIBIL', score: 'abc', recordedDate: '2026-12-19' }, '2026-12-19').valid
    ).toBe(false);
    expect(
      validateScoreForm({ bureau: 'Unknown', score: '700', recordedDate: '2026-12-19' }, '2026-12-19').valid
    ).toBe(false);
    expect(
      validateScoreForm({ bureau: 'CIBIL', score: '700', recordedDate: '2026-02-30' }, '2026-12-19').valid
    ).toBe(false);
    expect(
      validateScoreForm({ bureau: 'CIBIL', score: '700', recordedDate: '2026-12-20' }, '2026-12-19').valid
    ).toBe(false);
  });

  it('orders observations chronologically and calculates changes strictly within the same bureau', () => {
    const unordered = [
      { id: 3, bureau: 'CIBIL', score: 685, recordedDate: '2026-12-18' },
      { id: 4, bureau: 'Experian', score: 740, recordedDate: '2026-12-19' },
      { id: 1, bureau: 'CIBIL', score: 680, recordedDate: '2026-11-19' },
      { id: 2, bureau: 'CIBIL', score: 695, recordedDate: '2026-12-01' },
      { id: 5, bureau: 'CIBIL', score: 685, recordedDate: '2026-12-19' },
    ];

    expect(sortObservationsChronologically(unordered).map((e) => e.id)).toEqual([1, 2, 3, 4, 5]);

    const annotated = annotateSameBureauChanges(unordered);
    const byId = new Map(annotated.map((e) => [e.id, e]));

    expect(byId.get(1).deltaFromPrevious).toBeNull();
    expect(byId.get(2).deltaFromPrevious).toBe(15); // 680 -> 695
    expect(byId.get(3).deltaFromPrevious).toBe(-10); // 695 -> 685
    expect(byId.get(4).deltaFromPrevious).toBeNull(); // Experian MUST NOT compare to CIBIL
    expect(byId.get(5).deltaFromPrevious).toBe(0); // 685 -> 685 within CIBIL
  });

  it('formats neutral freshness and non-causal score change messages', () => {
    expect(formatObservationFreshness('2026-12-19', '2026-12-19')).toBe('Observed today');
    expect(formatObservationFreshness('2026-12-14', '2026-12-19')).toBe('Observed 5 days ago');
    expect(formatObservationFreshness('2026-10-19', '2026-12-19')).toContain('may differ');
    expect(formatObservationFreshness('2026-09-19', '2026-12-19')).toContain('consider recording');

    expect(formatScoreChangeSentence('CIBIL', 15, '19 Nov 2026')).toBe(
      'Your recorded CIBIL score is 15 points higher than your previous observation (19 Nov 2026).'
    );
    expect(formatScoreChangeSentence('CIBIL', -10, '1 Dec 2026')).toBe(
      'Your recorded CIBIL score is 10 points lower than your previous observation (1 Dec 2026).'
    );
    expect(formatScoreChangeSentence('CIBIL', 0, '18 Dec 2026')).toContain('No recorded change');
    expect(formatScoreChangeSentence('Experian', null, '')).toContain('Additional Experian observations');
  });

  it('separates observable and unavailable credit health factors honestly', () => {
    const rahulDashboard = {
      customer: { monthlyRepaymentBudget: 2500000 },
      summary: {
        activeCardCount: 3,
        totalOutstanding: 13000000,
        totalCreditLimit: 20000000,
        overallUtilization: 65,
        totalMinimumDue: 650000,
        totalOverdue: 0,
      },
      cards: [
        { id: 1, cardName: 'HDFC', utilization: 90 },
        { id: 2, cardName: 'ICICI', utilization: 75 },
        { id: 3, cardName: 'SBI', utilization: 20 },
      ],
      activeGoal: {
        targetUtilization: 30,
        progress: { hasActiveCards: true, requiredBalanceReduction: 7000000, isTargetAchieved: false },
      },
      pendingActionsSummary: { pendingActionCount: 0, hasStaleActions: false },
      latestScore: { score: 680, bureau: 'CIBIL' },
    };

    const factors = buildCreditHealthFactors(rahulDashboard);
    expect(factors.observable).toHaveLength(3);
    expect(factors.observable[0].metric).toContain('65%');
    expect(factors.observable[1].metric).toContain('HDFC');
    expect(factors.observable[2].title).toBe('Current recorded payment obligations');

    expect(factors.unavailable).toHaveLength(4);
    expect(factors.unavailable.every((f) => f.statusLabel === 'Not available in CreditPath')).toBe(true);

    const actions = buildCreditImprovementActions(rahulDashboard);
    expect(actions.some((a) => a.id === 'reduce_utilization')).toBe(true);
    expect(actions.some((a) => a.id === 'cover_overdue')).toBe(false);

    // Fully repaid portfolio shows no irrelevant utilization or overdue warnings
    const paidOff = {
      ...rahulDashboard,
      summary: {
        activeCardCount: 1,
        totalOutstanding: 0,
        totalCreditLimit: 5000000,
        overallUtilization: 0,
        totalMinimumDue: 0,
        totalOverdue: 0,
      },
      cards: [{ id: 1, cardName: 'HDFC', utilization: 0 }],
      activeGoal: {
        targetUtilization: 30,
        progress: { hasActiveCards: true, requiredBalanceReduction: 0, isTargetAchieved: true },
      },
    };
    const paidOffActions = buildCreditImprovementActions(paidOff);
    expect(paidOffActions.map((a) => a.id)).toEqual(['record_score']);
  });

  it('includes all 9 concise credit education topics', () => {
    expect(CREDIT_EDUCATION_ITEMS).toHaveLength(9);
    expect(CREDIT_EDUCATION_ITEMS.some((i) => i.id === 'cheaper_loan' && i.link?.to === '/goals')).toBe(true);
  });
});
