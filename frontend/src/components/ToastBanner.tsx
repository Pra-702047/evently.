import { AlertCircle, Check, X } from 'lucide-react'

type ToastBannerProps = {
  notice: string
  error: string
  onDismissNotice: () => void
  onDismissError: () => void
}

export function ToastBanner({ notice, error, onDismissNotice, onDismissError }: ToastBannerProps) {
  return (
    <div className="space-y-3">
      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-accent/25 bg-accent/10 px-4 py-3 text-sm text-accent"
        >
          <span className="flex items-center gap-2">
            <Check size={16} />
            {notice}
          </span>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={onDismissNotice}
            className="rounded-lg p-1 hover:bg-accent/15"
          >
            <X size={15} />
          </button>
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-red-500/25 bg-red-500/10 px-4 py-3 text-sm text-red-300"
        >
          <span className="flex items-center gap-2">
            <AlertCircle size={16} />
            {error}
          </span>
          <button
            type="button"
            aria-label="Dismiss error"
            onClick={onDismissError}
            className="rounded-lg p-1 hover:bg-red-500/15"
          >
            <X size={15} />
          </button>
        </div>
      )}
    </div>
  )
}
