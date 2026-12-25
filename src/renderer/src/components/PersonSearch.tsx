import { useEffect, useMemo, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import { getGenerationLabel, type GenerationMap } from '@shared/generations'
import type { Person } from '@shared/types'
import { formatLifeSpan, searchableText } from '@renderer/lib/format'
import { Avatar } from './Avatar'

interface PersonSearchProps {
  persons: Person[]
  generations: GenerationMap
  onChoose: (personId: string) => void
}

export function PersonSearch({ persons, generations, onChoose }: PersonSearchProps) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const results = useMemo(() => {
    const term = query.trim().toLocaleLowerCase('zh-CN')
    if (!term) return []
    return persons
      .filter((person) => searchableText(person).includes(term))
      .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
      .slice(0, 8)
  }, [persons, query])

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: PointerEvent): void => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [open])

  const choose = (personId: string): void => {
    setOpen(false)
    setQuery('')
    onChoose(personId)
  }

  const hasQuery = query.trim().length > 0

  return (
    <div className="search" ref={containerRef}>
      <Search size={16} strokeWidth={1.8} className="search__icon" aria-hidden="true" />
      <input
        className="search__input"
        type="text"
        role="combobox"
        aria-label="搜索族谱成员"
        aria-expanded={open && hasQuery}
        aria-controls="person-search-results"
        aria-autocomplete="list"
        placeholder="搜索成员…"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value)
          setOpen(true)
        }}
        onFocus={() => {
          if (hasQuery) setOpen(true)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setOpen(false)
          } else if (event.key === 'Enter' && open && results[0]) {
            event.preventDefault()
            choose(results[0].id)
          }
        }}
      />

      {open && hasQuery && (
        <div
          className="search__popover"
          id="person-search-results"
          role="listbox"
          aria-label="搜索结果"
        >
          {results.length === 0 ? (
            <div className="search__empty">没有找到匹配的成员</div>
          ) : (
            results.map((person) => (
              <button
                key={person.id}
                type="button"
                className="search-result"
                role="option"
                aria-selected={false}
                tabIndex={-1}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(person.id)}
              >
                <Avatar person={person} size="xs" />
                <span className="search-result__body">
                  <span className="search-result__name">{person.name}</span>
                  <span className="search-result__meta">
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
