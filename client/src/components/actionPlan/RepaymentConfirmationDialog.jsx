import { Info } from 'lucide-react';
import { formatPaiseToINR } from '../../utils/formatters.js';
import { Button } from '../ui/Button.jsx';
import { Modal } from '../ui/Modal.jsx';

export function RepaymentConfirmationDialog({
  open,
  action,
  loading = false,
  error = null,
  onClose,
  onConfirm,
}) {
  if (!action) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Confirm your repayment"
      description={`Have you already paid ${formatPaiseToINR(action.recommendedAmount)} towards your ${action.cardName} credit card outside CreditPath?`}
      maxWidth="max-w-md"
      disableClose={loading}
    >
      <div className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-control border border-status-infoBorder bg-status-infoBg px-3.5 py-3 text-xs leading-5 text-status-infoText">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Confirming will update your recorded outstanding balance and repayment progress.
            CreditPath does not transfer money or verify the payment with your bank.
          </span>
        </div>

        <dl className="grid grid-cols-2 gap-3 rounded-control border border-line bg-canvas p-3 text-xs">
          <div>
            <dt className="text-ink-muted">Card</dt>
            <dd className="mt-0.5 font-semibold text-ink">{action.cardName}</dd>
          </div>
          <div>
            <dt className="text-ink-muted">Amount to record</dt>
            <dd className="cp-tabular mt-0.5 font-semibold text-forest">
              {formatPaiseToINR(action.recommendedAmount)}
            </dd>
          </div>
        </dl>

        {error && (
          <div
            role="alert"
            className="rounded-control border border-status-errorBorder bg-status-errorBg px-3.5 py-2.5 text-xs text-status-errorText"
          >
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button variant="primary" onClick={onConfirm} loading={loading}>
            Confirm repayment
          </Button>
        </div>
      </div>
    </Modal>
  );
}
