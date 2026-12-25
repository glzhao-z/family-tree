import { describe, expect, it } from 'vitest'
import { upsertPerson } from '@shared/commands'
import { createDemoDocument } from '@shared/demo'
import { deriveGenerations } from '@shared/generations'
import { buildFlowGraph, PERSON_NODE_HEIGHT, PERSON_NODE_WIDTH } from './treeLayout'

const NOW = '2026-01-01T00:00:00.000Z'

describe('世系图布局', () => {
  it('为示例谱生成 14 个节点、5 条婚姻边与 8 条亲子边', () => {
    const doc = createDemoDocument(NOW)
    const generations = deriveGenerations(doc)
    const graph = buildFlowGraph(doc, generations, null)

    expect(graph.nodes).toHaveLength(14)
    expect(graph.edges).toHaveLength(13)
    expect(graph.edges.filter((edge) => edge.type === 'union')).toHaveLength(5)
    expect(graph.edges.filter((edge) => edge.type === 'descent')).toHaveLength(8)
  })

  it('按世次分行，同一对伴侣位于同一行且相邻', () => {
    const doc = createDemoDocument(NOW)
    const generations = deriveGenerations(doc)
    const graph = buildFlowGraph(doc, generations, null)
    const nodeById = new Map(graph.nodes.map((node) => [node.id, node]))

    const positions = (id: string) => {
      const node = nodeById.get(id)
      if (!node) throw new Error(`missing node ${id}`)
      return node.position
    }

    expect(positions('p-shouren').y).toBe(0)
    expect(positions('p-xiuzhen').y).toBe(0)
    expect(positions('p-huaiyuan').y).toBeGreaterThan(positions('p-shouren').y)
    expect(positions('p-mingzhe').y).toBeGreaterThan(positions('p-huaiyuan').y)
    expect(positions('p-zhixing').y).toBeGreaterThan(positions('p-mingzhe').y)

    for (const union of doc.unions) {
      const [leftId, rightId] = union.partnerIds
      if (!leftId || !rightId) continue
      const left = positions(leftId)
      const right = positions(rightId)
      expect(left.y).toBe(right.y)
      expect(Math.abs(left.x - right.x)).toBeGreaterThan(PERSON_NODE_WIDTH)
      expect(Math.abs(left.x - right.x)).toBeLessThanOrEqual(PERSON_NODE_WIDTH + 32)
    }
  })

  it('同一行的节点互不重叠', () => {
    const doc = createDemoDocument(NOW)
    const generations = deriveGenerations(doc)
    const graph = buildFlowGraph(doc, generations, null)
    const rows = new Map<number, Array<{ x: number; id: string }>>()

    for (const node of graph.nodes) {
      const row = Math.round(node.position.y)
      const nodes = rows.get(row) ?? []
      nodes.push({ x: node.position.x, id: node.id })
      rows.set(row, nodes)
    }

    expect(rows.size).toBe(4)
    for (const nodes of rows.values()) {
      nodes.sort((a, b) => a.x - b.x)
      for (let index = 1; index < nodes.length; index += 1) {
        const previous = nodes[index - 1]!
        const current = nodes[index]!
        expect(current.x - previous.x).toBeGreaterThanOrEqual(PERSON_NODE_WIDTH)
      }
    }
  })

  it('选中变化只影响节点和边的高亮，不改变布局签名', () => {
    const doc = createDemoDocument(NOW)
    const generations = deriveGenerations(doc)
    const base = buildFlowGraph(doc, generations, null)
    const selected = buildFlowGraph(doc, generations, 'p-mingzhe')

    expect(selected.signature).toBe(base.signature)
    expect(base.nodes.every((node) => node.data.selected === false)).toBe(true)
    const selectedNode = selected.nodes.find((node) => node.id === 'p-mingzhe')
    expect(selectedNode?.data.selected).toBe(true)
    expect(selectedNode?.data.isFounder).toBe(false)
    const founderNode = selected.nodes.find((node) => node.id === 'p-shouren')
    expect(founderNode?.data.isFounder).toBe(true)
    expect(selected.edges.some((edge) => edge.data?.active === true)).toBe(true)
  })

  it('新增成员后节点数与布局签名更新，且新节点位于正确的世次行', () => {
    const doc = createDemoDocument(NOW)
    const result = upsertPerson(
      doc,
      {
        profile: { name: '陈知远', gender: 'male', lifeStatus: 'living' },
        parentIds: { fatherId: 'p-mingzhe', motherId: 'p-jingyi' },
        spouseIds: [],
      },
      { now: NOW },
    )
    const generations = deriveGenerations(result.document)
    const before = buildFlowGraph(doc, deriveGenerations(doc), null)
    const after = buildFlowGraph(result.document, generations, result.personId)

    expect(after.nodes).toHaveLength(15)
    expect(after.edges).toHaveLength(14)
    expect(after.signature).not.toBe(before.signature)
    const child = after.nodes.find((node) => node.id === result.personId)
    const sibling = after.nodes.find((node) => node.id === 'p-zhixing')
    expect(child?.position.y).toBe(sibling?.position.y)
    expect(child?.position.y).toBeGreaterThanOrEqual(PERSON_NODE_HEIGHT)
  })

  it('空族谱和单人族谱也能安全布局', () => {
    const doc = createDemoDocument(NOW)
    const emptyDoc = { ...doc, persons: [], unions: [], childLinks: [] }
    const emptyGraph = buildFlowGraph(emptyDoc, new Map(), null)
    expect(emptyGraph.nodes).toEqual([])
    expect(emptyGraph.edges).toEqual([])

    const single = {
      ...doc,
      meta: { ...doc.meta, founderId: 'p-shouren' },
      persons: doc.persons.filter((person) => person.id === 'p-shouren'),
      unions: [],
      childLinks: [],
    }
    const singleGraph = buildFlowGraph(single, new Map([['p-shouren', 1]]), 'p-shouren')
    expect(singleGraph.nodes).toHaveLength(1)
    expect(singleGraph.edges).toEqual([])
    expect(singleGraph.nodes[0]?.data.isFounder).toBe(true)
  })
})
