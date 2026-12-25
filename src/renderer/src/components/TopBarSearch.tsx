import { useEffect, useMemo, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { getGenerationLabel, type GenerationMap } from '@shared/generations'
import type { Person } from '@shared/types'
import { formatLifeSpan, searchableText } from '@renderer/lib/format'
import { Avatar } from './Avatar'

interface TopBarSearchProps {
  mode: 'tree' | 'members'
  value: string
  onChange: (value: string) => void
  persons: Person[]
  generations: GenerationMap
  onChoosePerson: (personId: string) => void
}

export function TopBarSearch({
  mode,
  value,
  onChange,
  persons,
  generations,
  onChoosePerson,
}: TopBarSearchProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const isTree = mode === 'tree'
  const hasQuery = value.trim().length > 0

  const results = useMemo(() => {
    if (!isTree || !hasQuery) return []
    const term = value.trim().toLocaleLowerCase('zh-CN')
    return persons
      .filter((person) => searchableText(person).includes(term))
      .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
      .slice(0, 8)
  }, [hasQuery, isTree, persons, value])

  useEffect(() => {
    if (!isTree || !open) return
    const handlePointerDown = (event: PointerEvent): void => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [isTree, open])

  const showPopover = isTree && open && hasQuery

  const choose = (personId: string): void => {
    setOpen(false)
    onChoosePerson(personId)
  }

  return (
    <div className="topbar-search" ref={containerRef}>
      <Search size={15} strokeWidth={1.8} className="topbar-search__icon" aria-hidden="true" />
      <input
        className="topbar-search__input"
        type="search"
        role={isTree ? 'combobox' : 'searchbox'}
        aria-label={isTree ? '搜索族谱成员' : '筛选成员名录'}
        aria-expanded={isTree ? showPopover : undefined}
        aria-controls={isTree ? 'topbar-search-results' : undefined}
        aria-autocomplete={isTree ? 'list' : undefined}
        placeholder={isTree ? '搜索成员，快速定位…' : '搜索姓名、字号、地点或职业'}
        value={value}
        onChange={(event) => {
          onChange(event.target.value)
          if (isTree) setOpen(true)
        }}
        onFocus={() => {
          if (isTree && hasQuery) setOpen(true)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setOpen(false)
          } else if (event.key === 'Enter' && showPopover && results[0]) {
            event.preventDefault()
            choose(results[0].id)
          }
        }}
        onBlur={(event) => {
          if (!containerRef.current?.contains(event.relatedTarget as Node | null)) setOpen(false)
        }}
      />

      {showPopover && (
        <div
          className="topbar-search__popover"
          id="topbar-search-results"
          role="listbox"
          aria-label="搜索结果"
        >
          {results.length === 0 ? (
            <div className="topbar-search__empty">没有找到匹配的成员</div>
          ) : (
            results.map((person) => (
              <button
                key={person.id}
                type="button"
                className="topbar-result"
                role="option"
                aria-selected={false}
                tabIndex={-1}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(person.id)}
              >
                <Avatar person={person} size="xs" />
                <span className="topbar-result__body">
                  <span className="topbar-result__name">{person.name}</span>
                  <span className="topbar-result__meta">
                    {getGenerationLabel(generations.get(person.id) ?? 1)} · {formatLifeSpan(person)}
                  </span>
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}
