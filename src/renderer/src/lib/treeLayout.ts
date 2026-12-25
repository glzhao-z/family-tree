import type { Edge, Node } from '@xyflow/react'
import { getGenerationLabel, type GenerationMap } from '@shared/generations'
import { comparePersonsByBirth } from '@shared/relations'
import type {
  ChildLink,
  FamilyBookDocument,
  Person,
  Union,
  UnionKind,
} from '@shared/types'
import { formatLifeSpan } from './format'

export const PERSON_NODE_WIDTH = 196
export const PERSON_NODE_HEIGHT = 96

const SPOUSE_GAP = 28
const SUBTREE_GAP = 44
const ROOT_GAP = 96
const ROW_GAP = 92
const ROW_HEIGHT = PERSON_NODE_HEIGHT + ROW_GAP

export interface PersonNodeData extends Record<string, unknown> {
  person: Person
  generation: number
  generationLabel: string
  lifespan: string
  placeLine: string
  isFounder: boolean
  selected: boolean
}

export type PersonFlowNode = Node<PersonNodeData, 'person'>

export interface DescentEdgeData extends Record<string, unknown> {
  active: boolean
}

export interface UnionEdgeData extends Record<string, unknown> {
  active: boolean
  kind: UnionKind
}

export type DescentFlowEdge = Edge<DescentEdgeData, 'descent'>
export type UnionFlowEdge = Edge<UnionEdgeData, 'union'>
export type FamilyFlowEdge = DescentFlowEdge | UnionFlowEdge

export interface FlowGraph {
  nodes: PersonFlowNode[]
  edges: FamilyFlowEdge[]
  signature: string
}

interface Placement {
  personId: string
  centerX: number
}

interface SubtreeLayout {
  width: number
  placements: Placement[]
}

function createGroupIndex(doc: FamilyBookDocument): {
  findGroup: (personId: string) => string
  groupMembers: Map<string, Person[]>
  unionsByGroup: Map<string, Union[]>
  validUnions: Union[]
} {
  const personById = new Map(doc.persons.map((person) => [person.id, person]))
  const parent = new Map(doc.persons.map((person) => [person.id, person.id]))

  const find = (personId: string): string => {
    let current = parent.get(personId) ?? personId
    while ((parent.get(current) ?? current) !== current) {
      current = parent.get(current) ?? current
    }
    const root = current
    current = personId
    while ((parent.get(current) ?? current) !== current) {
      const next = parent.get(current) ?? current
      parent.set(current, root)
      current = next
    }
    return root
  }

  const unionGroups = (a: string, b: string): void => {
    const rootA = find(a)
    const rootB = find(b)
    if (rootA !== rootB) parent.set(rootB, rootA)
  }

  const validUnions = doc.unions.filter(
    (union) =>
      union.partnerIds.length > 0 && union.partnerIds.every((id) => personById.has(id)),
  )

  for (const union of validUnions) {
    const first = union.partnerIds[0]!
    for (let index = 1; index < union.partnerIds.length; index += 1) {
      unionGroups(first, union.partnerIds[index]!)
    }
  }

  const groupMembers = new Map<string, Person[]>()
  for (const person of doc.persons) {
    const key = find(person.id)
    const members = groupMembers.get(key) ?? []
    members.push(person)
    groupMembers.set(key, members)
  }

  const unionsByGroup = new Map<string, Union[]>()
  for (const union of validUnions) {
    const key = find(union.partnerIds[0]!)
    const unions = unionsByGroup.get(key) ?? []
    unions.push(union)
    unionsByGroup.set(key, unions)
  }

  return { findGroup: find, groupMembers, unionsByGroup, validUnions }
}

function buildPlacements(
  doc: FamilyBookDocument,
  generations: GenerationMap,
  groupIndex: ReturnType<typeof createGroupIndex>,
): Map<string, Placement & { generation: number }> {
  const { findGroup, groupMembers, unionsByGroup } = groupIndex
  const personById = new Map(doc.persons.map((person) => [person.id, person]))
  const childLinksByUnion = new Map<string, ChildLink[]>()
  for (const link of doc.childLinks) {
    const links = childLinksByUnion.get(link.unionId) ?? []
    links.push(link)
    childLinksByUnion.set(link.unionId, links)
  }

  const visitedGroups = new Set<string>()
  const centerXById = new Map<string, number>()

  const placeGroup = (anchorId: string): SubtreeLayout | null => {
    const groupKey = findGroup(anchorId)
    if (visitedGroups.has(groupKey)) return null
    visitedGroups.add(groupKey)

    const anchor = personById.get(anchorId)
    if (!anchor) return null

    const rawMembers = groupMembers.get(groupKey) ?? []
    const members = [
      anchor,
      ...rawMembers.filter((person) => person.id !== anchorId).sort(comparePersonsByBirth),
    ]
    const unions = unionsByGroup.get(groupKey) ?? []

    interface ChildCandidate {
      person: Person
      birthOrder?: number
    }

    const childCandidates = new Map<string, ChildCandidate>()
    for (const union of unions) {
      for (const link of childLinksByUnion.get(union.id) ?? []) {
        const child = personById.get(link.childId)
        if (!child) continue
        if (findGroup(child.id) === groupKey) continue
        if (childCandidates.has(child.id)) continue
        const candidate: ChildCandidate = { person: child }
        if (link.birthOrder !== undefined) candidate.birthOrder = link.birthOrder
        childCandidates.set(child.id, candidate)
      }
    }

    const children = [...childCandidates.values()].sort((a, b) => {
      const orderDiff =
        (a.birthOrder ?? Number.POSITIVE_INFINITY) - (b.birthOrder ?? Number.POSITIVE_INFINITY)
      if (orderDiff !== 0) return orderDiff
      return comparePersonsByBirth(a.person, b.person)
    })

    const childLayouts: SubtreeLayout[] = []
    for (const child of children) {
      const layout = placeGroup(child.person.id)
      if (layout) childLayouts.push(layout)
    }

    const childrenWidth =
      childLayouts.reduce((sum, layout) => sum + layout.width, 0) +
      Math.max(0, childLayouts.length - 1) * SUBTREE_GAP
    const groupWidth =
      members.length * PERSON_NODE_WIDTH + Math.max(0, members.length - 1) * SPOUSE_GAP
    const totalWidth = Math.max(groupWidth, childrenWidth)

    const placements: Placement[] = []
    const groupLeft = -groupWidth / 2
    members.forEach((member, index) => {
      placements.push({
        personId: member.id,
        centerX: groupLeft + index * (PERSON_NODE_WIDTH + SPOUSE_GAP) + PERSON_NODE_WIDTH / 2,
      })
    })

    let cursor = -childrenWidth / 2
    for (const layout of childLayouts) {
      const childCenter = cursor + layout.width / 2
      for (const placement of layout.placements) {
        placements.push({
          personId: placement.personId,
          centerX: placement.centerX + childCenter,
        })
      }
      cursor += layout.width + SUBTREE_GAP
    }

    return { width: totalWidth, placements }
  }

  const founder = doc.meta.founderId ? personById.get(doc.meta.founderId) : undefined
  const orderedPersons = [...doc.persons].sort((a, b) => {
    const generationDiff = (generations.get(a.id) ?? 1) - (generations.get(b.id) ?? 1)
    if (generationDiff !== 0) return generationDiff
    return comparePersonsByBirth(a, b)
  })
  const rootCandidates = founder ? [founder, ...orderedPersons] : orderedPersons
  const rootLayouts: SubtreeLayout[] = []
  const seenRoots = new Set<string>()

  for (const candidate of rootCandidates) {
    if (seenRoots.has(candidate.id)) continue
    seenRoots.add(candidate.id)
    const layout = placeGroup(candidate.id)
    if (layout) rootLayouts.push(layout)
  }

  const totalRootWidth =
    rootLayouts.reduce((sum, layout) => sum + layout.width, 0) +
    Math.max(0, rootLayouts.length - 1) * ROOT_GAP
  let cursor = -totalRootWidth / 2
  for (const layout of rootLayouts) {
    const rootCenter = cursor + layout.width / 2
    for (const placement of layout.placements) {
      centerXById.set(placement.personId, placement.centerX + rootCenter)
    }
    cursor += layout.width + ROOT_GAP
  }

  const result = new Map<string, Placement & { generation: number }>()
  for (const person of doc.persons) {
    const centerX = centerXById.get(person.id)
    if (centerX === undefined) continue
    result.set(person.id, {
      personId: person.id,
      centerX,
      generation: generations.get(person.id) ?? 1,
    })
  }
  return result
}

export function buildFlowGraph(
  doc: FamilyBookDocument,
  generations: GenerationMap,
  selectedId: string | null,
): FlowGraph {
  const groupIndex = createGroupIndex(doc)
  const placements = buildPlacements(doc, generations, groupIndex)
  const unionById = new Map(doc.unions.map((union) => [union.id, union]))

  const nodes: PersonFlowNode[] = []
  const positionById = new Map<string, { x: number; y: number }>()

  for (const person of doc.persons) {
    const placement = placements.get(person.id)
    if (!placement) continue

    const generation = placement.generation
    const position = {
      x: placement.centerX - PERSON_NODE_WIDTH / 2,
      y: (generation - 1) * ROW_HEIGHT,
    }
    positionById.set(person.id, position)

    nodes.push({
      id: person.id,
      type: 'person',
      position,
      data: {
        person,
        generation,
        generationLabel: getGenerationLabel(generation),
        lifespan: formatLifeSpan(person),
        placeLine: person.residence?.trim() || person.birthPlace?.trim() || '',
        isFounder: person.id === doc.meta.founderId,
        selected: person.id === selectedId,
      },
      draggable: false,
      selectable: false,
      connectable: false,
      focusable: false,
      zIndex: person.id === selectedId ? 2 : 1,
    })
  }

  const edges: FamilyFlowEdge[] = []

  for (const union of groupIndex.validUnions) {
    if (union.partnerIds.length !== 2) continue
    const [firstId, secondId] = union.partnerIds
    if (!firstId || !secondId) continue
    const first = positionById.get(firstId)
    const second = positionById.get(secondId)
    if (!first || !second) continue

    const leftId = first.x <= second.x ? firstId : secondId
    const rightId = leftId === firstId ? secondId : firstId

    edges.push({
      id: `union-${union.id}`,
      source: leftId,
      target: rightId,
      sourceHandle: 'right',
      targetHandle: 'left',
      type: 'union',
      data: {
        active: selectedId === firstId || selectedId === secondId,
        kind: union.kind,
      },
      selectable: false,
      focusable: false,
    })
  }

  for (const link of doc.childLinks) {
    const union = unionById.get(link.unionId)
    if (!union) continue
    if (!positionById.has(link.childId)) continue

    const parentIds =
      link.parentIds && link.parentIds.length > 0 ? link.parentIds : union.partnerIds
    const sourceId = parentIds
      .filter((id) => positionById.has(id))
      .sort((a, b) => positionById.get(a)!.x - positionById.get(b)!.x)[0]
    if (!sourceId) continue

    edges.push({
      id: `descent-${link.id}`,
      source: sourceId,
      target: link.childId,
      sourceHandle: 'bottom',
      targetHandle: 'top',
      type: 'descent',
      data: {
        active: selectedId === link.childId || (selectedId !== null && parentIds.includes(selectedId)),
      },
      selectable: false,
      focusable: false,
    })
  }

  const signature = nodes
    .map((node) => {
      const position = node.position
      return `${node.id}:${Math.round(position.x * 10)}:${Math.round(position.y * 10)}`
    })
    .sort()
    .join('|')

  return { nodes, edges, signature }
}
