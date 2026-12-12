import { Modal } from './Modal'

type ConfirmModalProps = {
  open: boolean
  title: string
  description: string
  confirmLabel: string
  busy?: boolean
  danger?: boolean
  onConfirm: () => void
  onClose: () => void
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel,
  busy = false,
  danger = true,
  onConfirm,
  onClose,
}: ConfirmModalProps) {
  return (
    <Modal open={open} onClose={onClose} title={title} eyebrow="Confirmation">
      <p className="text-sm leading-6 text-zinc-300">{description}</p>
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button type="button" disabled={busy} onClick={onClose} className="btn-secondary text-xs">
          Keep it
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onConfirm}
          className={
            danger
              ? 'rounded-full bg-red-500 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-red-400 disabled:opacity-50'
              : 'btn-primary text-xs'
          }
        >
          {busy ? 'Processing...' : confirmLabel}
        </button>
      </div>
    </Modal>
  )
}
