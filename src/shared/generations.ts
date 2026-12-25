import { comparePersonsByBirth, getActualParentIds } from './relations'
import type { FamilyBookDocument, Person } from './types'

export type GenerationMap = Map<string, number>

/**
 * 世次推导规则：
 * 1. 家庭单元中的伴侣默认同世；
 * 2. 亲生子女的世次 = 父母世次最大值 + 1；
 * 3. 收养/继亲关系不改变血缘世次；
 * 4. generationOverride 优先生效，并可作为其后代的推算起点。
 */
export function deriveGenerations(doc: FamilyBookDocument): GenerationMap {
  const generations: GenerationMap = new Map()
  const personById = new Map(doc.persons.map((person) => [person.id, person]))
  const overrides = new Set<string>()

  for (const person of doc.persons) {
    if (
      person.generationOverride !== undefined &&
      Number.isInteger(person.generationOverride) &&
      person.generationOverride > 0
    ) {
      generations.set(person.id, person.generationOverride)
      overrides.add(person.id)
    }
  }

  const founder = doc.meta.founderId ? personById.get(doc.meta.founderId) : undefined
  if (founder && !generations.has(founder.id)) generations.set(founder.id, 1)

  const adjacency = new Map<string, Set<string>>()
  for (const person of doc.persons) adjacency.set(person.id, new Set())

  const connect = (a: string, b: string): void => {
    if (!adjacency.has(a) || !adjacency.has(b)) return
    adjacency.get(a)!.add(b)
    adjacency.get(b)!.add(a)
  }

  for (const union of doc.unions) {
    for (let i = 0; i < union.partnerIds.length; i += 1) {
      for (let j = i + 1; j < union.partnerIds.length; j += 1) {
        connect(union.partnerIds[i]!, union.partnerIds[j]!)
      }
    }
  }

  const biologicalLinks = doc.childLinks.filter((link) => link.relation === 'biological')
  const biologicalChildIds = new Set<string>()

  for (const link of biologicalLinks) {
    if (!personById.has(link.childId)) continue
    const parentIds = getActualParentIds(doc, link).filter((id) => personById.has(id))
    if (parentIds.length === 0) continue
    biologicalChildIds.add(link.childId)
    for (const parentId of parentIds) connect(parentId, link.childId)
  }

  // 每个连通分量至少需要一个起点：祖先为 1，或使用已有 override / 指定始祖。
  const visited = new Set<string>()
  for (const person of doc.persons) {
    if (visited.has(person.id)) continue
    const component: string[] = []
    const queue = [person.id]
    visited.add(person.id)
    while (queue.length > 0) {
      const current = queue.shift()!
      component.push(current)
      for (const neighbor of adjacency.get(current) ?? []) {
        if (visited.has(neighbor)) continue
        visited.add(neighbor)
        queue.push(neighbor)
      }
    }

    if (component.some((id) => generations.has(id))) continue

    const roots = component.filter((id) => !biologicalChildIds.has(id))
    const pool = roots.length > 0 ? roots : component
    const seed = [...pool].sort((a, b) => {
      const personA = personById.get(a)
      const personB = personById.get(b)
      if (!personA || !personB) return 0
      return comparePersonsByBirth(personA, personB)
    })[0]
    if (seed) generations.set(seed, 1)
  }

  // 约束传播：伴侣同世；亲生子女至少比父母大一世。
  let changed = true
  let guard = 0
  const maxIterations = doc.persons.length + 20
  while (changed && guard < maxIterations) {
    changed = false
    guard += 1

    for (const union of doc.unions) {
      let known: number | undefined
      for (const partnerId of union.partnerIds) {
        if (!personById.has(partnerId)) continue
        const value = generations.get(partnerId)
        if (value === undefined) continue
        if (known === undefined) {
          known = value
        } else if (value !== known) {
          // 存在冲突时保留双方已知值，由校验层报告并避免无限循环。
        }
      }
      if (known === undefined) continue
      for (const partnerId of union.partnerIds) {
        if (!personById.has(partnerId) || generations.has(partnerId)) continue
        generations.set(partnerId, known)
        changed = true
      }
    }

    for (const link of biologicalLinks) {
      if (!personById.has(link.childId) || overrides.has(link.childId)) continue
      const parentValues = getActualParentIds(doc, link)
        .map((id) => generations.get(id))
        .filter((value): value is number => value !== undefined)
      if (parentValues.length === 0) continue
      const expected = Math.max(...parentValues) + 1
      const current = generations.get(link.childId)
      if (current === undefined) {
        generations.set(link.childId, expected)
        changed = true
      } else if (expected > current) {
        generations.set(link.childId, expected)
        changed = true
      }
    }
  }

  for (const person of doc.persons) {
    if (!generations.has(person.id)) generations.set(person.id, 1)
  }

  return generations
}

export function getGenerationLabel(generation: number): string {
  return `第${toChineseNumber(generation)}世`
}

export function toChineseNumber(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return String(value)
  const digits = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九']
  const integer = Math.floor(value)
  if (integer < 10) return digits[integer]!
  if (integer < 100) {
    const tens = Math.floor(integer / 10)
    const ones = integer % 10
    return `${tens === 1 ? '' : digits[tens]}十${ones === 0 ? '' : digits[ones]}`
  }
  return String(integer)
}

export function pickFounderFallback(
  persons: Person[],
  generations: GenerationMap,
): string | null {
  if (persons.length === 0) return null
  return [...persons].sort((a, b) => {
    const generationDiff = (generations.get(a.id) ?? 1) - (generations.get(b.id) ?? 1)
    if (generationDiff !== 0) return generationDiff
    return comparePersonsByBirth(a, b)
  })[0]!.id
}
