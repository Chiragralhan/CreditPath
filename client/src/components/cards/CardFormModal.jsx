import { AlertTriangle, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { validateCardForm } from '../../utils/cardValidation.js';
import { paiseToRupeeInput } from '../../utils/formatters.js';
import { Button } from '../ui/Button.jsx';
import { Modal } from '../ui/Modal.jsx';

function getInitialValues(card) {
  if (!card) {
    return {
      cardName: '',
      creditLimit: '',
      outstandingBalance: '',
      minimumDue: '0',
      overdueAmount: '0',
      annualInterestRate: '',
      dueDate: '',
    };
  }

  return {
    cardName: card.cardName ?? '',
    creditLimit: paiseToRupeeInput(card.creditLimit),
    outstandingBalance: paiseToRupeeInput(card.outstandingBalance),
    minimumDue: paiseToRupeeInput(card.minimumDue),
    overdueAmount: paiseToRupeeInput(card.overdueAmount),
    annualInterestRate: String(card.annualInterestRate ?? ''),
    dueDate: card.dueDate ?? '',
  };
}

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

const INPUT_CLASSES =
  'h-10 w-full rounded-control border border-line-strong bg-surface px-3 text-sm text-ink placeholder:text-ink-muted/70 transition-colors focus:border-action focus:outline-none focus:ring-2 focus:ring-action/20';

export function CardFormModal({
  open,
  mode = 'create',
  card = null,
  hasActivePendingPlan = false,
  onClose,
  onSubmit,
}) {
  const [values, setValues] = useState(() => getInitialValues(card));
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setValues(getInitialValues(card));
      setFieldErrors({});
      setSubmitError(null);
      setSubmitting(false);
    }
  }, [open, card]);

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

    const validation = validateCardForm(values);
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
      setSubmitError(detailText || error.message || 'Could not save credit card details.');
    } finally {
      setSubmitting(false);
    }
  }

  const isEdit = mode === 'edit';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? `Edit ${card?.cardName ?? 'credit card'}` : 'Add credit card'}
      description="Enter your card details in Indian rupees (₹)."
      maxWidth="max-w-xl"
      disableClose={submitting}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-control border border-status-infoBorder bg-status-infoBg px-3.5 py-2.5 text-xs leading-5 text-status-infoText">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Never enter full card numbers, CVVs, PAN numbers, OTPs, or banking passwords.
          </span>
        </div>

        {hasActivePendingPlan && (
          <div className="flex items-start gap-2.5 rounded-control border border-status-warningBorder bg-status-warningBg px-3.5 py-2.5 text-xs leading-5 text-status-warningText">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Saving changes to financial details will mark pending recommendations in your active repayment plan as stale.
            </span>
          </div>
        )}

        {submitError && (
          <div
            role="alert"
            className="rounded-control border border-status-errorBorder bg-status-errorBg px-3.5 py-3 text-xs leading-5 text-status-errorText"
          >
            {submitError}
          </div>
        )}

        <Field
          id="card-name"
          label="Card name"
          hint="Use a short label such as HDFC, ICICI, or Axis."
          error={fieldErrors.cardName}
        >
          <input
            id="card-name"
            type="text"
            autoFocus
            value={values.cardName}
            onChange={handleChange('cardName')}
            placeholder="e.g., Axis Bank"
            className={INPUT_CLASSES}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id="credit-limit"
            label="Credit limit (₹)"
            error={fieldErrors.creditLimit}
          >
            <input
              id="credit-limit"
              type="text"
              inputMode="decimal"
              value={values.creditLimit}
              onChange={handleChange('creditLimit')}
              placeholder="e.g., 50000"
              className={`${INPUT_CLASSES} cp-tabular`}
            />
          </Field>

          <Field
            id="outstanding-balance"
            label="Outstanding balance (₹)"
            hint="May exceed limit if over-limit."
            error={fieldErrors.outstandingBalance}
          >
            <input
              id="outstanding-balance"
              type="text"
              inputMode="decimal"
              value={values.outstandingBalance}
              onChange={handleChange('outstandingBalance')}
              placeholder="e.g., 25000"
              className={`${INPUT_CLASSES} cp-tabular`}
            />
          </Field>

          <Field
            id="minimum-due"
            label="Minimum due (₹)"
            hint="Total required payment (includes overdue)."
            error={fieldErrors.minimumDue}
          >
            <input
              id="minimum-due"
              type="text"
              inputMode="decimal"
              value={values.minimumDue}
              onChange={handleChange('minimumDue')}
              placeholder="0"
              className={`${INPUT_CLASSES} cp-tabular`}
            />
          </Field>

          <Field
            id="overdue-amount"
            label="Overdue amount (₹)"
            hint="Subset of minimum due (never double-counted)."
            error={fieldErrors.overdueAmount}
          >
            <input
              id="overdue-amount"
              type="text"
              inputMode="decimal"
              value={values.overdueAmount}
              onChange={handleChange('overdueAmount')}
              placeholder="0"
              className={`${INPUT_CLASSES} cp-tabular`}
            />
          </Field>

          <Field
            id="annual-interest-rate"
            label="Annual interest rate (% APR)"
            hint="Between 0% and 100%."
            error={fieldErrors.annualInterestRate}
          >
            <input
              id="annual-interest-rate"
              type="text"
              inputMode="decimal"
              value={values.annualInterestRate}
              onChange={handleChange('annualInterestRate')}
              placeholder="e.g., 36"
              className={`${INPUT_CLASSES} cp-tabular`}
            />
          </Field>

          <Field
            id="due-date"
            label="Payment due date"
            error={fieldErrors.dueDate}
          >
            <input
              id="due-date"
              type="date"
              value={values.dueDate}
              onChange={handleChange('dueDate')}
              className={`${INPUT_CLASSES} cp-tabular`}
            />
          </Field>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-line pt-4">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={submitting}>
            {isEdit ? 'Save changes' : 'Add card'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
