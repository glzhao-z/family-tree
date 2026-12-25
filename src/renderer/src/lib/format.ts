import { formatYear } from '@shared/dates'
import type { Gender, LifeStatus, ParentRole, Person } from '@shared/types'

export const GENDER_OPTIONS: ReadonlyArray<{ value: Gender; label: string }> = [
  { value: 'male', label: '男' },
  { value: 'female', label: '女' },
  { value: 'unknown', label: '不详' },
]

export const LIFE_STATUS_OPTIONS: ReadonlyArray<{ value: LifeStatus; label: string }> = [
  { value: 'living', label: '健在' },
  { value: 'deceased', label: '已故' },
  { value: 'unknown', label: '不详' },
]

export function genderLabel(gender: Gender): string {
  if (gender === 'male') return '男'
  if (gender === 'female') return '女'
  return '性别不详'
}

export function genderShortLabel(gender: Gender): string {
  if (gender === 'male') return '男'
  if (gender === 'female') return '女'
  return '不详'
}

export function lifeStatusLabel(status: LifeStatus): string {
  if (status === 'living') return '健在'
  if (status === 'deceased') return '已故'
  return '状态不详'
}

export function parentRoleLabel(role: ParentRole): string {
  if (role === 'father') return '父亲'
  if (role === 'mother') return '母亲'
  return '父母'
}

export function formatLifeSpan(person: Person): string {
  const birth = person.birth ? formatYear(person.birth) : ''
  const death = person.death ? formatYear(person.death) : ''
  if (birth && death) return `${birth} — ${death}`
  if (birth) return `${birth} —`
  if (death) return `— ${death}`
  return '生平未详'
}

export function getPlaceLine(person: Person): string {
  return person.residence?.trim() || person.birthPlace?.trim() || ''
}

export function getRegionLabel(person: Person): string {
  return getPlaceLine(person) || '未记录'
}

export function searchableText(person: Person): string {
  return [
    person.name,
    person.courtesyName,
    ...(person.aliases ?? []),
    person.birthPlace,
    person.ancestralHome,
    person.residence,
    person.occupation,
    person.biography,
  ]
    .filter((value): value is string => Boolean(value))
    .join(' ')
    .toLocaleLowerCase('zh-CN')
}

export function trimToUndefined(value: string): string | undefined {
  const text = value.trim()
  return text.length > 0 ? text : undefined
}
