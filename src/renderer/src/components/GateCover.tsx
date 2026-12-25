import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowRight, ChevronDown, Settings } from 'lucide-react'
import type { FamilyBookSummary } from '@shared/types'
import { FamilyMenuList } from './FamilyMenuList'

interface GateCoverProps {
  familyName: string
  books: FamilyBookSummary[]
  activeBookId: string
  onSwitchBook: (bookId: string) => Promise<void>
  onOpenSettings: () => void
  onEnter: () => void
}

export function GateCover({
  familyName,
  books,
  activeBookId,
  onSwitchBook,
  onOpenSettings,
  onEnter,
}: GateCoverProps) {
  const [opening, setOpening] = useState(false)
  const [plaqueMenuOpen, setPlaqueMenuOpen] = useState(false)
  const timerRef = useRef<number | null>(null)
  const plaqueAnchorRef = useRef<HTMLDivElement>(null)

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    },
    [],
  )

  useEffect(() => {
    if (!plaqueMenuOpen) return
    const handlePointerDown = (event: PointerEvent): void => {
      if (!plaqueAnchorRef.current?.contains(event.target as Node)) setPlaqueMenuOpen(false)
    }
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setPlaqueMenuOpen(false)
    }
    const handleResize = (): void => setPlaqueMenuOpen(false)

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    window.addEventListener('resize', handleResize)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('resize', handleResize)
    }
  }, [plaqueMenuOpen])

  const handleOpen = useCallback(() => {
    setPlaqueMenuOpen(false)
    if (opening) return
    setOpening(true)
    const prefersReducedMotion =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    timerRef.current = window.setTimeout(onEnter, prefersReducedMotion ? 200 : 1150)
  }, [onEnter, opening])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Enter' || event.repeat || plaqueMenuOpen) return
      if (event.target instanceof HTMLElement && event.target.closest('button')) return
      if (document.querySelector('dialog[open]')) return
      event.preventDefault()
      handleOpen()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleOpen, plaqueMenuOpen])

  const nameLength = Array.from(familyName).length
  const nameClassName = nameLength > 9 ? ' is-very-long' : nameLength > 6 ? ' is-long' : ''

  return (
    <section
      className={`gate-cover${opening ? ' is-opening' : ''}`}
      aria-label={`${familyName}首页`}
    >
      <h1 className="sr-only">{familyName}</h1>

      <div className="gate-chrome" data-platform={window.familyApi.platform}>
        <div className="gate-chrome__brand" aria-hidden="true">
          <span className="seal-mark seal-mark--tiny">谱</span>
          <span className="gate-chrome__app">宗谱</span>
        </div>
        <div className="gate-chrome__actions">
          <p className="gate-chrome__hint">
            轻推门环，或按 <kbd>Enter</kbd> 进入
          </p>
          <button
            type="button"
            className="gate-enter"
            onClick={handleOpen}
            disabled={opening}
            autoFocus
            data-testid="gate-enter-button"
          >
            <span>推门入谱</span>
            <ArrowRight size={14} strokeWidth={1.8} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="gate-chrome__settings"
            onClick={onOpenSettings}
            disabled={opening}
            title="添加或管理族系"
            aria-label="族系设置"
            data-testid="gate-settings-button"
          >
            <Settings size={15} strokeWidth={1.8} aria-hidden="true" />
            族系设置
          </button>
        </div>
      </div>

      <div className="gate-cover__mist" aria-hidden="true" />

      <div className="gate-showcase">
        <div className="gate-halo" aria-hidden="true" />
        <div className="gate-scene">
          <div className="gate-roof" aria-hidden="true">
            <svg
              viewBox="0 0 760 150"
              preserveAspectRatio="none"
              role="presentation"
              focusable="false"
            >
              <defs>
                <linearGradient id="gate-roof-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#334f42" />
                  <stop offset="0.48" stopColor="#182c24" />
                  <stop offset="1" stopColor="#0a1511" />
                </linearGradient>
                <linearGradient id="gate-roof-ridge" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0" stopColor="#6f8d7c" stopOpacity="0.15" />
                  <stop offset="0.5" stopColor="#d8b982" stopOpacity="0.7" />
                  <stop offset="1" stopColor="#6f8d7c" stopOpacity="0.15" />
                </linearGradient>
              </defs>

              <path
                d="M 230 18 C 315 6 445 6 530 18 C 606 26 678 51 741 87 C 752 92 750 103 738 107 C 648 139 526 145 380 145 C 234 145 112 139 22 107 C 10 103 8 92 19 87 C 82 51 154 26 230 18 Z"
                fill="url(#gate-roof-fill)"
              />
              <path
                d="M 232 19 C 316 7 444 7 528 19"
                fill="none"
                stroke="url(#gate-roof-ridge)"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <path
                d="M 224 18 C 312 4 448 4 536 18"
                fill="none"
                stroke="#365346"
                strokeWidth="8"
                strokeLinecap="round"
              />
              <path
                d="M 226 16.5 C 312 3.5 448 3.5 534 16.5"
                fill="none"
                stroke="#d6b77f"
                strokeOpacity="0.48"
                strokeWidth="1.1"
                strokeLinecap="round"
              />
              <path
                d="M 232 17 C 222 10 216 15 218 23"
                fill="none"
                stroke="#375447"
                strokeWidth="4"
                strokeLinecap="round"
              />
              <path
                d="M 528 17 C 538 10 544 15 542 23"
                fill="none"
                stroke="#375447"
                strokeWidth="4"
                strokeLinecap="round"
              />

              <g fill="none" stroke="#547364" strokeOpacity="0.38" strokeWidth="1.3">
                <path d="M 282 19 C 242 44 201 77 158 134" />
                <path d="M 318 17 C 292 47 257 88 238 140" />
                <path d="M 352 16 C 342 49 326 94 318 143" />
                <path d="M 380 15 L 380 145" />
                <g transform="translate(760 0) scale(-1 1)">
                  <path d="M 282 19 C 242 44 201 77 158 134" />
                  <path d="M 318 17 C 292 47 257 88 238 140" />
                  <path d="M 352 16 C 342 49 326 94 318 143" />
                </g>
              </g>

              <g fill="#c2a065" fillOpacity="0.28">
                <circle cx="62" cy="113" r="2.3" />
                <circle cx="120" cy="123" r="2.3" />
                <circle cx="196" cy="132" r="2.3" />
                <circle cx="278" cy="138" r="2.3" />
                <circle cx="380" cy="140" r="2.3" />
                <circle cx="482" cy="138" r="2.3" />
                <circle cx="564" cy="132" r="2.3" />
                <circle cx="640" cy="123" r="2.3" />
                <circle cx="698" cy="113" r="2.3" />
              </g>

              <path
                d="M 23 106 C 116 137 235 144 380 144 C 525 144 644 137 737 106"
                fill="none"
                stroke="#000"
                strokeOpacity="0.35"
                strokeWidth="5"
              />
              <path
                d="M 30 103 C 125 133 241 140 380 140 C 519 140 635 133 730 103"
                fill="none"
                stroke="#547364"
                strokeOpacity="0.33"
                strokeWidth="1.4"
              />
              <path
                d="M 19 88 C 10 86 6 93 12 102 C 15 106 20 108 25 108"
                fill="none"
                stroke="#2c463a"
                strokeWidth="4"
                strokeLinecap="round"
              />
              <path
                d="M 741 88 C 750 86 754 93 748 102 C 745 106 740 108 735 108"
                fill="none"
                stroke="#2c463a"
                strokeWidth="4"
                strokeLinecap="round"
              />
            </svg>
          </div>

          <div className="gate-ground" aria-hidden="true" />

          <div className="gate-pillar gate-pillar--left">
            <span className="gate-pillar__text">{'木有本\u3000水有源'}</span>
          </div>
          <div className="gate-pillar gate-pillar--right">
            <span className="gate-pillar__text">{'家有谱\u3000世有序'}</span>
          </div>

          <div className="gate-doorway">
            <div className="gate-doorway__light" aria-hidden="true" />
            <div className="gate-doors">
              <button
                type="button"
                className="gate-door gate-door--left"
                onClick={handleOpen}
                disabled={opening}
                aria-label="推开左扇门，进入宗谱"
                data-testid="gate-door-left"
              >
                <span className="gate-door__panel" aria-hidden="true" />
                <span className="gate-knocker" aria-hidden="true">
                  <span className="gate-knocker__base" />
                  <span className="gate-knocker__ring" />
                </span>
              </button>
              <button
                type="button"
                className="gate-door gate-door--right"
                onClick={handleOpen}
                disabled={opening}
                aria-label="推开右扇门，进入宗谱"
                data-testid="gate-door-right"
              >
                <span className="gate-door__panel" aria-hidden="true" />
                <span className="gate-knocker" aria-hidden="true">
                  <span className="gate-knocker__base" />
                  <span className="gate-knocker__ring" />
                </span>
              </button>
            </div>
          </div>

          <div className="gate-beam" aria-hidden="true" />
          <div className="gate-threshold" aria-hidden="true" />
          <div className="gate-step gate-step--one" aria-hidden="true" />
          <div className="gate-step gate-step--two" aria-hidden="true" />

          <div className="gate-plaque-anchor" ref={plaqueAnchorRef}>
            <button
              type="button"
              className={`gate-plaque${plaqueMenuOpen ? ' is-open' : ''}`}
              aria-haspopup="menu"
              aria-expanded={plaqueMenuOpen}
              aria-label={`切换族系，当前：${familyName}`}
              title="点击匾额切换族系"
              onClick={() => setPlaqueMenuOpen((current) => !current)}
              disabled={opening}
              data-testid="gate-plaque-switcher"
            >
              <span className="gate-plaque__pin gate-plaque__pin--left" aria-hidden="true" />
              <span className="gate-plaque__pin gate-plaque__pin--right" aria-hidden="true" />
              <span className="gate-plaque__content">
                <span className={`gate-plaque__name${nameClassName}`}>{familyName}</span>
                <ChevronDown
                  size={16}
                  strokeWidth={2}
                  className="gate-plaque__chevron"
                  aria-hidden="true"
                />
              </span>
            </button>

            {plaqueMenuOpen && (
              <div className="family-menu family-menu--plaque" role="menu" aria-label="切换族系">
                <FamilyMenuList
                  books={books}
                  activeBookId={activeBookId}
                  onSwitchBook={onSwitchBook}
                  onOpenSettings={onOpenSettings}
                  onClose={() => setPlaqueMenuOpen(false)}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
