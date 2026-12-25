import { validatePartialDateValue } from './dates'
import type { FamilyBookDocument, ParentRole, PartialDate, Person, Union } from './types'

const GENDERS = ['male', 'female', 'unknown'] as const
const LIFE_STATUSES = ['living', 'deceased', 'unknown'] as const
const PRIVACY_LEVELS = ['public', 'family', 'private'] as const
const UNION_KINDS = ['marriage', 'partnership', 'coparent', 'unknown'] as const
const UNION_STATUSES = ['married', 'divorced', 'widowed', 'separated', 'unknown'] as const
const CHILD_RELATIONS = ['biological', 'adopted', 'step', 'foster'] as const
const PARENT_ROLES = ['father', 'mother', 'parent'] as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function isOneOf<T extends string>(value: unknown, values: readonly T[]): value is T {
  return typeof value === 'string' && (values as readonly string[]).includes(value)
}

function isInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value)
}

function checkOptionalString(value: unknown, label: string, errors: string[]): void {
  if (value !== undefined && typeof value !== 'string') errors.push(`${label}必须是字符串。`)
}

function checkDate(value: unknown, label: string, errors: string[]): void {
  if (value === undefined) return
  const message = validatePartialDateValue(value)
  if (message) errors.push(`${label}：${message}`)
}

function validatePersonShape(value: unknown, index: number, errors: string[]): void {
  const prefix = `第 ${index + 1} 位人物`
  if (!isRecord(value)) {
    errors.push(`${prefix}不是有效对象。`)
    return
  }
  if (!isNonEmptyString(value.id)) errors.push(`${prefix}缺少有效 id。`)
  if (!isNonEmptyString(value.name)) errors.push(`${prefix}缺少有效姓名。`)
  if (!isOneOf(value.gender, GENDERS)) errors.push(`${prefix}的性别类型无效。`)
  if (!isOneOf(value.lifeStatus, LIFE_STATUSES)) errors.push(`${prefix}的生死状态无效。`)
  if (!isNonEmptyString(value.createdAt)) errors.push(`${prefix}缺少 createdAt。`)
  if (!isNonEmptyString(value.updatedAt)) errors.push(`${prefix}缺少 updatedAt。`)
  checkOptionalString(value.courtesyName, `${prefix}的字号`, errors)
  checkOptionalString(value.birthPlace, `${prefix}的出生地`, errors)
  checkOptionalString(value.ancestralHome, `${prefix}的祖籍`, errors)
  checkOptionalString(value.residence, `${prefix}的居住地`, errors)
  checkOptionalString(value.occupation, `${prefix}的职业`, errors)
  checkOptionalString(value.biography, `${prefix}的小传`, errors)
  checkDate(value.birth, `${prefix}的出生日期`, errors)
  checkDate(value.death, `${prefix}的逝世日期`, errors)
  if (value.aliases !== undefined) {
    if (!Array.isArray(value.aliases) || value.aliases.some((alias) => typeof alias !== 'string')) {
      errors.push(`${prefix}的别名必须是字符串数组。`)
    }
  }
  if (value.privacy !== undefined && !isOneOf(value.privacy, PRIVACY_LEVELS)) {
    errors.push(`${prefix}的隐私级别无效。`)
  }
  if (
    value.generationOverride !== undefined &&
    (!isInteger(value.generationOverride) || value.generationOverride < 1)
  ) {
    errors.push(`${prefix}的世次校正值必须是正整数。`)
  }
}

function validateUnionShape(value: unknown, index: number, errors: string[]): void {
  const prefix = `第 ${index + 1} 个家庭单元`
  if (!isRecord(value)) {
    errors.push(`${prefix}不是有效对象。`)
    return
  }
  if (!isNonEmptyString(value.id)) errors.push(`${prefix}缺少有效 id。`)
  if (
    !Array.isArray(value.partnerIds) ||
    value.partnerIds.length < 1 ||
    value.partnerIds.length > 2 ||
    value.partnerIds.some((id) => !isNonEmptyString(id))
  ) {
    errors.push(`${prefix}的伴侣列表必须包含 1 到 2 个有效人物 id。`)
  }
  if (!isOneOf(value.kind, UNION_KINDS)) errors.push(`${prefix}的关系类型无效。`)
  if (value.status !== undefined && !isOneOf(value.status, UNION_STATUSES)) {
    errors.push(`${prefix}的婚姻状态无效。`)
  }
  if (!isNonEmptyString(value.createdAt)) errors.push(`${prefix}缺少 createdAt。`)
  if (!isNonEmptyString(value.updatedAt)) errors.push(`${prefix}缺少 updatedAt。`)
  checkDate(value.startDate, `${prefix}的开始日期`, errors)
  checkDate(value.endDate, `${prefix}的结束日期`, errors)
  checkOptionalString(value.place, `${prefix}的地点`, errors)
  checkOptionalString(value.note, `${prefix}的备注`, errors)
}

function validateChildLinkShape(value: unknown, index: number, errors: string[]): void {
  const prefix = `第 ${index + 1} 条亲子链接`
  if (!isRecord(value)) {
    errors.push(`${prefix}不是有效对象。`)
    return
  }
  if (!isNonEmptyString(value.id)) errors.push(`${prefix}缺少有效 id。`)
  if (!isNonEmptyString(value.childId)) errors.push(`${prefix}缺少有效 childId。`)
  if (!isNonEmptyString(value.unionId)) errors.push(`${prefix}缺少有效 unionId。`)
  if (!isOneOf(value.relation, CHILD_RELATIONS)) errors.push(`${prefix}的亲子关系类型无效。`)
  if (!isNonEmptyString(value.createdAt)) errors.push(`${prefix}缺少 createdAt。`)
  if (!isNonEmptyString(value.updatedAt)) errors.push(`${prefix}缺少 updatedAt。`)
  if (value.parentIds !== undefined) {
    if (
      !Array.isArray(value.parentIds) ||
      value.parentIds.length < 1 ||
      value.parentIds.some((id) => !isNonEmptyString(id))
    ) {
      errors.push(`${prefix}的 parentIds 必须是非空字符串数组。`)
    }
  }
  if (value.parentRoles !== undefined) {
    if (!isRecord(value.parentRoles)) {
      errors.push(`${prefix}的 parentRoles 必须是对象。`)
    } else {
      for (const [key, role] of Object.entries(value.parentRoles)) {
        if (!isNonEmptyString(key) || !isOneOf(role, PARENT_ROLES)) {
          errors.push(`${prefix}的父母称谓映射无效。`)
          break
        }
      }
    }
  }
  if (value.birthOrder !== undefined && (!isInteger(value.birthOrder) || value.birthOrder < 0)) {
    errors.push(`${prefix}的排行必须是非负整数。`)
  }
  checkOptionalString(value.note, `${prefix}的备注`, errors)
}

function validateMetaShape(value: unknown, errors: string[]): boolean {
  if (!isRecord(value)) {
    errors.push('meta 字段必须是对象。')
    return false
  }
  const before = errors.length
  if (!isNonEmptyString(value.id)) errors.push('meta.id 必须是非空字符串。')
  if (!isNonEmptyString(value.name)) errors.push('meta.name 必须是非空字符串。')
  checkOptionalString(value.description, 'meta.description', errors)
  if (value.founderId !== null && !isNonEmptyString(value.founderId)) {
    errors.push('meta.founderId 必须是人物 id 或 null。')
  }
  if (!isNonEmptyString(value.createdAt)) errors.push('meta.createdAt 必须是非空字符串。')
  if (!isNonEmptyString(value.updatedAt)) errors.push('meta.updatedAt 必须是非空字符串。')
  return errors.length === before
}

export function validateDocument(raw: unknown): string[] {
  if (!isRecord(raw)) return ['数据文件顶层必须是对象。']

  const shapeErrors: string[] = []
  if (raw.schemaVersion !== 1) shapeErrors.push('schemaVersion 必须为 1。')
  validateMetaShape(raw.meta, shapeErrors)

  if (!Array.isArray(raw.persons)) shapeErrors.push('persons 必须是数组。')
  else raw.persons.forEach((person, index) => validatePersonShape(person, index, shapeErrors))

  if (!Array.isArray(raw.unions)) shapeErrors.push('unions 必须是数组。')
  else raw.unions.forEach((union, index) => validateUnionShape(union, index, shapeErrors))

  if (!Array.isArray(raw.childLinks)) shapeErrors.push('childLinks 必须是数组。')
  else raw.childLinks.forEach((link, index) => validateChildLinkShape(link, index, shapeErrors))

  if (shapeErrors.length > 0) return shapeErrors

  const doc = raw as unknown as FamilyBookDocument
  const errors: string[] = []
  const personMap = new Map<string, Person>()
  const unionMap = new Map<string, Union>()

  for (const person of doc.persons) {
    if (personMap.has(person.id)) errors.push(`人物 id 重复：${person.id}`)
    personMap.set(person.id, person)
  }
  for (const union of doc.unions) {
    if (unionMap.has(union.id)) errors.push(`家庭单元 id 重复：${union.id}`)
    unionMap.set(union.id, union)
  }

  if (doc.meta.founderId !== null && !personMap.has(doc.meta.founderId)) {
    errors.push('meta.founderId 指向了不存在的人物。')
  }

  const pairKeys = new Set<string>()
  for (const union of doc.unions) {
    const uniquePartners = new Set(union.partnerIds)
    if (uniquePartners.size !== union.partnerIds.length) {
      errors.push(`家庭单元 ${union.id} 中存在重复的伴侣。`)
    }
    for (const partnerId of union.partnerIds) {
      if (!personMap.has(partnerId)) {
        errors.push(`家庭单元 ${union.id} 的伴侣 ${partnerId} 不存在。`)
      }
    }
    if (
      (union.kind === 'marriage' || union.kind === 'partnership') &&
      union.partnerIds.length !== 2
    ) {
      errors.push(`婚姻/伴侣关系必须且只能有两位伴侣（${union.id}）。`)
    }
    if (union.partnerIds.length === 2) {
      const key = [...union.partnerIds].sort().join('|')
      if (pairKeys.has(key)) {
        errors.push('同一对人物之间存在重复的家庭单元。')
      }
      pairKeys.add(key)
    }
  }

  const childLinkIds = new Set<string>()
  const biologicalLinkCount = new Map<string, number>()
  const biologicalParentMap = new Map<string, string[]>()

  for (const link of doc.childLinks) {
    if (childLinkIds.has(link.id)) errors.push(`亲子链接 id 重复：${link.id}`)
    childLinkIds.add(link.id)

    const union = unionMap.get(link.unionId)
    if (!union) {
      errors.push(`亲子链接 ${link.id} 指向了不存在的家庭单元。`)
      continue
    }
    const child = personMap.get(link.childId)
    if (!child) {
      errors.push(`亲子链接 ${link.id} 指向了不存在的子女。`)
      continue
    }

    let actualParents: string[]
    if (link.parentIds) {
      const uniqueParents = new Set(link.parentIds)
      if (uniqueParents.size !== link.parentIds.length) {
        errors.push(`亲子链接 ${link.id} 的 parentIds 中存在重复人物。`)
      }
      for (const parentId of link.parentIds) {
        if (!union.partnerIds.includes(parentId)) {
          errors.push(`亲子链接 ${link.id} 的 parentIds 必须属于该家庭单元的伴侣。`)
        }
      }
      actualParents = link.parentIds
    } else {
      actualParents = union.partnerIds
    }

    if (actualParents.includes(link.childId)) {
      errors.push(`人物 ${child.name} 不能成为自己的父母。`)
    }
    if (actualParents.length === 0) {
      errors.push(`亲子链接 ${link.id} 没有有效的父母。`)
    }

    if (link.parentRoles) {
      for (const parentId of Object.keys(link.parentRoles)) {
        if (!actualParents.includes(parentId)) {
          errors.push(`亲子链接 ${link.id} 的父母称谓指向了非父母人物。`)
          break
        }
      }
    }

    if (link.relation === 'biological') {
      biologicalLinkCount.set(link.childId, (biologicalLinkCount.get(link.childId) ?? 0) + 1)
      const parentList = biologicalParentMap.get(link.childId) ?? []
      parentList.push(...actualParents.filter((id) => personMap.has(id)))
      biologicalParentMap.set(link.childId, [...new Set(parentList)])
    }
  }

  for (const [childId, count] of biologicalLinkCount) {
    if (count > 1) {
      const child = personMap.get(childId)
      errors.push(`人物 ${child?.name ?? childId} 存在多条亲生父母链接，当前版本只允许一条。`)
    }
  }

  if (hasBiologicalCycle(biologicalParentMap)) {
    errors.push('亲生父母关系形成了祖先环，请检查人物关系。')
  }

  if (!hasBiologicalCycle(biologicalParentMap)) {
    const ancestorCache = new Map<string, Set<string>>()
    for (const union of doc.unions) {
      for (let i = 0; i < union.partnerIds.length; i += 1) {
        for (let j = i + 1; j < union.partnerIds.length; j += 1) {
          const a = union.partnerIds[i]!
          const b = union.partnerIds[j]!
          const aAncestors = getAncestors(a, biologicalParentMap, ancestorCache)
          const bAncestors = getAncestors(b, biologicalParentMap, ancestorCache)
          if (aAncestors.has(b) || bAncestors.has(a)) {
            const aName = personMap.get(a)?.name ?? a
            const bName = personMap.get(b)?.name ?? b
            errors.push(`「${aName}」与「${bName}」不能既是伴侣/共同父母，又是祖先与后代。`)
          }
        }
      }
    }
  }

  return errors
}

function getAncestors(
  personId: string,
  parentMap: Map<string, string[]>,
  cache: Map<string, Set<string>>,
): Set<string> {
  const cached = cache.get(personId)
  if (cached) return cached
  const ancestors = new Set<string>()
  const stack = [...(parentMap.get(personId) ?? [])]
  while (stack.length > 0) {
    const current = stack.pop()!
    if (ancestors.has(current)) continue
    ancestors.add(current)
    stack.push(...(parentMap.get(current) ?? []))
  }
  cache.set(personId, ancestors)
  return ancestors
}

function hasBiologicalCycle(parentMap: Map<string, string[]>): boolean {
  const state = new Map<string, 0 | 1 | 2>()

  const visit = (personId: string): boolean => {
    const currentState = state.get(personId) ?? 0
    if (currentState === 1) return true
    if (currentState === 2) return false
    state.set(personId, 1)
    for (const parentId of parentMap.get(personId) ?? []) {
      if (visit(parentId)) return true
    }
    state.set(personId, 2)
    return false
  }

  for (const personId of parentMap.keys()) {
    if (visit(personId)) return true
  }
  return false
}

export function validateLibrary(raw: unknown): string[] {
  if (!isRecord(raw)) return ['族谱库数据文件顶层必须是对象。']

  const errors: string[] = []
  if (raw.schemaVersion !== 2) errors.push('族谱库 schemaVersion 必须为 2。')
  if (!isNonEmptyString(raw.activeBookId)) errors.push('activeBookId 必须是非空字符串。')

  if (!Array.isArray(raw.books) || raw.books.length === 0) {
    errors.push('books 必须是非空数组。')
    return errors
  }

  const bookIds = new Set<string>()
  const bookNames = new Set<string>()

  raw.books.forEach((book, index) => {
    const prefix = `第 ${index + 1} 个族谱`
    const bookErrors = validateDocument(book)
    errors.push(...bookErrors.map((message) => `${prefix}：${message}`))

    if (!isRecord(book) || !isRecord(book.meta)) return
    const { id, name } = book.meta
    if (isNonEmptyString(id)) {
      if (bookIds.has(id)) errors.push(`族谱 id 重复：${id}`)
      bookIds.add(id)
    }
    if (isNonEmptyString(name)) {
      const normalizedName = name.trim().toLocaleLowerCase('zh-CN')
      if (bookNames.has(normalizedName)) errors.push(`族系名称重复：${name.trim()}`)
      bookNames.add(normalizedName)
    }
  })

  if (isNonEmptyString(raw.activeBookId) && !bookIds.has(raw.activeBookId)) {
    errors.push('activeBookId 指向了不存在的族谱。')
  }

  return errors
}

export function isValidDate(value: unknown): value is PartialDate {
  return validatePartialDateValue(value) === null
}

export function isParentRole(value: unknown): value is ParentRole {
  return isOneOf(value, PARENT_ROLES) && PARENT_ROLES.includes(value)
}
