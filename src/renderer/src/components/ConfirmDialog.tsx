import { useEffect, useRef, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { toErrorMessage } from '@renderer/lib/api'

interface ConfirmDialogProps {
  title: string
  description: string
  note?: string
  confirmLabel: string
  onConfirm: () => Promise<void>
  onClose: () => void
}

export function ConfirmDialog({
  title,
  description,
  note,
  confirmLabel,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (!dialog.open) dialog.showModal()
    return () => {
      if (dialog.open) dialog.close()
    }
  }, [])

  const handleClose = (): void => {
    if (!submitting) onClose()
  }

  const handleConfirm = async (): Promise<void> => {
    if (submitting) return
    setSubmitting(true)
    setError(null)
    try {
      await onConfirm()
      onClose()
    } catch (cause) {
      setError(toErrorMessage(cause))
      setSubmitting(false)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="modal modal--confirm"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-description"
      onCancel={(event) => {
        event.preventDefault()
        handleClose()
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) handleClose()
      }}
    >
      <div className="confirm-dialog">
        <div className="confirm-dialog__icon" aria-hidden="true">
          <Trash2 size={22} strokeWidth={1.8} />
        </div>
        <p className="confirm-dialog__eyebrow">移出成员</p>
        <h2 id="confirm-dialog-title" className="confirm-dialog__title">
          {title}
        </h2>
        <p id="confirm-dialog-description" className="confirm-dialog__description">
          {description}
        </p>
        {note && <p className="confirm-dialog__note">{note}</p>}
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <div className="confirm-dialog__actions">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={handleClose}
            disabled={submitting}
            autoFocus
          >
            取消
          </button>
          <button
            type="button"
            className="btn btn--danger"
            onClick={() => void handleConfirm()}
            disabled={submitting}
            data-testid="confirm-delete-button"
          >
            {submitting ? '正在移出…' : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  )
}
