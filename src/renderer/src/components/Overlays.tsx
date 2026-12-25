import { useState } from 'react'
import { AlertTriangle, CheckCircle2, CircleAlert, FolderOpen, RefreshCw } from 'lucide-react'
import { toErrorMessage } from '@renderer/lib/api'

export function LoadingScreen() {
  return (
    <div className="splash" role="status" aria-live="polite" aria-label="正在载入族谱">
      <div className="splash__glow" aria-hidden="true" />
      <div className="splash__center">
        <div className="splash__seal" aria-hidden="true">
          谱
        </div>
        <p className="splash__eyebrow">ZONGPU · FAMILY ARCHIVE</p>
        <p className="splash__label">正在整理谱牒…</p>
      </div>
    </div>
  )
}

interface FatalScreenProps {
  message: string
  onRetry: () => void
  onOpenFolder: () => Promise<void>
}

export function FatalScreen({ message, onRetry, onOpenFolder }: FatalScreenProps) {
  const [opening, setOpening] = useState(false)
  const [openError, setOpenError] = useState<string | null>(null)

  const handleOpenFolder = async (): Promise<void> => {
    setOpening(true)
    setOpenError(null)
    try {
      await onOpenFolder()
    } catch (error) {
      setOpenError(toErrorMessage(error))
    } finally {
      setOpening(false)
    }
  }

  return (
    <div className="fatal-screen">
      <section className="fatal-card" role="alert">
        <div className="fatal-card__seal" aria-hidden="true">
          谱
        </div>
        <div className="fatal-card__icon" aria-hidden="true">
          <AlertTriangle size={22} strokeWidth={1.8} />
        </div>
        <p className="fatal-card__eyebrow">数据未能载入</p>
        <h1 className="fatal-card__title">无法打开本机族谱数据</h1>
        <p className="fatal-card__message">{message}</p>
        <p className="fatal-card__hint">
          原始数据文件不会被自动覆盖。修复文件或移走损坏文件后，点击“重新载入”。
        </p>
        {openError && (
          <div className="form-error" role="alert">
            {openError}
          </div>
        )}
        <div className="fatal-card__actions">
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => void handleOpenFolder()}
            disabled={opening}
          >
            <FolderOpen size={17} strokeWidth={1.8} />
            {opening ? '正在打开…' : '打开数据文件夹'}
          </button>
          <button type="button" className="btn btn--secondary" onClick={onRetry}>
            <RefreshCw size={16} strokeWidth={1.8} />
            重新载入
          </button>
        </div>
      </section>
    </div>
  )
}

export interface ToastMessage {
  id: number
  tone: 'success' | 'error'
  message: string
}

interface ToastViewportProps {
  messages: ToastMessage[]
}

export function ToastViewport({ messages }: ToastViewportProps) {
  if (messages.length === 0) return null

  return (
    <div className="toast-viewport" aria-live="polite" aria-atomic="false">
      {messages.map((toast) => (
        <div key={toast.id} className={`toast toast--${toast.tone}`} role="status">
          {toast.tone === 'success' ? (
            <CheckCircle2 size={17} strokeWidth={1.8} aria-hidden="true" />
          ) : (
            <CircleAlert size={17} strokeWidth={1.8} aria-hidden="true" />
          )}
          <span>{toast.message}</span>
        </div>
      ))}
    </div>
  )
}
