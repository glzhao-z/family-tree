import { useMemo } from 'react'
import { Pencil, Trash2, UserRound, X } from 'lucide-react'
import { formatPartialDate } from '@shared/dates'
import { getGenerationLabel, type GenerationMap } from '@shared/generations'
import {
  getChildrenEntries,
  getParentEntries,
  getSpousePersons,
  type ParentEntry,
} from '@shared/relations'
import type { FamilyBookDocument, ParentRole, Person } from '@shared/types'
import { genderLabel, lifeStatusLabel, parentRoleLabel } from '@renderer/lib/format'
import { Avatar } from './Avatar'

interface PersonDetailProps {
  document: FamilyBookDocument
  generations: GenerationMap
  personId: string | null
  onSelectRelated: (personId: string) => void
  onEdit: (personId: string) => void
  onDelete: (personId: string) => void
  onClose: () => void
}

const PARENT_ROLE_ORDER: ParentRole[] = ['father', 'mother', 'parent']

function relationChips(
  entries: Array<{ person: Person }>,
  onSelectRelated: (personId: string) => void,
) {
  return entries.map(({ person }) => (
    <button
      key={person.id}
      type="button"
      className="relation-chip"
      onClick={() => onSelectRelated(person.id)}
      title={`查看 ${person.name}`}
    >
      <Avatar person={person} size="xs" />
      <span>{person.name}</span>
    </button>
  ))
}

export function PersonDetail({
  document,
  generations,
  personId,
  onSelectRelated,
  onEdit,
  onDelete,
  onClose,
}: PersonDetailProps) {
  const person = useMemo(
    () => (personId ? document.persons.find((item) => item.id === personId) : undefined),
    [document.persons, personId],
  )

  const parentEntries = useMemo(
    () => (person ? getParentEntries(document, person.id) : []),
    [document, person],
  )
  const spousePersons = useMemo(
    () => (person ? getSpousePersons(document, person.id) : []),
    [document, person],
  )
  const children = useMemo(
    () => (person ? getChildrenEntries(document, person.id) : []),
    [document, person],
  )

  if (!person) {
    return (
      <aside className="detail-panel detail-panel--empty" aria-label="人物档案">
        <div className="detail-panel__top">
          <span className="detail-panel__eyebrow">人物档案</span>
        </div>
        <div className="detail-placeholder">
          <div className="detail-placeholder__mark" aria-hidden="true">
            <UserRound size={26} strokeWidth={1.5} />
          </div>
          <p className="detail-placeholder__title">选择一位家人</p>
          <p className="detail-placeholder__text">
            点击世系图中的人物，查看其生平与亲属关系；也可以在成员名录中按姓名查找。
          </p>
        </div>
      </aside>
    )
  }

  const isFounder = document.meta.founderId === person.id
  const generation = generations.get(person.id) ?? 1
  const parentGroups = PARENT_ROLE_ORDER.map((role) => ({
    role,
    entries: parentEntries.filter((entry) => entry.role === role) as ParentEntry[],
  })).filter((group) => group.entries.length > 0)

  const facts: Array<{ label: string; value: string }> = []
  if (person.ancestralHome) facts.push({ label: '祖籍', value: person.ancestralHome })
  if (person.residence) facts.push({ label: '居住', value: person.residence })
  if (person.occupation) facts.push({ label: '职业', value: person.occupation })
  if (person.aliases && person.aliases.length > 0) {
    facts.push({ label: '别名', value: person.aliases.join('、') })
  }

  const hasRelations = parentGroups.length > 0 || spousePersons.length > 0 || children.length > 0
  const birthText = formatPartialDate(person.birth)
  const deathText = formatPartialDate(person.death)

  return (
    <aside className="detail-panel" aria-label={`${person.name}的人物档案`}>
      <div className="detail-panel__top">
        <span className="detail-panel__eyebrow">人物档案</span>
        <button type="button" className="icon-button" onClick={onClose} aria-label="关闭人物档案">
          <X size={18} strokeWidth={1.8} />
        </button>
      </div>

      <div className="profile">
        <Avatar person={person} size="lg" />
        <div className="profile__identity">
          <div className="profile__name-row">
            <h2 className="profile__name">{person.name}</h2>
            {isFounder && <span className="seal-pill">始祖</span>}
          </div>
          {person.courtesyName && <p className="profile__courtesy">字 {person.courtesyName}</p>}
          <div className="chip-row">
            <span className="pill pill--generation">{getGenerationLabel(generation)}</span>
            <span className="pill">{genderLabel(person.gender)}</span>
            <span className={`pill pill--life pill--life-${person.lifeStatus}`}>
              {lifeStatusLabel(person.lifeStatus)}
            </span>
          </div>
        </div>
      </div>

      <div className="detail-actions">
        <button
          type="button"
          className="btn btn--secondary btn--small"
          onClick={() => onEdit(person.id)}
        >
          <Pencil size={14} strokeWidth={1.8} />
          编辑档案
        </button>
      </div>

      <section className="detail-section">
        <div className="detail-section__title">生平</div>
        <div className="life-card">
          <div className="life-row">
            <span className="life-badge">生</span>
            <div className="life-row__body">
              <span className="life-row__label">出生</span>
              <span className="life-row__value">{birthText || '日期未记录'}</span>
              {person.birthPlace && <span className="life-row__place">{person.birthPlace}</span>}
            </div>
          </div>
          {(person.death || person.lifeStatus === 'deceased') && (
            <div className="life-row">
              <span className="life-badge life-badge--end">卒</span>
              <div className="life-row__body">
                <span className="life-row__label">逝世</span>
                <span className="life-row__value">{deathText || '日期未记录'}</span>
              </div>
            </div>
          )}
        </div>
      </section>

      {person.biography && (
        <section className="detail-section">
          <div className="detail-section__title">小传</div>
          <p className="biography">{person.biography}</p>
        </section>
      )}

      {facts.length > 0 && (
        <section className="detail-section">
          <div className="detail-section__title">档案</div>
          <dl className="facts">
            {facts.map((fact) => (
              <div className="fact" key={fact.label}>
                <dt>{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <section className="detail-section">
        <div className="detail-section__title">亲属关系</div>
        {hasRelations ? (
          <div className="relations">
            {parentGroups.map((group) => (
              <div className="relation-row" key={group.role}>
                <span className="relation-row__label">{parentRoleLabel(group.role)}</span>
                <div className="relation-row__chips">
                  {relationChips(group.entries, onSelectRelated)}
                </div>
              </div>
            ))}
            {spousePersons.length > 0 && (
              <div className="relation-row">
                <span className="relation-row__label">配偶</span>
                <div className="relation-row__chips">
                  {relationChips(
                    spousePersons.map((spouse) => ({ person: spouse })),
                    onSelectRelated,
                  )}
                </div>
              </div>
            )}
            {children.length > 0 && (
              <div className="relation-row">
                <span className="relation-row__label">子女</span>
                <div className="relation-row__chips">
                  {relationChips(
                    children.map((entry) => ({ person: entry.person })),
                    onSelectRelated,
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          <p className="detail-empty">尚未记录亲属关系。</p>
        )}
      </section>

      <div className="detail-footer">
        <button
          type="button"
          className="text-button text-button--danger"
          onClick={() => onDelete(person.id)}
        >
          <Trash2 size={14} strokeWidth={1.8} />
          移出族谱
        </button>
      </div>
    </aside>
  )
}
