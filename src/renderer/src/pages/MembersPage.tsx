import { useMemo, useState } from 'react'
import { MapPin, Network, Pencil, Plus, Search, Trash2, Users, X } from 'lucide-react'
import { getGenerationLabel, type GenerationMap } from '@shared/generations'
import { comparePersonsByBirth, getFounder } from '@shared/relations'
import type { FamilyBookDocument, Gender } from '@shared/types'
import { Avatar } from '@renderer/components/Avatar'
import {
  formatLifeSpan,
  genderShortLabel,
  getRegionLabel,
  searchableText,
} from '@renderer/lib/format'

interface MembersPageProps {
  document: FamilyBookDocument
  generations: GenerationMap
  onAddPerson: () => void
  onEditPerson: (personId: string) => void
  onDeletePerson: (personId: string) => void
  onViewInTree: (personId: string) => void
}

type GenderFilter = 'all' | Gender

const GENDER_FILTERS: ReadonlyArray<{ value: GenderFilter; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'male', label: '男' },
  { value: 'female', label: '女' },
  { value: 'unknown', label: '不详' },
]

export function MembersPage({
  document,
  generations,
  onAddPerson,
  onEditPerson,
  onDeletePerson,
  onViewInTree,
}: MembersPageProps) {
  const [query, setQuery] = useState('')
  const [generationFilter, setGenerationFilter] = useState('')
  const [genderFilter, setGenderFilter] = useState<GenderFilter>('all')

  const founder = getFounder(document)
  const founderId = document.meta.founderId

  const availableGenerations = useMemo(() => {
    const values = new Set(Array.from(generations.values()))
    return [...values].sort((a, b) => a - b)
  }, [generations])

  const orderedPersons = useMemo(
    () =>
      [...document.persons].sort((a, b) => {
        const generationDiff = (generations.get(a.id) ?? 1) - (generations.get(b.id) ?? 1)
        if (generationDiff !== 0) return generationDiff
        return comparePersonsByBirth(a, b)
      }),
    [document.persons, generations],
  )

  const filteredPersons = useMemo(() => {
    const term = query.trim().toLocaleLowerCase('zh-CN')
    return orderedPersons.filter((person) => {
      if (term && !searchableText(person).includes(term)) return false
      if (generationFilter && (generations.get(person.id) ?? 1) !== Number(generationFilter)) {
        return false
      }
      if (genderFilter !== 'all' && person.gender !== genderFilter) return false
      return true
    })
  }, [genderFilter, generationFilter, generations, orderedPersons, query])

  const hasActiveFilters = Boolean(query.trim() || generationFilter || genderFilter !== 'all')
  const clearFilters = (): void => {
    setQuery('')
    setGenerationFilter('')
    setGenderFilter('all')
  }

  const subtitle =
    document.persons.length === 0
      ? '尚未录入成员。'
      : [
          `${document.persons.length} 位成员`,
          founder ? `以 ${founder.name} 为始祖` : null,
          '按世次与出生时间排列',
        ]
          .filter((part): part is string => Boolean(part))
          .join(' · ')

  return (
    <div className="members-page">
      <header className="page-header">
        <div className="page-header__copy">
          <p className="eyebrow">MEMBERS · 成员名录</p>
          <h1 className="page-title">成员名录</h1>
          <p className="page-subtitle">{subtitle}</p>
        </div>
        <div className="page-header__actions">
          <div className="search search--members">
            <Search size={16} strokeWidth={1.8} className="search__icon" aria-hidden="true" />
            <input
              className="search__input"
              type="search"
              aria-label="搜索成员名录"
              placeholder="搜索姓名、字号、地点或职业"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <button
            type="button"
            className="btn btn--primary"
            onClick={onAddPerson}
            data-testid="add-member-button"
          >
            <Plus size={17} strokeWidth={2} />
            添加成员
          </button>
        </div>
      </header>

      <section className="members-card" aria-label="成员名录列表">
        <div className="members-toolbar">
          <label className="filter-field">
            <span className="filter-field__label">世次</span>
            <select
              aria-label="按世次筛选"
              value={generationFilter}
              onChange={(event) => setGenerationFilter(event.target.value)}
            >
              <option value="">全部世次</option>
              {availableGenerations.map((generation) => (
                <option key={generation} value={generation}>
                  {getGenerationLabel(generation)}
                </option>
              ))}
            </select>
          </label>

          <div className="filter-chips" role="group" aria-label="按性别筛选">
            {GENDER_FILTERS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`filter-chip${genderFilter === option.value ? ' is-active' : ''}`}
                aria-pressed={genderFilter === option.value}
                onClick={() => setGenderFilter(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="members-toolbar__spacer" />

          {hasActiveFilters && (
            <button
              type="button"
              className="text-button members-toolbar__clear"
              onClick={clearFilters}
            >
              <X size={13} strokeWidth={2} />
              清除筛选
            </button>
          )}
          <span className="members-toolbar__count" role="status">
            显示 {filteredPersons.length} / {document.persons.length} 位
          </span>
        </div>

        {document.persons.length === 0 ? (
          <div className="empty-state empty-state--table">
            <div className="empty-state__mark" aria-hidden="true">
              <Users size={28} strokeWidth={1.5} />
            </div>
            <h2 className="empty-state__title">名录尚空</h2>
            <p className="empty-state__text">添加第一位成员，开始建立家族成员名录。</p>
            <button type="button" className="btn btn--primary" onClick={onAddPerson}>
              <Plus size={17} strokeWidth={2} />
              添加第一位成员
            </button>
          </div>
        ) : filteredPersons.length === 0 ? (
          <div className="empty-state empty-state--table">
            <div className="empty-state__mark" aria-hidden="true">
              <Search size={26} strokeWidth={1.5} />
            </div>
            <h2 className="empty-state__title">没有找到符合条件的成员</h2>
            <p className="empty-state__text">尝试更换关键词，或清除当前的世次与性别筛选。</p>
            <button type="button" className="btn btn--secondary" onClick={clearFilters}>
              清除筛选
            </button>
          </div>
        ) : (
          <div className="members-table-wrap">
            <table className="members-table">
              <caption className="sr-only">家族成员名录</caption>
              <thead>
                <tr>
                  <th scope="col">人物</th>
                  <th scope="col">世次</th>
                  <th scope="col">生卒</th>
                  <th scope="col">地域</th>
                  <th scope="col">职业</th>
                  <th scope="col" className="members-table__actions-head">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredPersons.map((person) => (
                  <tr key={person.id} data-testid="member-row">
                    <td>
                      <div className="member-cell">
                        <Avatar person={person} size="sm" />
                        <div className="member-cell__text">
                          <div className="member-cell__name-line">
                            <span className="member-cell__name">{person.name}</span>
                            {person.id === founderId && <span className="mini-seal">始祖</span>}
                          </div>
                          <span className="member-cell__sub">
                            {person.courtesyName
                              ? `字 ${person.courtesyName} · ${genderShortLabel(person.gender)}`
                              : genderShortLabel(person.gender)}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="pill pill--generation">
                        {getGenerationLabel(generations.get(person.id) ?? 1)}
                      </span>
                    </td>
                    <td className="members-table__life">{formatLifeSpan(person)}</td>
                    <td>
                      <div className="place-cell">
                        <MapPin size={14} strokeWidth={1.7} aria-hidden="true" />
                        <span>{getRegionLabel(person)}</span>
                      </div>
                    </td>
                    <td className="members-table__occupation">{person.occupation || '—'}</td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="icon-button icon-button--table"
                          title="在世系图中查看"
                          aria-label={`在世系图中查看 ${person.name}`}
                          onClick={() => onViewInTree(person.id)}
                        >
                          <Network size={16} strokeWidth={1.7} />
                        </button>
                        <button
                          type="button"
                          className="icon-button icon-button--table"
                          title="编辑档案"
                          aria-label={`编辑 ${person.name}`}
                          onClick={() => onEditPerson(person.id)}
                        >
                          <Pencil size={15} strokeWidth={1.7} />
                        </button>
                        <button
                          type="button"
                          className="icon-button icon-button--table icon-button--danger"
                          title="移出族谱"
                          aria-label={`移出 ${person.name}`}
                          onClick={() => onDeletePerson(person.id)}
                        >
                          <Trash2 size={15} strokeWidth={1.7} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
