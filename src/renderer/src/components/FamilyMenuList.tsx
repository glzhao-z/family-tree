import { useState } from 'react'
import { Check, Settings } from 'lucide-react'
import type { FamilyBookSummary } from '@shared/types'
import { toErrorMessage } from '@renderer/lib/api'

interface FamilyMenuListProps {
  books: FamilyBookSummary[]
  activeBookId: string
  onSwitchBook: (bookId: string) => Promise<void>
  onOpenSettings: () => void
  onClose: () => void
}

export function FamilyMenuList({
  books,
  activeBookId,
  onSwitchBook,
  onOpenSettings,
  onClose,
}: FamilyMenuListProps) {
  const [switchingId, setSwitchingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const handleChoose = async (book: FamilyBookSummary): Promise<void> => {
    if (switchingId) return
    if (book.id === activeBookId) {
      onClose()
      return
    }

    setSwitchingId(book.id)
    setError(null)
    try {
      await onSwitchBook(book.id)
      onClose()
    } catch (cause) {
      setError(toErrorMessage(cause))
      setSwitchingId(null)
    }
  }

  return (
    <div className="family-menu__content">
      <div className="family-menu__scroll">
        <p className="family-menu__heading">切换族系</p>
        <div className="family-menu__list">
          {books.map((book) => {
            const isActive = book.id === activeBookId
            const isSwitching = switchingId === book.id
            return (
              <button
                key={book.id}
                type="button"
                role="menuitemradio"
                aria-checked={isActive}
                className={`family-menu__item${isActive ? ' is-active' : ''}`}
                disabled={Boolean(switchingId)}
                onClick={() => void handleChoose(book)}
                data-testid={`family-option-${book.id}`}
              >
                <span className="family-menu__item-main">
                  <span className="family-menu__name">{book.name}</span>
                  <span className="family-menu__meta">
                    {book.memberCount > 0 ? `${book.memberCount} 位成员` : '尚无成员'}
                  </span>
                </span>
                {isSwitching ? (
                  <span className="family-menu__busy">切换中…</span>
                ) : isActive ? (
                  <span className="family-menu__current">
                    <Check size={13} strokeWidth={2.2} aria-hidden="true" />
                    当前
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>
        {error && (
          <p className="family-menu__error" role="alert">
            {error}
          </p>
        )}
      </div>
      <div className="family-menu__footer">
        <button
          type="button"
          role="menuitem"
          className="family-menu__manage"
          disabled={Boolean(switchingId)}
          onClick={() => {
            onClose()
            onOpenSettings()
          }}
          data-testid="family-menu-manage"
        >
          <Settings size={14} strokeWidth={1.8} aria-hidden="true" />
          管理族系
        </button>
      </div>
    </div>
  )
}
