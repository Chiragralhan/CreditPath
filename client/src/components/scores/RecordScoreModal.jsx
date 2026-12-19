import { ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  getTodayUtcIso,
  SCORE_MAX,
  SCORE_MIN,
  SUPPORTED_BUREAUS,
  validateScoreForm,
} from '../../utils/creditScoreUtils.js';
import { Button } from '../ui/Button.jsx';
import { Modal } from '../ui/Modal.jsx';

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

export function RecordScoreModal({
  open,
  defaultBureau = 'CIBIL',
  maxDateIso = getTodayUtcIso(),
  onClose,
  onSubmit,
}) {
  const [values, setValues] = useState({
    bureau: defaultBureau,
    score: '',
    recordedDate: maxDateIso,
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setValues({
        bureau: defaultBureau,
        score: '',
        recordedDate: maxDateIso,
      });
      setFieldErrors({});
      setSubmitError(null);
      setSubmitting(false);
    }
  }, [open, defaultBureau, maxDateIso]);

  function handleChange(field) {
    return (event) => {
      const next = event.target.value;
      setValues((prev) => ({ ...prev, [field]: next }));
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

    const validation = validateScoreForm(values, maxDateIso);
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
      setSubmitError(detailText || error.message || 'Could not record this credit score.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Record your latest credit score"
      description="Enter a credit score you have already obtained from your credit bureau or another legitimate credit score provider."
      maxWidth="max-w-md"
      disableClose={submitting}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-control border border-status-infoBorder bg-status-infoBg px-3.5 py-2.5 text-xs leading-5 text-status-infoText">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            CreditPath records the score you enter. It does not fetch or verify your credit report.
            Never enter PAN numbers, Aadhaar numbers, OTPs, or bureau passwords.
          </span>
        </div>

        {submitError && (
          <div
            role="alert"
            className="rounded-control border border-status-errorBorder bg-status-errorBg px-3.5 py-2.5 text-xs leading-5 text-status-errorText"
          >
            {submitError}
          </div>
        )}

        <Field id="score-bureau" label="Credit bureau" error={fieldErrors.bureau}>
          <select
            id="score-bureau"
            value={values.bureau}
            onChange={handleChange('bureau')}
            className={INPUT_CLASSES}
          >
            {SUPPORTED_BUREAUS.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </Field>

        <Field
          id="score-value"
          label={`Credit score (${SCORE_MIN}–${SCORE_MAX})`}
          hint="Whole number only. Do not enter decimals."
          error={fieldErrors.score}
        >
          <input
            id="score-value"
            type="text"
            inputMode="numeric"
            autoFocus
            value={values.score}
            onChange={handleChange('score')}
            placeholder="e.g., 695"
            className={`${INPUT_CLASSES} cp-tabular`}
          />
        </Field>

        <Field
          id="score-date"
          label="Observation date"
          hint="Duplicate entries for the same bureau and date are rejected."
          error={fieldErrors.recordedDate}
        >
          <input
            id="score-date"
            type="date"
            max={maxDateIso}
            value={values.recordedDate}
            onChange={handleChange('recordedDate')}
            className={`${INPUT_CLASSES} cp-tabular`}
          />
        </Field>

        <div className="flex items-center justify-end gap-2.5 border-t border-line pt-4">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={submitting}>
            Save score
          </Button>
        </div>
      </form>
    </Modal>
  );
}
