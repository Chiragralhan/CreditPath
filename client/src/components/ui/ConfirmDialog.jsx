import { AlertTriangle } from 'lucide-react';
import { Button } from './Button.jsx';
import { Modal } from './Modal.jsx';

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  note,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  confirmVariant = 'dangerSolid',
  loading = false,
  error = null,
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      maxWidth="max-w-md"
      disableClose={loading}
    >
      <div className="space-y-4">
        {note && (
          <div className="flex items-start gap-2.5 rounded-control border border-status-warningBorder bg-status-warningBg px-3.5 py-3 text-xs leading-5 text-status-warningText">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{note}</span>
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="rounded-control border border-status-errorBorder bg-status-errorBg px-3.5 py-3 text-xs leading-5 text-status-errorText"
          >
            {error}
          </div>
        )}
        <div className="flex items-center justify-end gap-2.5 pt-1">
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button variant={confirmVariant} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
