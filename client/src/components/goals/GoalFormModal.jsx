import { useEffect, useState } from 'react';
import { paiseToRupeeInput } from '../../utils/formatters.js';
import { GOAL_TYPE_OPTIONS, validateGoalForm } from '../../utils/goalsProgressUtils.js';
import { Button } from '../ui/Button.jsx';
import { Modal } from '../ui/Modal.jsx';

function getInitialValues(goal) {
  if (!goal) {
    return {
      goalType: 'car_loan',
      targetLoanAmount: '',
      targetDate: '',
      targetUtilization: '30',
      loanTenureMonths: '60',
    };
  }
  return {
    goalType: goal.goalType ?? 'car_loan',
    targetLoanAmount: paiseToRupeeInput(goal.targetLoanAmount),
    targetDate: goal.targetDate ?? '',
    targetUtilization: String(goal.targetUtilization ?? 30),
    loanTenureMonths: String(goal.loanTenureMonths ?? 60),
  };
}

const INPUT_CLASSES =
  'h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-sm text-ink transition-colors focus:border-action focus:outline-none focus:ring-2 focus:ring-action/20';

function Field({ id, label, hint, error, children }) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-xs font-medium text-ink">
        {label}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-[11px] font-medium text-status-errorText">
          {error}
        </p>
      ) : (
        hint && <p className="text-[11px] text-ink-muted">{hint}</p>
      )}
    </div>
  );
}

export function GoalFormModal({ open, mode = 'edit', goal = null, onClose, onSubmit }) {
  const [values, setValues] = useState(() => getInitialValues(goal));
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setValues(getInitialValues(goal));
      setFieldErrors({});
      setSubmitError(null);
      setSubmitting(false);
    }
  }, [open, goal]);

  function handleChange(field) {
    return (event) => {
      const nextValue = event.target.value;
      setValues((prev) => ({ ...prev, [field]: nextValue }));
      if (fieldErrors[field]) {
        setFieldErrors((prev) => {
          const copy = { ...prev };
          delete copy[field];
          return copy;
        });
      }
      if (submitError) setSubmitError(null);
    };
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    const validation = validateGoalForm(values);
    if (!validation.valid) {
      setFieldErrors(validation.fieldErrors);
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    try {
      await onSubmit(validation.payload);
    } catch (error) {
      const detailText =
        Array.isArray(error.details) && error.details.length > 1
          ? error.details.join(' ')
          : null;
      setSubmitError(detailText || error.message || 'Could not save borrowing goal.');
    } finally {
      setSubmitting(false);
    }
  }

  const isEdit = mode === 'edit';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit borrowing goal' : 'Create borrowing goal'}
      description="Set a personal planning target for an upcoming borrowing decision."
      maxWidth="max-w-lg"
      disableClose={submitting}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {submitError && (
          <div
            role="alert"
            className="rounded-control border border-status-errorBorder bg-status-errorBg px-3.5 py-2.5 text-xs text-status-errorText"
          >
            {submitError}
          </div>
        )}

        <Field id="goal-type" label="Loan type" error={fieldErrors.goalType}>
          <select
            id="goal-type"
            value={values.goalType}
            onChange={handleChange('goalType')}
            className={INPUT_CLASSES}
          >
            {GOAL_TYPE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id="target-loan-amount"
            label="Target loan amount (₹)"
            error={fieldErrors.targetLoanAmount}
          >
            <input
              id="target-loan-amount"
              type="text"
              inputMode="decimal"
              value={values.targetLoanAmount}
              onChange={handleChange('targetLoanAmount')}
              placeholder="e.g., 1000000"
              className={`${INPUT_CLASSES} cp-tabular`}
            />
          </Field>

          <Field
            id="loan-tenure-months"
            label="Loan tenure (months)"
            hint="Between 1 and 480 months."
            error={fieldErrors.loanTenureMonths}
          >
            <input
              id="loan-tenure-months"
              type="number"
              min="1"
              max="480"
              step="1"
              value={values.loanTenureMonths}
              onChange={handleChange('loanTenureMonths')}
              className={`${INPUT_CLASSES} cp-tabular`}
            />
          </Field>

          <Field
            id="target-utilization"
            label="Target utilization (%)"
            hint="Personal planning target, not a guaranteed scoring threshold."
            error={fieldErrors.targetUtilization}
          >
            <input
              id="target-utilization"
              type="number"
              min="1"
              max="100"
              step="0.5"
              value={values.targetUtilization}
              onChange={handleChange('targetUtilization')}
              className={`${INPUT_CLASSES} cp-tabular`}
            />
          </Field>

          <Field
            id="target-date"
            label="Intended application date"
            hint="Your planned date, not an approved application date."
            error={fieldErrors.targetDate}
          >
            <input
              id="target-date"
              type="date"
              value={values.targetDate}
              onChange={handleChange('targetDate')}
              className={`${INPUT_CLASSES} cp-tabular`}
            />
          </Field>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-line pt-4">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={submitting}>
            {isEdit ? 'Save goal' : 'Create goal'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
