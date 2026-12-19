import { ValidationError } from '../utils/errors.js';

const MAX_LOAN_TENURE_MONTHS = 480;
const MAX_LOAN_ANNUAL_RATE = 100;

function validateLoanRate(value, fieldName, errors) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > MAX_LOAN_ANNUAL_RATE) {
    errors.push(`${fieldName} must be a finite number between 0 and ${MAX_LOAN_ANNUAL_RATE}.`);
  }
}

/**
 * Computes a single hypothetical loan repayment summary using the standard EMI formula:
 *   EMI = P * r * (1 + r)^n / ((1 + r)^n - 1)
 * For zero-interest loans (r = 0):
 *   EMI = P / n
 *
 * Rounding policy:
 * Monthly EMI is rounded once to the nearest integer paise (Math.round).
 * totalRepayment = monthlyEmi * tenureMonths and totalInterest = totalRepayment - principal
 * so the displayed summary reconciles cleanly (no hidden residual mismatch).
 *
 * Pure function — no DB or network calls.
 */
export function calculateLoanScenario({ principal, tenureMonths, annualInterestRate }) {
  const errors = [];

  if (!Number.isSafeInteger(principal) || principal <= 0) {
    errors.push('principal must be a strictly positive safe integer in paise.');
  }
  if (!Number.isSafeInteger(tenureMonths) || tenureMonths <= 0 || tenureMonths > MAX_LOAN_TENURE_MONTHS) {
    errors.push(`tenureMonths must be an integer between 1 and ${MAX_LOAN_TENURE_MONTHS}.`);
  }
  validateLoanRate(annualInterestRate, 'annualInterestRate', errors);

  if (errors.length > 0) {
    throw new ValidationError(`Invalid loan calculation input: ${errors[0]}`, errors);
  }

  let monthlyEmiExact;
  if (annualInterestRate === 0) {
    monthlyEmiExact = principal / tenureMonths;
  } else {
    const monthlyRate = annualInterestRate / 1200;
    const growthFactor = Math.pow(1 + monthlyRate, tenureMonths);
    const denominator = growthFactor - 1;
    if (!Number.isFinite(growthFactor) || denominator <= 0) {
      throw new ValidationError('Loan parameters overflow numeric precision.');
    }
    monthlyEmiExact = (principal * monthlyRate * growthFactor) / denominator;
  }

  const monthlyEmi = Math.round(monthlyEmiExact);
  const totalRepayment = monthlyEmi * tenureMonths;
  const totalInterest = totalRepayment - principal;

  if (
    !Number.isSafeInteger(monthlyEmi) ||
    !Number.isSafeInteger(totalRepayment) ||
    !Number.isSafeInteger(totalInterest)
  ) {
    throw new ValidationError('Calculated loan amounts exceed JavaScript safe integer limits.');
  }

  return {
    principal,
    tenureMonths,
    annualInterestRate,
    monthlyEmi,
    totalRepayment,
    totalInterest: Math.max(0, totalInterest),
  };
}

/**
 * Compares two hypothetical annual interest rates for the same principal and tenure.
 * Never links a specific credit score or utilization level to a guaranteed loan rate.
 */
export function simulateLoanComparison(input = {}) {
  const { principal, tenureMonths, firstAnnualInterestRate, secondAnnualInterestRate } = input;
  const errors = [];

  if (!Number.isSafeInteger(principal) || principal <= 0) {
    errors.push('principal must be a strictly positive safe integer in paise.');
  }
  if (!Number.isSafeInteger(tenureMonths) || tenureMonths <= 0 || tenureMonths > MAX_LOAN_TENURE_MONTHS) {
    errors.push(`tenureMonths must be an integer between 1 and ${MAX_LOAN_TENURE_MONTHS}.`);
  }
  validateLoanRate(firstAnnualInterestRate, 'firstAnnualInterestRate', errors);
  validateLoanRate(secondAnnualInterestRate, 'secondAnnualInterestRate', errors);

  if (errors.length > 0) {
    throw new ValidationError(`Invalid loan simulation input: ${errors[0]}`, errors);
  }

  const firstScenario = calculateLoanScenario({
    principal,
    tenureMonths,
    annualInterestRate: firstAnnualInterestRate,
  });
  const secondScenario = calculateLoanScenario({
    principal,
    tenureMonths,
    annualInterestRate: secondAnnualInterestRate,
  });

  const monthlyEmiDifference = firstScenario.monthlyEmi - secondScenario.monthlyEmi;
  const totalRepaymentDifference = firstScenario.totalRepayment - secondScenario.totalRepayment;
  const totalInterestDifference = firstScenario.totalInterest - secondScenario.totalInterest;

  return {
    currency: 'INR',
    monetaryUnit: 'paise',
    isHypothetical: true,
    principal,
    tenureMonths,
    roundingPolicy:
      'Monthly EMI is rounded to the nearest integer paisa; totalRepayment = monthlyEmi × tenureMonths; totalInterest = totalRepayment - principal.',
    firstScenario,
    secondScenario,
    difference: {
      monthlyEmiDifference,
      totalRepaymentDifference,
      totalInterestDifference,
      estimatedInterestSavingsAtLowerRate: Math.abs(totalInterestDifference),
    },
    disclosures: [
      'Results are hypothetical estimates using the standard reducing-balance EMI formula (or principal / tenure for 0% interest).',
      'CreditPath does not map credit scores or utilization ratios to guaranteed interest rates or loan approvals.',
      'Actual lender offers depend on underwriting policies, income, existing obligations, fees, and market interest rates.',
    ],
  };
}
