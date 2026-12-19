import { describe, expect, it } from 'vitest';
import {
  calculateRepaymentPlan,
  compareRepaymentStrategies,
  REASON_CODES,
  REPAYMENT_STRATEGIES,
  STRATEGY_IDS,
} from '../src/services/repaymentEngine.js';
import { ValidationError } from '../src/utils/errors.js';
import {
  calculateMonthlyInterestSavingsExact,
  compareUtilizationExact,
} from '../src/utils/financialCalculations.js';

function deepFreeze(value) {
  if (value && typeof value === 'object') {
    Object.freeze(value);
    for (const key of Object.keys(value)) {
      deepFreeze(value[key]);
    }
  }
  return value;
}

function createMulberry32(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function assertFinancialInvariants(cards, budget, plan) {
  const totalCardOutstanding = cards.reduce((sum, c) => sum + c.outstandingBalance, 0);
  const totalCardLimit = cards.reduce((sum, c) => sum + c.creditLimit, 0);
  const totalCardMinimum = cards.reduce((sum, c) => sum + c.minimumDue, 0);
  const totalCardOverdue = cards.reduce((sum, c) => sum + c.overdueAmount, 0);

  expect(Number.isSafeInteger(plan.totalAllocatedRepayment)).toBe(true);
  expect(plan.totalAllocatedRepayment).toBeGreaterThanOrEqual(0);
  expect(plan.totalAllocatedRepayment).toBeLessThanOrEqual(budget);
  expect(plan.totalAllocatedRepayment).toBeLessThanOrEqual(totalCardOutstanding);
  expect(plan.unusedBudget).toBe(budget - plan.totalAllocatedRepayment);
  expect(plan.currentTotalOutstanding - plan.totalAllocatedRepayment).toBe(
    plan.projectedTotalOutstanding
  );
  expect(plan.projectedTotalOutstanding).toBeGreaterThanOrEqual(0);
  expect(plan.totalRequiredObligations).toBe(totalCardMinimum);
  expect(plan.totalOverdueObligations).toBe(totalCardOverdue);
  expect(plan.requiredObligationsCovered + plan.requiredPaymentShortfall).toBe(
    plan.totalRequiredObligations
  );

  // If total outstanding exceeds budget, allocate the entire budget.
  if (totalCardOutstanding >= budget) {
    expect(plan.totalAllocatedRepayment).toBe(budget);
    expect(plan.unusedBudget).toBe(0);
  } else {
    expect(plan.totalAllocatedRepayment).toBe(totalCardOutstanding);
    expect(plan.unusedBudget).toBe(budget - totalCardOutstanding);
  }

  // No discretionary allocation when required obligations remain uncovered.
  if (plan.insufficientBudget) {
    expect(plan.requiredPaymentShortfall).toBeGreaterThan(0);
    expect(plan.discretionaryBudget).toBe(0);
  } else {
    expect(plan.requiredPaymentShortfall).toBe(0);
  }

  if (totalCardLimit === 0) {
    expect(plan.currentOverallUtilization).toBeNull();
    expect(plan.projectedOverallUtilization).toBeNull();
  }

  const cardById = new Map(cards.map((c) => [c.id, c]));
  let sumRecommended = 0;
  let sumOverdueAlloc = 0;
  let sumMinAlloc = 0;
  let sumChfDisc = 0;
  let sumIsfDisc = 0;
  let sumInterestSavings = 0;

  for (const rec of plan.recommendations) {
    const orig = cardById.get(rec.cardId);
    expect(orig).toBeDefined();

    expect(Number.isSafeInteger(rec.overdueRepaymentAllocation)).toBe(true);
    expect(Number.isSafeInteger(rec.remainingMinimumRepaymentAllocation)).toBe(true);
    expect(Number.isSafeInteger(rec.creditHealthFirstDiscretionaryAllocation)).toBe(true);
    expect(Number.isSafeInteger(rec.interestSavingsFirstDiscretionaryAllocation)).toBe(true);
    expect(Number.isSafeInteger(rec.totalDiscretionaryAllocation)).toBe(true);
    expect(Number.isSafeInteger(rec.totalRecommendedRepayment)).toBe(true);
    expect(Number.isSafeInteger(rec.projectedOutstanding)).toBe(true);
    expect(Number.isSafeInteger(rec.estimatedMonthlyInterestSavings)).toBe(true);

    expect(rec.overdueRepaymentAllocation).toBeGreaterThanOrEqual(0);
    expect(rec.remainingMinimumRepaymentAllocation).toBeGreaterThanOrEqual(0);
    expect(rec.creditHealthFirstDiscretionaryAllocation).toBeGreaterThanOrEqual(0);
    expect(rec.interestSavingsFirstDiscretionaryAllocation).toBeGreaterThanOrEqual(0);
    expect(rec.totalDiscretionaryAllocation).toBe(
      rec.creditHealthFirstDiscretionaryAllocation + rec.interestSavingsFirstDiscretionaryAllocation
    );
    expect(rec.totalRecommendedRepayment).toBe(
      rec.overdueRepaymentAllocation +
        rec.remainingMinimumRepaymentAllocation +
        rec.totalDiscretionaryAllocation
    );
    expect(rec.overdueRepaymentAllocation).toBeLessThanOrEqual(orig.overdueAmount);
    expect(rec.remainingMinimumRepaymentAllocation).toBeLessThanOrEqual(
      orig.minimumDue - orig.overdueAmount
    );
    expect(rec.totalRecommendedRepayment).toBeLessThanOrEqual(orig.outstandingBalance);
    expect(rec.projectedOutstanding).toBe(orig.outstandingBalance - rec.totalRecommendedRepayment);
    expect(rec.projectedOutstanding).toBeGreaterThanOrEqual(0);
    expect(rec.remainingRequiredObligation).toBe(
      orig.minimumDue - (rec.overdueRepaymentAllocation + rec.remainingMinimumRepaymentAllocation)
    );

    if (plan.insufficientBudget) {
      expect(rec.totalDiscretionaryAllocation).toBe(0);
    }

    sumRecommended += rec.totalRecommendedRepayment;
    sumOverdueAlloc += rec.overdueRepaymentAllocation;
    sumMinAlloc += rec.remainingMinimumRepaymentAllocation;
    sumChfDisc += rec.creditHealthFirstDiscretionaryAllocation;
    sumIsfDisc += rec.interestSavingsFirstDiscretionaryAllocation;
    sumInterestSavings += rec.estimatedMonthlyInterestSavings;
  }

  expect(sumRecommended).toBe(plan.totalAllocatedRepayment);
  expect(sumOverdueAlloc + sumMinAlloc).toBe(plan.requiredObligationsCovered);
  expect(sumChfDisc + sumIsfDisc).toBeLessThanOrEqual(plan.discretionaryBudget);
  expect(sumInterestSavings).toBe(plan.estimatedMonthlyInterestSavings);

  // Per-card savings sum matches rounded aggregate exact savings
  const exactTotalSavings = plan.recommendations.reduce(
    (sum, rec) =>
      sum +
      calculateMonthlyInterestSavingsExact(rec.totalRecommendedRepayment, rec.annualInterestRate),
    0
  );
  expect(plan.estimatedMonthlyInterestSavings).toBe(Math.round(exactTotalSavings));
}

function getRahulBaselineCards() {
  return [
    {
      id: 1,
      cardName: 'HDFC',
      creditLimit: 10000000, // ₹1,00,000
      outstandingBalance: 8500000, // ₹85,000
      minimumDue: 425000, // ₹4,250
      overdueAmount: 0,
      annualInterestRate: 42,
      dueDate: '2026-12-28',
    },
    {
      id: 2,
      cardName: 'ICICI',
      creditLimit: 5000000, // ₹50,000
      outstandingBalance: 3500000, // ₹35,000
      minimumDue: 175000, // ₹1,750
      overdueAmount: 0,
      annualInterestRate: 36,
      dueDate: '2027-01-02',
    },
    {
      id: 3,
      cardName: 'SBI',
      creditLimit: 5000000, // ₹50,000
      outstandingBalance: 1000000, // ₹10,000
      minimumDue: 50000, // ₹500
      overdueAmount: 0,
      annualInterestRate: 40,
      dueDate: '2027-01-08',
    },
  ];
}

describe('Repayment Engine — Reference Scenarios', () => {
  it('Scenario A: Rahul baseline (independently verified exact progressive balancing)', () => {
    const cards = deepFreeze(getRahulBaselineCards());
    const budget = 2500000; // ₹25,000
    const comparison = compareRepaymentStrategies({
      cards,
      budget,
      evaluationDate: '2026-12-19',
    });

    for (const strategy of REPAYMENT_STRATEGIES) {
      const plan = comparison.strategies[strategy];
      assertFinancialInvariants(cards, budget, plan);
      expect(plan.currentTotalOutstanding).toBe(13000000);
      expect(plan.totalCreditLimit).toBe(20000000);
      expect(plan.currentOverallUtilization).toBe(65);
      expect(plan.totalRequiredObligations).toBe(650000);
      expect(plan.discretionaryBudget).toBe(1850000);
      expect(plan.totalAllocatedRepayment).toBe(2500000);
      expect(plan.projectedTotalOutstanding).toBe(10500000);
      expect(plan.projectedOverallUtilization).toBe(52.5);
      expect(plan.requiredPaymentShortfall).toBe(0);
      expect(plan.unusedBudget).toBe(0);
      expect(plan.insufficientBudget).toBe(false);
    }

    // Credit Health First:
    // After min dues: HDFC 80.75% (₹80,750/₹1L), ICICI 66.5% (₹33,250/₹50k), SBI 19% (₹9,500/₹50k).
    // Step 1: Drop HDFC to 66.5% => ₹14,250; remaining ₹4,250.
    // Step 2: Split ₹4,250 in 2:1 limit ratio => HDFC +₹2,833.33 (283333p), ICICI +₹1,416.67 (141667p).
    // Both cards equalize at ~63.67% rather than dropping ICICI below HDFC.
    const chf = comparison.strategies[STRATEGY_IDS.CREDIT_HEALTH_FIRST];
    const chfHdfc = chf.recommendations.find((r) => r.cardName === 'HDFC');
    const chfIcici = chf.recommendations.find((r) => r.cardName === 'ICICI');
    const chfSbi = chf.recommendations.find((r) => r.cardName === 'SBI');

    expect(chfHdfc.totalDiscretionaryAllocation).toBe(1708333);
    expect(chfIcici.totalDiscretionaryAllocation).toBe(141667);
    expect(chfSbi.totalDiscretionaryAllocation).toBe(0);
    expect(chfHdfc.totalRecommendedRepayment).toBe(2133333);
    expect(chfIcici.totalRecommendedRepayment).toBe(316667);
    expect(chfSbi.totalRecommendedRepayment).toBe(50000);
    expect(chfHdfc.projectedUtilization).toBeCloseTo(63.66667, 4);
    expect(chfIcici.projectedUtilization).toBeCloseTo(63.66666, 4);
    expect(chfSbi.projectedUtilization).toBe(19);
    expect(chf.projectedHighestUtilization).toBeCloseTo(63.66667, 4);
    expect(chf.estimatedMonthlyInterestSavings).toBe(85833);

    // Interest Savings First: all ₹18,500 discretionary goes to HDFC (42% APR).
    const isf = comparison.strategies[STRATEGY_IDS.INTEREST_SAVINGS_FIRST];
    const isfHdfc = isf.recommendations.find((r) => r.cardName === 'HDFC');
    const isfIcici = isf.recommendations.find((r) => r.cardName === 'ICICI');
    const isfSbi = isf.recommendations.find((r) => r.cardName === 'SBI');

    expect(isfHdfc.totalDiscretionaryAllocation).toBe(1850000);
    expect(isfIcici.totalDiscretionaryAllocation).toBe(0);
    expect(isfSbi.totalDiscretionaryAllocation).toBe(0);
    expect(isfHdfc.totalRecommendedRepayment).toBe(2275000);
    expect(isfHdfc.projectedUtilization).toBeCloseTo(62.25, 10);
    expect(isfIcici.projectedUtilization).toBeCloseTo(66.5, 10);
    expect(isfSbi.projectedUtilization).toBe(19);
    expect(isf.projectedHighestUtilization).toBeCloseTo(66.5, 10);
    expect(isf.estimatedMonthlyInterestSavings).toBe(86542);

    // Balanced: ₹9,250 CHF + ₹9,250 ISF — both halves land on HDFC in Rahul's baseline
    // because HDFC has both the largest utilization gap (₹14,250) and the highest APR (42%).
    const bal = comparison.strategies[STRATEGY_IDS.BALANCED];
    const balHdfc = bal.recommendations.find((r) => r.cardName === 'HDFC');
    expect(balHdfc.creditHealthFirstDiscretionaryAllocation).toBe(925000);
    expect(balHdfc.interestSavingsFirstDiscretionaryAllocation).toBe(925000);
    expect(balHdfc.totalRecommendedRepayment).toBe(2275000);
    expect(bal.estimatedMonthlyInterestSavings).toBe(86542);
    expect(balHdfc.explanations.some((e) => e.includes('Credit Health First half'))).toBe(true);
    expect(balHdfc.explanations.some((e) => e.includes('Interest Savings First half'))).toBe(true);
  });

  it('Scenario B: Strategy differentiation (Card A high util vs Card B high APR)', () => {
    const cards = deepFreeze([
      {
        id: 'card-a',
        cardName: 'Card A',
        creditLimit: 5000000, // ₹50,000
        outstandingBalance: 4500000, // ₹45,000 (90%)
        minimumDue: 0,
        overdueAmount: 0,
        annualInterestRate: 30,
        dueDate: '2027-01-10',
      },
      {
        id: 'card-b',
        cardName: 'Card B',
        creditLimit: 10000000, // ₹1,00,000
        outstandingBalance: 4000000, // ₹40,000 (40%)
        minimumDue: 0,
        overdueAmount: 0,
        annualInterestRate: 45,
        dueDate: '2027-01-15',
      },
    ]);
    const budget = 2000000; // ₹20,000

    const comparison = compareRepaymentStrategies({ cards, budget });
    const chf = comparison.strategies[STRATEGY_IDS.CREDIT_HEALTH_FIRST];
    const isf = comparison.strategies[STRATEGY_IDS.INTEREST_SAVINGS_FIRST];
    const bal = comparison.strategies[STRATEGY_IDS.BALANCED];

    for (const plan of [chf, isf, bal]) {
      assertFinancialInvariants(cards, budget, plan);
      expect(plan.projectedTotalOutstanding).toBe(6500000);
      expect(plan.projectedOverallUtilization).toBeCloseTo((65 / 150) * 100, 6);
    }

    expect(chf.recommendations[0].totalRecommendedRepayment).toBe(2000000);
    expect(chf.recommendations[1].totalRecommendedRepayment).toBe(0);
    expect(chf.recommendations[0].projectedUtilization).toBe(50);
    expect(chf.recommendations[1].projectedUtilization).toBe(40);
    expect(chf.projectedHighestUtilization).toBe(50);
    expect(chf.estimatedMonthlyInterestSavings).toBe(50000); // ₹500

    expect(isf.recommendations[0].totalRecommendedRepayment).toBe(0);
    expect(isf.recommendations[1].totalRecommendedRepayment).toBe(2000000);
    expect(isf.recommendations[0].projectedUtilization).toBe(90);
    expect(isf.recommendations[1].projectedUtilization).toBe(20);
    expect(isf.projectedHighestUtilization).toBe(90);
    expect(isf.estimatedMonthlyInterestSavings).toBe(75000); // ₹750

    expect(bal.recommendations[0].totalRecommendedRepayment).toBe(1000000);
    expect(bal.recommendations[1].totalRecommendedRepayment).toBe(1000000);
    expect(bal.recommendations[0].projectedUtilization).toBe(70);
    expect(bal.recommendations[1].projectedUtilization).toBe(30);
    expect(bal.projectedHighestUtilization).toBe(70);
    expect(bal.estimatedMonthlyInterestSavings).toBe(62500); // ₹625
  });

  it('Scenario C: Insufficient budget with overdue obligations', () => {
    const cards = deepFreeze([
      {
        id: 'A',
        cardName: 'Card A',
        creditLimit: 5000000,
        outstandingBalance: 2000000, // ₹20,000
        minimumDue: 500000, // ₹5,000
        overdueAmount: 200000, // ₹2,000 (subset of min due)
        annualInterestRate: 36,
        dueDate: '2026-12-20',
      },
      {
        id: 'B',
        cardName: 'Card B',
        creditLimit: 5000000,
        outstandingBalance: 1500000, // ₹15,000
        minimumDue: 300000, // ₹3,000
        overdueAmount: 100000, // ₹1,000 (subset of min due)
        annualInterestRate: 42,
        dueDate: '2026-12-25',
      },
    ]);
    const budget = 400000; // ₹4,000

    const comparison = compareRepaymentStrategies({
      cards,
      budget,
      evaluationDate: '2026-12-19',
    });

    for (const strategy of REPAYMENT_STRATEGIES) {
      const plan = comparison.strategies[strategy];
      assertFinancialInvariants(cards, budget, plan);

      expect(plan.totalRequiredObligations).toBe(800000);
      expect(plan.totalOverdueObligations).toBe(300000);
      expect(plan.requiredObligationsCovered).toBe(400000);
      expect(plan.requiredPaymentShortfall).toBe(400000);
      expect(plan.insufficientBudget).toBe(true);
      expect(plan.discretionaryBudget).toBe(0);

      const recA = plan.recommendations.find((r) => r.cardId === 'A');
      const recB = plan.recommendations.find((r) => r.cardId === 'B');
      expect(recA.overdueRepaymentAllocation).toBe(200000);
      expect(recA.remainingMinimumRepaymentAllocation).toBe(100000);
      expect(recA.totalRecommendedRepayment).toBe(300000);
      expect(recA.remainingRequiredObligation).toBe(200000);
      expect(recA.reasonCodes).toContain(REASON_CODES.OVERDUE_PAYMENT);
      expect(recA.reasonCodes).toContain(REASON_CODES.MINIMUM_DUE_PAYMENT);
      expect(recA.reasonCodes).toContain(REASON_CODES.UNCOVERED_OBLIGATION);

      expect(recB.overdueRepaymentAllocation).toBe(100000);
      expect(recB.remainingMinimumRepaymentAllocation).toBe(0);
      expect(recB.totalRecommendedRepayment).toBe(100000);
      expect(recB.remainingRequiredObligation).toBe(200000);

      expect(plan.warnings.some((w) => w.toLowerCase().includes('contact'))).toBe(true);
      expect(plan.warnings.some((w) => w.toLowerCase().includes('insufficient'))).toBe(true);
    }
  });
});

describe('Repayment Engine — Validation & Edge Cases', () => {
  it('handles equal utilization with unequal limits proportionally', () => {
    const cards = [
      {
        id: 1,
        cardName: 'Card A',
        creditLimit: 5000000, // ₹50k
        outstandingBalance: 4000000, // ₹40k (80%)
        minimumDue: 0,
        overdueAmount: 0,
        annualInterestRate: 30,
        dueDate: '2027-01-10',
      },
      {
        id: 2,
        cardName: 'Card B',
        creditLimit: 10000000, // ₹1L
        outstandingBalance: 8000000, // ₹80k (80%)
        minimumDue: 0,
        overdueAmount: 0,
        annualInterestRate: 30,
        dueDate: '2027-01-10',
      },
    ];
    const plan = calculateRepaymentPlan({
      cards,
      budget: 1500000, // ₹15k
      strategy: STRATEGY_IDS.CREDIT_HEALTH_FIRST,
    });
    assertFinancialInvariants(cards, 1500000, plan);
    expect(plan.recommendations[0].totalRecommendedRepayment).toBe(500000); // ₹5k
    expect(plan.recommendations[1].totalRecommendedRepayment).toBe(1000000); // ₹10k
    expect(plan.recommendations[0].projectedUtilization).toBe(70);
    expect(plan.recommendations[1].projectedUtilization).toBe(70);
  });

  it('handles progressive balancing across four cards including over-limit balances', () => {
    const cards = [
      { id: 1, cardName: 'C1', creditLimit: 5000000, outstandingBalance: 6000000, minimumDue: 0, overdueAmount: 0, annualInterestRate: 36, dueDate: '2027-01-05' }, // 120%
      { id: 2, cardName: 'C2', creditLimit: 10000000, outstandingBalance: 9000000, minimumDue: 0, overdueAmount: 0, annualInterestRate: 30, dueDate: '2027-01-06' }, // 90%
      { id: 3, cardName: 'C3', creditLimit: 5000000, outstandingBalance: 4000000, minimumDue: 0, overdueAmount: 0, annualInterestRate: 40, dueDate: '2027-01-07' }, // 80%
      { id: 4, cardName: 'C4', creditLimit: 5000000, outstandingBalance: 1000000, minimumDue: 0, overdueAmount: 0, annualInterestRate: 42, dueDate: '2027-01-08' }, // 20%
    ];
    // Drop C1 (120->90): ₹15k; then C1+C2 (90->80): ₹15k; then ₹20k across C1+C2+C3 (limits 50k+100k+50k = 200k => -10% => all 70%!).
    const budget = 5000000; // ₹50k
    const plan = calculateRepaymentPlan({
      cards,
      budget,
      strategy: STRATEGY_IDS.CREDIT_HEALTH_FIRST,
    });
    assertFinancialInvariants(cards, budget, plan);
    expect(plan.recommendations[0].projectedUtilization).toBe(70);
    expect(plan.recommendations[1].projectedUtilization).toBe(70);
    expect(plan.recommendations[2].projectedUtilization).toBe(70);
    expect(plan.recommendations[3].projectedUtilization).toBe(20);
    expect(plan.recommendations[3].totalRecommendedRepayment).toBe(0);
  });

  it('handles zero budget, exact required budget, over-budget, empty list, zero balances, and single card', () => {
    const cards = getRahulBaselineCards();

    const zeroPlan = calculateRepaymentPlan({
      cards,
      budget: 0,
      strategy: STRATEGY_IDS.CREDIT_HEALTH_FIRST,
    });
    assertFinancialInvariants(cards, 0, zeroPlan);
    expect(zeroPlan.insufficientBudget).toBe(true);
    expect(zeroPlan.requiredPaymentShortfall).toBe(650000);

    const exactReq = calculateRepaymentPlan({
      cards,
      budget: 650000,
      strategy: STRATEGY_IDS.INTEREST_SAVINGS_FIRST,
    });
    assertFinancialInvariants(cards, 650000, exactReq);
    expect(exactReq.insufficientBudget).toBe(false);
    expect(exactReq.discretionaryBudget).toBe(0);

    const overBudget = calculateRepaymentPlan({
      cards,
      budget: 20000000,
      strategy: STRATEGY_IDS.BALANCED,
    });
    assertFinancialInvariants(cards, 20000000, overBudget);
    expect(overBudget.projectedTotalOutstanding).toBe(0);
    expect(overBudget.unusedBudget).toBe(7000000);

    const emptyPlan = calculateRepaymentPlan({
      cards: [],
      budget: 100000,
      strategy: STRATEGY_IDS.CREDIT_HEALTH_FIRST,
    });
    assertFinancialInvariants([], 100000, emptyPlan);
    expect(emptyPlan.currentOverallUtilization).toBeNull();
    expect(emptyPlan.currentHighestUtilization).toBeNull();

    const paidOffCards = cards.map((c) => ({
      ...c,
      outstandingBalance: 0,
      minimumDue: 0,
      overdueAmount: 0,
    }));
    const paidOffPlan = calculateRepaymentPlan({
      cards: paidOffCards,
      budget: 500000,
      strategy: STRATEGY_IDS.BALANCED,
    });
    assertFinancialInvariants(paidOffCards, 500000, paidOffPlan);
    expect(paidOffPlan.totalAllocatedRepayment).toBe(0);
    expect(paidOffPlan.recommendations.every((r) => r.reasonCodes.includes(REASON_CODES.NO_ACTION_NEEDED))).toBe(true);

    const singleCard = [cards[0]];
    const singlePlan = calculateRepaymentPlan({
      cards: singleCard,
      budget: 1000000,
      strategy: STRATEGY_IDS.CREDIT_HEALTH_FIRST,
    });
    assertFinancialInvariants(singleCard, 1000000, singlePlan);
    expect(singlePlan.totalAllocatedRepayment).toBe(1000000);
  });

  it('handles odd-paise Balanced split deterministically (CHF receives extra 1 paisa)', () => {
    const cards = [
      { id: 1, cardName: 'HighUtil', creditLimit: 100000, outstandingBalance: 90000, minimumDue: 0, overdueAmount: 0, annualInterestRate: 20, dueDate: '2027-01-10' },
      { id: 2, cardName: 'HighAPR', creditLimit: 100000, outstandingBalance: 20000, minimumDue: 0, overdueAmount: 0, annualInterestRate: 45, dueDate: '2027-01-10' },
    ];
    const plan = calculateRepaymentPlan({
      cards,
      budget: 1001, // odd paise
      strategy: STRATEGY_IDS.BALANCED,
    });
    assertFinancialInvariants(cards, 1001, plan);
    expect(plan.recommendations[0].creditHealthFirstDiscretionaryAllocation).toBe(501);
    expect(plan.recommendations[1].interestSavingsFirstDiscretionaryAllocation).toBe(500);
  });

  it('rolls Interest Savings First over to next highest APR card and breaks ties deterministically', () => {
    const cards = [
      { id: 2, cardName: 'TieLaterDue', creditLimit: 500000, outstandingBalance: 250000, minimumDue: 0, overdueAmount: 0, annualInterestRate: 40, dueDate: '2027-01-20' },
      { id: 1, cardName: 'TieEarlierDue', creditLimit: 500000, outstandingBalance: 250000, minimumDue: 0, overdueAmount: 0, annualInterestRate: 40, dueDate: '2027-01-10' },
      { id: 3, cardName: 'HighestAPR', creditLimit: 500000, outstandingBalance: 100000, minimumDue: 0, overdueAmount: 0, annualInterestRate: 45, dueDate: '2027-01-25' },
    ];
    const plan = calculateRepaymentPlan({
      cards,
      budget: 200000,
      strategy: STRATEGY_IDS.INTEREST_SAVINGS_FIRST,
    });
    assertFinancialInvariants(cards, 200000, plan);
    expect(plan.recommendations.find((r) => r.cardId === 3).totalRecommendedRepayment).toBe(100000);
    expect(plan.recommendations.find((r) => r.cardId === 1).totalRecommendedRepayment).toBe(100000);
    expect(plan.recommendations.find((r) => r.cardId === 2).totalRecommendedRepayment).toBe(0);
  });

  it('discloses past-due minimum obligations without inventing overdue amounts', () => {
    const cards = [
      { id: 1, cardName: 'LateCard', creditLimit: 5000000, outstandingBalance: 2000000, minimumDue: 400000, overdueAmount: 0, annualInterestRate: 36, dueDate: '2026-12-10' },
    ];
    const plan = calculateRepaymentPlan({
      cards,
      budget: 100000,
      strategy: STRATEGY_IDS.CREDIT_HEALTH_FIRST,
      evaluationDate: '2026-12-19',
    });
    assertFinancialInvariants(cards, 100000, plan);
    expect(plan.warnings.some((w) => w.includes('reported overdue amount'))).toBe(true);
    expect(plan.recommendations[0].reasonCodes).toContain(REASON_CODES.PAST_DUE_MINIMUM_WARNING);
    expect(plan.totalOverdueObligations).toBe(0);
  });

  it('handles very large valid monetary amounts quickly without per-paise loops', () => {
    const cards = [
      { id: 1, cardName: 'Corp1', creditLimit: 100000000000, outstandingBalance: 85000000000, minimumDue: 0, overdueAmount: 0, annualInterestRate: 24, dueDate: '2027-01-10' },
      { id: 2, cardName: 'Corp2', creditLimit: 100000000000, outstandingBalance: 45000000000, minimumDue: 0, overdueAmount: 0, annualInterestRate: 36, dueDate: '2027-01-15' },
    ];
    const start = performance.now();
    const comparison = compareRepaymentStrategies({ cards, budget: 60000000000 });
    const elapsedMs = performance.now() - start;

    expect(elapsedMs).toBeLessThan(100);
    for (const strategy of REPAYMENT_STRATEGIES) {
      assertFinancialInvariants(cards, 60000000000, comparison.strategies[strategy]);
    }
    expect(comparison.strategies[STRATEGY_IDS.CREDIT_HEALTH_FIRST].recommendations[0].projectedUtilization).toBe(35);
    expect(comparison.strategies[STRATEGY_IDS.CREDIT_HEALTH_FIRST].recommendations[1].projectedUtilization).toBe(35);
  });

  it('is deterministic and never mutates input objects', () => {
    const cards = deepFreeze(getRahulBaselineCards());
    const first = compareRepaymentStrategies({ cards, budget: 2500000, evaluationDate: '2026-12-19' });
    const second = compareRepaymentStrategies({ cards, budget: 2500000, evaluationDate: '2026-12-19' });
    expect(first).toEqual(second);
  });

  it('rejects all malformed, invalid, duplicate, archived, and unsafe inputs with ValidationError', () => {
    const validCard = getRahulBaselineCards()[0];
    const expectBad = (input) => {
      expect(() => calculateRepaymentPlan(input)).toThrow(ValidationError);
    };

    expectBad({ cards: null, budget: 1000, strategy: STRATEGY_IDS.BALANCED });
    expectBad({ cards: [validCard], budget: -1, strategy: STRATEGY_IDS.BALANCED });
    expectBad({ cards: [validCard], budget: 100.5, strategy: STRATEGY_IDS.BALANCED });
    expectBad({ cards: [validCard], budget: '1000', strategy: STRATEGY_IDS.BALANCED });
    expectBad({ cards: [validCard], budget: Number.NaN, strategy: STRATEGY_IDS.BALANCED });
    expectBad({ cards: [validCard], budget: Number.POSITIVE_INFINITY, strategy: STRATEGY_IDS.BALANCED });
    expectBad({ cards: [validCard], budget: 1000, strategy: 'unknown_strategy' });
    expectBad({ cards: [validCard], budget: 1000, strategy: STRATEGY_IDS.BALANCED, evaluationDate: '2026-02-30' });
    expectBad({ cards: [{ ...validCard, creditLimit: 0 }], budget: 1000, strategy: STRATEGY_IDS.BALANCED });
    expectBad({ cards: [{ ...validCard, outstandingBalance: -1 }], budget: 1000, strategy: STRATEGY_IDS.BALANCED });
    expectBad({ cards: [{ ...validCard, minimumDue: validCard.outstandingBalance + 1 }], budget: 1000, strategy: STRATEGY_IDS.BALANCED });
    expectBad({ cards: [{ ...validCard, overdueAmount: validCard.minimumDue + 1 }], budget: 1000, strategy: STRATEGY_IDS.BALANCED });
    expectBad({ cards: [{ ...validCard, annualInterestRate: 101 }], budget: 1000, strategy: STRATEGY_IDS.BALANCED });
    expectBad({ cards: [{ ...validCard, annualInterestRate: -5 }], budget: 1000, strategy: STRATEGY_IDS.BALANCED });
    expectBad({ cards: [{ ...validCard, annualInterestRate: Number.NaN }], budget: 1000, strategy: STRATEGY_IDS.BALANCED });
    expectBad({ cards: [{ ...validCard, dueDate: '2026-13-01' }], budget: 1000, strategy: STRATEGY_IDS.BALANCED });
    expectBad({ cards: [{ ...validCard, isArchived: true }], budget: 1000, strategy: STRATEGY_IDS.BALANCED });
    expectBad({ cards: [{ ...validCard, isArchived: 1 }], budget: 1000, strategy: STRATEGY_IDS.BALANCED });
    expectBad({ cards: [validCard, { ...validCard }], budget: 1000, strategy: STRATEGY_IDS.BALANCED });

    // Unsafe aggregate sum overflow
    expectBad({
      cards: [
        { ...validCard, id: 1, creditLimit: Number.MAX_SAFE_INTEGER },
        { ...validCard, id: 2, creditLimit: 100 },
      ],
      budget: 1000,
      strategy: STRATEGY_IDS.BALANCED,
    });
  });
});

describe('Independent Optimality & Seeded Randomized Invariants', () => {
  it('matches exhaustive brute-force minimax utilization on small integer-paise portfolios', () => {
    const rand = createMulberry32(20261221);

    for (let trial = 0; trial < 40; trial += 1) {
      const cardCount = 2 + Math.floor(rand() * 2); // 2 or 3 cards
      const cards = [];
      let totalBal = 0;
      for (let i = 0; i < cardCount; i += 1) {
        const creditLimit = 5 + Math.floor(rand() * 20);
        const outstandingBalance = Math.floor(rand() * (creditLimit + 5));
        totalBal += outstandingBalance;
        cards.push({
          id: i + 1,
          cardName: `C${i + 1}`,
          creditLimit,
          outstandingBalance,
          minimumDue: 0,
          overdueAmount: 0,
          annualInterestRate: 30,
          dueDate: `2027-01-0${i + 1}`,
        });
      }

      const budget = Math.min(totalBal, Math.floor(rand() * 18));
      const plan = calculateRepaymentPlan({
        cards,
        budget,
        strategy: STRATEGY_IDS.CREDIT_HEALTH_FIRST,
      });
      assertFinancialInvariants(cards, budget, plan);

      // Brute-force search for true global minimum max-utilization (exact BigInt)
      let bestMaxBal = 1n;
      let bestMaxLim = 0n; // sentinel infinity

      function search(idx, remaining, chosen) {
        if (idx === cards.length - 1) {
          if (remaining > cards[idx].outstandingBalance) return;
          chosen[idx] = remaining;

          let maxBal = cards[0].outstandingBalance - chosen[0];
          let maxLim = cards[0].creditLimit;
          for (let j = 1; j < cards.length; j += 1) {
            const b = cards[j].outstandingBalance - chosen[j];
            const l = cards[j].creditLimit;
            if (compareUtilizationExact(b, l, maxBal, maxLim) > 0) {
              maxBal = b;
              maxLim = l;
            }
          }

          if (bestMaxLim === 0n || compareUtilizationExact(maxBal, maxLim, bestMaxBal, bestMaxLim) < 0) {
            bestMaxBal = BigInt(maxBal);
            bestMaxLim = BigInt(maxLim);
          }
          return;
        }

        const upper = Math.min(remaining, cards[idx].outstandingBalance);
        for (let pay = 0; pay <= upper; pay += 1) {
          chosen[idx] = pay;
          search(idx + 1, remaining - pay, chosen);
        }
      }

      search(0, budget, new Array(cards.length).fill(0));

      let engineMaxBal = plan.recommendations[0].projectedOutstanding;
      let engineMaxLim = plan.recommendations[0].creditLimit;
      for (let j = 1; j < plan.recommendations.length; j += 1) {
        const b = plan.recommendations[j].projectedOutstanding;
        const l = plan.recommendations[j].creditLimit;
        if (compareUtilizationExact(b, l, engineMaxBal, engineMaxLim) > 0) {
          engineMaxBal = b;
          engineMaxLim = l;
        }
      }

      expect(compareUtilizationExact(engineMaxBal, engineMaxLim, bestMaxBal, bestMaxLim)).toBe(0);
    }
  });

  it('satisfies all financial invariants across 600+ deterministic randomized cases', () => {
    const rand = createMulberry32(19122026);
    let casesExecuted = 0;

    for (let i = 0; i < 220; i += 1) {
      const cardCount = Math.floor(rand() * 7); // 0..6 cards
      const cards = [];
      let totalOutstanding = 0;

      for (let j = 0; j < cardCount; j += 1) {
        const creditLimit = 10000 + Math.floor(rand() * 50000000);
        const allowOverLimit = rand() < 0.15;
        const maxBalance = allowOverLimit ? Math.floor(creditLimit * 1.3) : creditLimit;
        const outstandingBalance = rand() < 0.1 ? 0 : Math.floor(rand() * (maxBalance + 1));
        const minimumDue =
          outstandingBalance === 0
            ? 0
            : rand() < 0.15
              ? 0
              : Math.floor(rand() * (outstandingBalance + 1));
        const overdueAmount =
          minimumDue === 0
            ? 0
            : rand() < 0.35
              ? Math.floor(rand() * (minimumDue + 1))
              : 0;
        const apr = Math.round(rand() * 6000) / 100; // 0..60%
        const day = 1 + Math.floor(rand() * 28);
        const dueDate = `2027-01-${String(day).padStart(2, '0')}`;

        totalOutstanding += outstandingBalance;
        cards.push({
          id: j + 1,
          cardName: `Card-${j + 1}`,
          creditLimit,
          outstandingBalance,
          minimumDue,
          overdueAmount,
          annualInterestRate: apr,
          dueDate,
        });
      }

      const frozenCards = deepFreeze(cards);
      const budgetRoll = rand();
      const budget =
        budgetRoll < 0.1
          ? 0
          : budgetRoll < 0.85
            ? Math.floor(rand() * (totalOutstanding + 1))
            : totalOutstanding + Math.floor(rand() * 5000000);

      const comparison = compareRepaymentStrategies({
        cards: frozenCards,
        budget,
        evaluationDate: '2026-12-19',
      });

      const overallUtils = [];
      for (const strategy of REPAYMENT_STRATEGIES) {
        const plan = comparison.strategies[strategy];
        assertFinancialInvariants(frozenCards, budget, plan);
        overallUtils.push(plan.projectedOverallUtilization);
        casesExecuted += 1;
      }

      // All strategies must yield identical overall projected utilization for the same budget.
      expect(overallUtils[0]).toBe(overallUtils[1]);
      expect(overallUtils[1]).toBe(overallUtils[2]);
    }

    expect(casesExecuted).toBe(660);
  });
});
