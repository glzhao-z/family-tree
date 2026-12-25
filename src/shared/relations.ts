import type {
  ChildLink,
  ChildRelationKind,
  FamilyBookDocument,
  ParentRole,
  Person,
  Union,
} from './types'

export interface ParentEntry {
  person: Person
  role: ParentRole
  relation: ChildRelationKind
}

export interface ChildEntry {
  person: Person
  relation: ChildRelationKind
  birthOrder?: number
}

const RELATION_PRIORITY: Record<ChildRelationKind, number> = {
  biological: 0,
  adopted: 1,
  step: 2,
  foster: 3,
}

const PARENT_ROLE_PRIORITY: Record<ParentRole, number> = {
  father: 0,
  mother: 1,
  parent: 2,
}

export function findPerson(doc: FamilyBookDocument, personId: string): Person | undefined {
  return doc.persons.find((person) => person.id === personId)
}

export function findUnion(doc: FamilyBookDocument, unionId: string): Union | undefined {
  return doc.unions.find((union) => union.id === unionId)
}

export function roleFromGender(person: Person): ParentRole {
  if (person.gender === 'male') return 'father'
  if (person.gender === 'female') return 'mother'
  return 'parent'
}

export function getActualParentIds(doc: FamilyBookDocument, link: ChildLink): string[] {
  if (link.parentIds && link.parentIds.length > 0) return link.parentIds
  const union = findUnion(doc, link.unionId)
  return union ? union.partnerIds : []
}

export function getSpouseUnions(doc: FamilyBookDocument, personId: string): Union[] {
  return doc.unions.filter(
    (union) =>
      (union.kind === 'marriage' || union.kind === 'partnership') &&
      union.partnerIds.includes(personId),
  )
}

export function getSpouseIds(doc: FamilyBookDocument, personId: string): string[] {
  const ids = new Set<string>()
  for (const union of getSpouseUnions(doc, personId)) {
    for (const partnerId of union.partnerIds) {
      if (partnerId !== personId) ids.add(partnerId)
    }
  }
  return [...ids]
}

export function getSpousePersons(doc: FamilyBookDocument, personId: string): Person[] {
  const persons = new Map(doc.persons.map((person) => [person.id, person]))
  return getSpouseIds(doc, personId)
    .map((id) => persons.get(id))
    .filter((person): person is Person => Boolean(person))
    .sort(comparePersonsByBirth)
}

export function getBiologicalParentLink(
  doc: FamilyBookDocument,
  childId: string,
): ChildLink | undefined {
  return doc.childLinks.find((link) => link.childId === childId && link.relation === 'biological')
}

export function getParentEntries(
  doc: FamilyBookDocument,
  childId: string,
  options: { biologicalOnly?: boolean } = {},
): ParentEntry[] {
  const persons = new Map(doc.persons.map((person) => [person.id, person]))
  const entries: Array<ParentEntry & { parentId: string }> = []

  for (const link of doc.childLinks) {
    if (link.childId !== childId) continue
    if (options.biologicalOnly && link.relation !== 'biological') continue
    for (const parentId of getActualParentIds(doc, link)) {
      const person = persons.get(parentId)
      if (!person) continue
      const role = link.parentRoles?.[parentId] ?? roleFromGender(person)
      entries.push({ person, role, relation: link.relation, parentId })
    }
  }

  entries.sort((a, b) => {
    const relationDiff = RELATION_PRIORITY[a.relation] - RELATION_PRIORITY[b.relation]
    if (relationDiff !== 0) return relationDiff
    const roleDiff = PARENT_ROLE_PRIORITY[a.role] - PARENT_ROLE_PRIORITY[b.role]
    if (roleDiff !== 0) return roleDiff
    return comparePersonsByBirth(a.person, b.person)
  })

  const seen = new Set<string>()
  return entries
    .filter((entry) => {
      if (seen.has(entry.parentId)) return false
      seen.add(entry.parentId)
      return true
    })
    .map(({ person, role, relation }) => ({ person, role, relation }))
}

/**
 * 把一位人物的生父母映射到表单的两个槽位。
 * 表单以“父亲/母亲”为固定字段；遇到非常规角色时，优先保证不丢失父母记录。
 */
export function getParentSlots(
  doc: FamilyBookDocument,
  childId: string,
): { fatherId: string | null; motherId: string | null } {
  const entries = getParentEntries(doc, childId, { biologicalOnly: true })
  let fatherId: string | null = null
  let motherId: string | null = null
  const remaining: ParentEntry[] = []

  for (const entry of entries) {
    if (entry.role === 'father' && fatherId === null) fatherId = entry.person.id
    else if (entry.role === 'mother' && motherId === null) motherId = entry.person.id
    else remaining.push(entry)
  }

  for (const entry of remaining) {
    if (fatherId === null) fatherId = entry.person.id
    else if (motherId === null) motherId = entry.person.id
  }

  return { fatherId, motherId }
}

export function getChildrenForUnion(doc: FamilyBookDocument, unionId: string): ChildEntry[] {
  const persons = new Map(doc.persons.map((person) => [person.id, person]))
  const seen = new Set<string>()
  const entries: ChildEntry[] = []

  for (const link of doc.childLinks) {
    if (link.unionId !== unionId || seen.has(link.childId)) continue
    const person = persons.get(link.childId)
    if (!person) continue
    seen.add(link.childId)
    const entry: ChildEntry = { person, relation: link.relation }
    if (link.birthOrder !== undefined) entry.birthOrder = link.birthOrder
    entries.push(entry)
  }

  return entries.sort(compareChildEntries)
}

export function getChildrenEntries(doc: FamilyBookDocument, personId: string): ChildEntry[] {
  const persons = new Map(doc.persons.map((person) => [person.id, person]))
  const entries: ChildEntry[] = []

  for (const link of doc.childLinks) {
    const union = findUnion(doc, link.unionId)
    if (!union) continue
    const parentIds = getActualParentIds(doc, link)
    if (!parentIds.includes(personId)) continue
    const person = persons.get(link.childId)
    if (!person) continue
    const entry: ChildEntry = { person, relation: link.relation }
    if (link.birthOrder !== undefined) entry.birthOrder = link.birthOrder
    entries.push(entry)
  }

  entries.sort((a, b) => {
    const orderDiff = RELATION_PRIORITY[a.relation] - RELATION_PRIORITY[b.relation]
    if (orderDiff !== 0) return orderDiff
    return compareChildEntries(a, b)
  })

  const seen = new Set<string>()
  return entries.filter((entry) => {
    if (seen.has(entry.person.id)) return false
    seen.add(entry.person.id)
    return true
  })
}

function compareChildEntries(a: ChildEntry, b: ChildEntry): number {
  const aOrder = a.birthOrder ?? Number.POSITIVE_INFINITY
  const bOrder = b.birthOrder ?? Number.POSITIVE_INFINITY
  if (aOrder !== bOrder) return aOrder - bOrder
  return comparePersonsByBirth(a.person, b.person)
}

export function comparePersonsByBirth(a: Person, b: Person): number {
  const aValue = birthSortValue(a)
  const bValue = birthSortValue(b)
  if (aValue !== bValue) return aValue - bValue
  return a.name.localeCompare(b.name, 'zh-CN')
}

function birthSortValue(person: Person): number {
  if (!person.birth?.year) return Number.POSITIVE_INFINITY
  return person.birth.year * 10000 + (person.birth.month ?? 0) * 100 + (person.birth.day ?? 0)
}

export function getAncestorIds(doc: FamilyBookDocument, personId: string): Set<string> {
  const parentMap = new Map<string, string[]>()
  for (const link of doc.childLinks) {
    if (link.relation !== 'biological') continue
    const parentIds = getActualParentIds(doc, link)
    if (parentIds.length > 0) parentMap.set(link.childId, parentIds)
  }

  const ancestors = new Set<string>()
  const queue = [...(parentMap.get(personId) ?? [])]
  while (queue.length > 0) {
    const current = queue.shift()
    if (!current || ancestors.has(current)) continue
    ancestors.add(current)
    queue.push(...(parentMap.get(current) ?? []))
  }
  return ancestors
}

export function getDescendantIds(doc: FamilyBookDocument, personId: string): Set<string> {
  const childMap = new Map<string, string[]>()
  for (const link of doc.childLinks) {
    if (link.relation !== 'biological') continue
    for (const parentId of getActualParentIds(doc, link)) {
      const children = childMap.get(parentId) ?? []
      children.push(link.childId)
      childMap.set(parentId, children)
    }
  }

  const descendants = new Set<string>()
  const queue = [...(childMap.get(personId) ?? [])]
  while (queue.length > 0) {
    const current = queue.shift()
    if (!current || descendants.has(current)) continue
    descendants.add(current)
    queue.push(...(childMap.get(current) ?? []))
  }
  return descendants
}

export function getFounder(doc: FamilyBookDocument): Person | undefined {
  if (!doc.meta.founderId) return undefined
  return findPerson(doc, doc.meta.founderId)
}

export function getSpouseUnionForPair(
  doc: FamilyBookDocument,
  personId: string,
  spouseId: string,
): Union | undefined {
  return doc.unions.find(
    (union) =>
      (union.kind === 'marriage' || union.kind === 'partnership') &&
      union.partnerIds.length === 2 &&
      union.partnerIds.includes(personId) &&
      union.partnerIds.includes(spouseId),
  )
}
