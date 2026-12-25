import { useEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { FamilyBookSummary } from '@shared/types'
import { FamilyMenuList } from './FamilyMenuList'

interface FamilySwitcherProps {
  books: FamilyBookSummary[]
  activeBookId: string
  onSwitchBook: (bookId: string) => Promise<void>
  onOpenSettings: () => void
}

export function FamilySwitcher({
  books,
  activeBookId,
  onSwitchBook,
  onOpenSettings,
}: FamilySwitcherProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return

    const handlePointerDown = (event: PointerEvent): void => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const activeName = books.find((book) => book.id === activeBookId)?.name ?? '未命名族系'

  return (
    <div className="topbar-family" ref={containerRef}>
      <button
        ref={triggerRef}
        type="button"
        className={`topbar-family__trigger${open ? ' is-open' : ''}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`切换族系，当前：${activeName}`}
        title="切换族系"
        onClick={() => setOpen((current) => !current)}
        data-testid="family-switcher-button"
      >
        <span className="topbar-family__name">{activeName}</span>
        <ChevronDown
          size={14}
          strokeWidth={1.9}
          className="topbar-family__chevron"
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="family-menu family-menu--topbar" role="menu" aria-label="切换族系">
          <FamilyMenuList
            books={books}
            activeBookId={activeBookId}
            onSwitchBook={onSwitchBook}
            onOpenSettings={onOpenSettings}
            onClose={() => setOpen(false)}
          />
        </div>
      )}
    </div>
  )
}
