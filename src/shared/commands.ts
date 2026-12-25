import { isDeathBeforeBirth, validatePartialDateValue } from './dates'
import { AppError } from './errors'
import { deriveGenerations, pickFounderFallback } from './generations'
import { findPerson } from './relations'
import type {
  ChildLink,
  CreateFamilyBookInput,
  FamilyBookDocument,
  Gender,
  LifeStatus,
  ParentRole,
  ParentSelection,
  PartialDate,
  Person,
  PersonEditorInput,
  PrivacyLevel,
  Union,
} from './types'
import { validateDocument } from './validation'

export interface CommandOptions {
  now?: string
}

export interface UpsertPersonResult {
  document: FamilyBookDocument
  personId: string
}

export interface RemovePersonResult {
  document: FamilyBookDocument
}

type NormalizedProfile = Pick<
  Person,
  | 'name'
  | 'courtesyName'
  | 'aliases'
  | 'gender'
  | 'lifeStatus'
  | 'birth'
  | 'death'
  | 'birthPlace'
  | 'ancestralHome'
  | 'residence'
  | 'occupation'
  | 'biography'
  | 'privacy'
  | 'generationOverride'
>

const GENDERS: readonly Gender[] = ['male', 'female', 'unknown']
const LIFE_STATUSES: readonly LifeStatus[] = ['living', 'deceased', 'unknown']
const PRIVACY_LEVELS: readonly PrivacyLevel[] = ['public', 'family', 'private']

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function ensureRecord(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) throw new AppError('INVALID_REQUEST', `${label}格式不正确。`)
  return value
}

function isOneOf<T extends string>(value: unknown, values: readonly T[]): value is T {
  return typeof value === 'string' && (values as readonly string[]).includes(value)
}

function createId(prefix: string): string {
  const random =
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  return `${prefix}_${random}`
}

function cloneDocument(doc: FamilyBookDocument): FamilyBookDocument {
  return structuredClone(doc)
}

function normalizeOptionalText(
  value: unknown,
  label: string,
  maxLength: number,
): string | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') throw new AppError('INVALID_REQUEST', `${label}必须是文本。`)
  const text = value.trim()
  if (!text) return undefined
  if (text.length > maxLength) {
    throw new AppError('VALIDATION_ERROR', `${label}不能超过 ${maxLength} 个字符。`)
  }
  return text
}

function normalizeName(value: unknown): string {
  if (typeof value !== 'string') throw new AppError('INVALID_REQUEST', '姓名必须是文本。')
  const text = value.trim()
  if (!text) throw new AppError('VALIDATION_ERROR', '请填写姓名。')
  if (text.length > 40) throw new AppError('VALIDATION_ERROR', '姓名不能超过 40 个字符。')
  return text
}

function normalizeFamilyBookName(value: unknown): string {
  if (typeof value !== 'string') throw new AppError('INVALID_REQUEST', '族系名称必须是文本。')
  const text = value.trim()
  if (!text) throw new AppError('VALIDATION_ERROR', '请填写族系名称。')
  if (text.length > 40) throw new AppError('VALIDATION_ERROR', '族系名称不能超过 40 个字符。')
  return text
}

function normalizeGender(value: unknown): Gender {
  if (!isOneOf(value, GENDERS)) throw new AppError('VALIDATION_ERROR', '请选择有效的性别。')
  return value
}

function normalizeLifeStatus(value: unknown): LifeStatus {
  if (!isOneOf(value, LIFE_STATUSES)) {
    throw new AppError('VALIDATION_ERROR', '请选择有效的生死状态。')
  }
  return value
}

function normalizePrivacy(value: unknown): PrivacyLevel | undefined {
  if (value === undefined || value === null) return undefined
  if (!isOneOf(value, PRIVACY_LEVELS)) throw new AppError('VALIDATION_ERROR', '隐私级别无效。')
  return value
}

function normalizeAliases(value: unknown): string[] | undefined {
  if (value === undefined || value === null) return undefined
  if (!Array.isArray(value)) throw new AppError('INVALID_REQUEST', '别名必须是字符串数组。')
  if (value.length > 20) throw new AppError('VALIDATION_ERROR', '别名不能超过 20 个。')

  const aliases: string[] = []
  const seen = new Set<string>()
  for (const item of value) {
    if (typeof item !== 'string') {
      throw new AppError('INVALID_REQUEST', '别名必须是字符串数组。')
    }
    const text = item.trim()
    if (!text || seen.has(text)) continue
    if (text.length > 40) throw new AppError('VALIDATION_ERROR', '单个别名不能超过 40 个字符。')
    seen.add(text)
    aliases.push(text)
  }
  return aliases.length > 0 ? aliases : undefined
}

function normalizeDate(value: unknown, label: string): PartialDate | undefined {
  if (value === undefined || value === null) return undefined
  const message = validatePartialDateValue(value)
  if (message) throw new AppError('VALIDATION_ERROR', `${label}格式不正确：${message}`)
  const date = value as PartialDate
  return {
    precision: date.precision,
    ...(date.year !== undefined ? { year: date.year } : {}),
    ...(date.month !== undefined ? { month: date.month } : {}),
    ...(date.day !== undefined ? { day: date.day } : {}),
    ...(date.text !== undefined ? { text: date.text } : {}),
    ...(date.calendar !== undefined ? { calendar: date.calendar } : {}),
  }
}

function normalizeProfile(input: unknown): NormalizedProfile {
  const raw = ensureRecord(input, '人物资料')

  const name = normalizeName(raw.name)
  const courtesyName = normalizeOptionalText(raw.courtesyName, '字号', 40)
  const aliases = normalizeAliases(raw.aliases)
  const gender = normalizeGender(raw.gender)
  const rawLifeStatus = normalizeLifeStatus(raw.lifeStatus)
  const birth = normalizeDate(raw.birth, '出生日期')
  const death = normalizeDate(raw.death, '逝世日期')
  const birthPlace = normalizeOptionalText(raw.birthPlace, '出生地', 80)
  const ancestralHome = normalizeOptionalText(raw.ancestralHome, '祖籍', 80)
  const residence = normalizeOptionalText(raw.residence, '居住地', 80)
  const occupation = normalizeOptionalText(raw.occupation, '职业', 80)
  const biography = normalizeOptionalText(raw.biography, '小传', 2000)
  const privacy = normalizePrivacy(raw.privacy)

  let generationOverride: number | undefined
  if (raw.generationOverride !== undefined && raw.generationOverride !== null) {
    if (
      typeof raw.generationOverride !== 'number' ||
      !Number.isInteger(raw.generationOverride) ||
      raw.generationOverride < 1
    ) {
      throw new AppError('VALIDATION_ERROR', '世次校正值必须是正整数。')
    }
    generationOverride = raw.generationOverride
  }

  if (isDeathBeforeBirth(birth, death)) {
    throw new AppError('VALIDATION_ERROR', '逝世日期不能早于出生日期。')
  }

  let lifeStatus = rawLifeStatus
  if (death && (lifeStatus === 'living' || lifeStatus === 'unknown')) {
    lifeStatus = 'deceased'
  }

  return {
    name,
    courtesyName,
    aliases,
    gender,
    lifeStatus,
    birth,
    death,
    birthPlace,
    ancestralHome,
    residence,
    occupation,
    biography,
    privacy,
    generationOverride,
  }
}

function normalizeOptionalId(value: unknown, label: string): string | null {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string') throw new AppError('INVALID_REQUEST', `${label}格式不正确。`)
  const id = value.trim()
  return id.length > 0 ? id : null
}

interface ParsedEditorInput {
  personId?: string
  profile: unknown
  parentIds?: ParentSelection
  spouseIds?: string[]
}

function parseEditorInput(input: unknown): ParsedEditorInput {
  const raw = ensureRecord(input, '请求数据')

  let personId: string | undefined
  if (raw.personId !== undefined && raw.personId !== null) {
    if (typeof raw.personId !== 'string' || raw.personId.trim().length === 0) {
      throw new AppError('INVALID_REQUEST', '人物 id 格式不正确。')
    }
    personId = raw.personId.trim()
  }

  if (raw.profile === undefined) throw new AppError('INVALID_REQUEST', '人物资料不能为空。')

  let parentIds: ParentSelection | undefined
  if (raw.parentIds !== undefined) {
    const parents = ensureRecord(raw.parentIds, '父母关系')
    parentIds = {
      fatherId: normalizeOptionalId(parents.fatherId, '父亲'),
      motherId: normalizeOptionalId(parents.motherId, '母亲'),
    }
  }

  let spouseIds: string[] | undefined
  if (raw.spouseIds !== undefined) {
    if (!Array.isArray(raw.spouseIds)) {
      throw new AppError('INVALID_REQUEST', '配偶列表格式不正确。')
    }
    const parsed: string[] = []
    for (const item of raw.spouseIds) {
      if (typeof item !== 'string' || item.trim().length === 0) {
        throw new AppError('INVALID_REQUEST', '配偶 id 格式不正确。')
      }
      parsed.push(item.trim())
    }
    spouseIds = [...new Set(parsed)]
  }

  return {
    ...(personId ? { personId } : {}),
    profile: raw.profile,
    ...(parentIds ? { parentIds } : {}),
    ...(spouseIds ? { spouseIds } : {}),
  }
}

function partnerSetMatches(union: Union, ids: string[]): boolean {
  if (union.partnerIds.length !== ids.length) return false
  const sortedUnion = [...union.partnerIds].sort()
  const sortedIds = [...ids].sort()
  return sortedUnion.every((id, index) => id === sortedIds[index])
}

function findUnionByPartnerSet(doc: FamilyBookDocument, ids: string[]): Union | undefined {
  return doc.unions.find((union) => partnerSetMatches(union, ids))
}

function assertDocumentValid(doc: FamilyBookDocument): void {
  const errors = validateDocument(doc)
  if (errors.length > 0) {
    throw new AppError('VALIDATION_ERROR', errors[0] ?? '人物资料校验失败。')
  }
}

function reconcileBiologicalParents(
  doc: FamilyBookDocument,
  childId: string,
  selection: ParentSelection,
  now: string,
): void {
  const fatherId = selection.fatherId ?? null
  const motherId = selection.motherId ?? null

  if (fatherId && !findPerson(doc, fatherId)) {
    throw new AppError('VALIDATION_ERROR', '所选的父亲不存在。')
  }
  if (motherId && !findPerson(doc, motherId)) {
    throw new AppError('VALIDATION_ERROR', '所选的母亲不存在。')
  }
  if (fatherId && motherId && fatherId === motherId) {
    throw new AppError('VALIDATION_ERROR', '父亲和母亲不能是同一个人。')
  }
  if (fatherId === childId || motherId === childId) {
    throw new AppError('VALIDATION_ERROR', '人物不能成为自己的父母。')
  }

  const parentIds = [fatherId, motherId].filter((id): id is string => Boolean(id))
  let parentUnion: Union | undefined

  if (parentIds.length > 0) {
    parentUnion = findUnionByPartnerSet(doc, parentIds)
    if (!parentUnion) {
      parentUnion = {
        id: createId('u'),
        partnerIds: [...parentIds],
        kind: 'coparent',
        createdAt: now,
        updatedAt: now,
      }
      doc.unions.push(parentUnion)
    }
  }

  doc.childLinks = doc.childLinks.filter(
    (link) => !(link.childId === childId && link.relation === 'biological'),
  )

  if (parentUnion) {
    const parentRoles: Record<string, ParentRole> = {}
    if (fatherId) parentRoles[fatherId] = 'father'
    if (motherId) parentRoles[motherId] = 'mother'

    const link: ChildLink = {
      id: createId('cl'),
      childId,
      unionId: parentUnion.id,
      relation: 'biological',
      parentRoles,
      createdAt: now,
      updatedAt: now,
    }
    doc.childLinks.push(link)
  }
}

function reconcileSpouses(
  doc: FamilyBookDocument,
  personId: string,
  spouseIds: string[],
  now: string,
): void {
  const desired = new Set(spouseIds)

  for (const spouseId of desired) {
    if (spouseId === personId) throw new AppError('VALIDATION_ERROR', '不能把自己设为配偶。')
    if (!findPerson(doc, spouseId)) {
      throw new AppError('VALIDATION_ERROR', '所选的配偶不存在。')
    }
  }

  const nextUnions: Union[] = []
  for (const union of doc.unions) {
    const isSpouseUnion =
      (union.kind === 'marriage' || union.kind === 'partnership') &&
      union.partnerIds.includes(personId)

    if (!isSpouseUnion) {
      nextUnions.push(union)
      continue
    }

    const others = union.partnerIds.filter((id) => id !== personId)
    const keep = others.length > 0 && others.every((id) => desired.has(id))
    if (keep) {
      nextUnions.push(union)
      continue
    }

    const hasChildren = doc.childLinks.some((link) => link.unionId === union.id)
    if (hasChildren) {
      union.kind = 'coparent'
      delete union.status
      union.updatedAt = now
      nextUnions.push(union)
    }
  }
  doc.unions = nextUnions

  for (const spouseId of desired) {
    let union = findUnionByPartnerSet(doc, [personId, spouseId])
    if (!union) {
      union = {
        id: createId('u'),
        partnerIds: [personId, spouseId],
        kind: 'marriage',
        createdAt: now,
        updatedAt: now,
      }
      doc.unions.push(union)
      continue
    }

    if (union.kind !== 'marriage' && union.kind !== 'partnership') {
      union.kind = 'marriage'
      delete union.status
      union.updatedAt = now
    }
  }
}

function cleanupUnusedUnions(doc: FamilyBookDocument): void {
  const referenced = new Set(doc.childLinks.map((link) => link.unionId))
  doc.unions = doc.unions.filter((union) => {
    if (referenced.has(union.id)) return true
    return (
      (union.kind === 'marriage' || union.kind === 'partnership') && union.partnerIds.length === 2
    )
  })
}

export function upsertPerson(
  doc: FamilyBookDocument,
  input: PersonEditorInput,
  options: CommandOptions = {},
): UpsertPersonResult {
  const now = options.now ?? new Date().toISOString()
  const parsed = parseEditorInput(input)
  const next = cloneDocument(doc)
  const profile = normalizeProfile(parsed.profile)

  let personId: string
  let existing: Person | undefined

  if (parsed.personId) {
    existing = findPerson(next, parsed.personId)
    if (!existing) throw new AppError('NOT_FOUND', '要编辑的人物不存在。')
    personId = existing.id
  } else {
    do {
      personId = createId('p')
    } while (findPerson(next, personId))
  }

  if (existing) {
    const index = next.persons.findIndex((person) => person.id === personId)
    next.persons[index] = {
      ...existing,
      ...profile,
      id: existing.id,
      createdAt: existing.createdAt,
      updatedAt: now,
    }
  } else {
    const person: Person = {
      id: personId,
      ...profile,
      createdAt: now,
      updatedAt: now,
    }
    next.persons.push(person)
    if (!next.meta.founderId) next.meta.founderId = personId
  }

  if (!existing || parsed.parentIds !== undefined) {
    reconcileBiologicalParents(next, personId, parsed.parentIds ?? {}, now)
  }
  if (!existing || parsed.spouseIds !== undefined) {
    reconcileSpouses(next, personId, parsed.spouseIds ?? [], now)
  }

  cleanupUnusedUnions(next)
  next.meta.updatedAt = now
  assertDocumentValid(next)

  return { document: next, personId }
}

function cleanParentReference(link: ChildLink, removedParentId: string, now: string): boolean {
  const parentIds = link.parentIds
  let changed = false

  if (parentIds) {
    const filtered = parentIds.filter((id) => id !== removedParentId)
    if (filtered.length === 0) return false
    if (filtered.length !== parentIds.length) {
      link.parentIds = filtered
      changed = true
    }
  }

  if (link.parentRoles && removedParentId in link.parentRoles) {
    const roles = { ...link.parentRoles }
    delete roles[removedParentId]
    if (Object.keys(roles).length > 0) link.parentRoles = roles
    else delete link.parentRoles
    changed = true
  }

  if (changed) link.updatedAt = now
  return true
}

export function removePerson(
  doc: FamilyBookDocument,
  personId: string,
  options: CommandOptions = {},
): RemovePersonResult {
  const target = findPerson(doc, personId)
  if (!target) throw new AppError('NOT_FOUND', '要移出的成员不存在。')

  const now = options.now ?? new Date().toISOString()
  const next = cloneDocument(doc)
  next.persons = next.persons.filter((person) => person.id !== personId)
  next.childLinks = next.childLinks.filter((link) => link.childId !== personId)

  const unionsToRemove = new Set<string>()
  const linksToRemove = new Set<string>()

  for (const union of next.unions) {
    if (!union.partnerIds.includes(personId)) continue

    union.partnerIds = union.partnerIds.filter((id) => id !== personId)

    const linksForUnion = next.childLinks.filter((link) => link.unionId === union.id)
    for (const link of linksForUnion) {
      if (!cleanParentReference(link, personId, now)) linksToRemove.add(link.id)
    }

    const remainingLinks = next.childLinks.filter(
      (link) => link.unionId === union.id && !linksToRemove.has(link.id),
    )

    if (remainingLinks.length === 0 || union.partnerIds.length === 0) {
      unionsToRemove.add(union.id)
      for (const link of remainingLinks) linksToRemove.add(link.id)
      continue
    }

    if (union.kind === 'marriage' || union.kind === 'partnership') {
      union.kind = 'coparent'
      delete union.status
    }
    union.updatedAt = now
  }

  if (linksToRemove.size > 0) {
    next.childLinks = next.childLinks.filter((link) => !linksToRemove.has(link.id))
  }
  if (unionsToRemove.size > 0) {
    next.unions = next.unions.filter((union) => !unionsToRemove.has(union.id))
  }

  cleanupUnusedUnions(next)
  next.meta.updatedAt = now

  if (next.meta.founderId === personId) {
    next.meta.founderId = null
    const generations = deriveGenerations(next)
    next.meta.founderId = pickFounderFallback(next.persons, generations)
  } else if (next.meta.founderId !== null && !findPerson(next, next.meta.founderId)) {
    next.meta.founderId = null
  }

  assertDocumentValid(next)
  return { document: next }
}

export function createFamilyBook(
  input: CreateFamilyBookInput,
  options: CommandOptions = {},
): FamilyBookDocument {
  const raw = ensureRecord(input, '族系信息')
  const now = options.now ?? new Date().toISOString()
  const name = normalizeFamilyBookName(raw.name)
  const description = normalizeOptionalText(raw.description, '族系简介', 400)
  const founderName = normalizeOptionalText(raw.founderName, '始祖姓名', 40)

  let document: FamilyBookDocument = {
    schemaVersion: 1,
    meta: {
      id: createId('book'),
      name,
      ...(description ? { description } : {}),
      founderId: null,
      createdAt: now,
      updatedAt: now,
    },
    persons: [],
    unions: [],
    childLinks: [],
  }

  if (founderName) {
    document = upsertPerson(
      document,
      {
        profile: { name: founderName, gender: 'unknown', lifeStatus: 'unknown' },
        spouseIds: [],
      },
      { now },
    ).document
  }

  assertDocumentValid(document)
  return document
}
