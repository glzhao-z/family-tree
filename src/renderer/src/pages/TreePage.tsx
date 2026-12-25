import { useCallback, useEffect, useMemo, useRef } from 'react'
import {
  Background,
  BackgroundVariant,
  Controls,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useStore,
  type EdgeTypes,
  type NodeTypes,
} from '@xyflow/react'
import { Plus, Sprout } from 'lucide-react'
import { getFounder } from '@shared/relations'
import { toChineseNumber, type GenerationMap } from '@shared/generations'
import type { FamilyBookDocument } from '@shared/types'
import { PersonDetail } from '@renderer/components/PersonDetail'
import { PersonSearch } from '@renderer/components/PersonSearch'
import { DescentEdge, UnionEdge } from '@renderer/components/tree/FamilyEdges'
import { PersonNode } from '@renderer/components/tree/PersonNode'
import {
  buildFlowGraph,
  PERSON_NODE_HEIGHT,
  PERSON_NODE_WIDTH,
} from '@renderer/lib/treeLayout'

export interface TreeFocusRequest {
  personId: string
  token: number
}

interface TreePageProps {
  document: FamilyBookDocument
  generations: GenerationMap
  selectedId: string | null
  focusRequest: TreeFocusRequest | null
  onFocusHandled: () => void
  onSelectPerson: (personId: string | null) => void
  onAddPerson: () => void
  onEditPerson: (personId: string) => void
  onDeletePerson: (personId: string) => void
}

const NODE_TYPES = {
  person: PersonNode,
} satisfies NodeTypes

const EDGE_TYPES = {
  descent: DescentEdge,
  union: UnionEdge,
} satisfies EdgeTypes

const FIT_VIEW_OPTIONS = { padding: 0.2, duration: 360, maxZoom: 1 }

export function TreePage(props: TreePageProps) {
  return (
    <ReactFlowProvider>
      <TreeWorkspace {...props} />
    </ReactFlowProvider>
  )
}

function TreeWorkspace({
  document,
  generations,
  selectedId,
  focusRequest,
  onFocusHandled,
  onSelectPerson,
  onAddPerson,
  onEditPerson,
  onDeletePerson,
}: TreePageProps) {
  const flow = useReactFlow()
  // 受控 nodes 不经过 onNodesChange，React Flow 不会把测量结果写回 userNode，
  // 因此直接检查内部 nodeLookup 的尺寸与句柄测量结果来判断是否可以 fitView。
  const nodesReady = useStore((state) => {
    if (state.nodeLookup.size === 0) return false
    for (const node of state.nodeLookup.values()) {
      if (node.hidden) continue
      if (!node.measured.width || !node.measured.height) return false
      if (!node.internals.handleBounds) return false
    }
    return true
  })
  const lastFitSignature = useRef<string | null>(null)
  const handledFocusToken = useRef<number | null>(null)

  const graph = useMemo(
    () => buildFlowGraph(document, generations, selectedId),
    [document, generations, selectedId],
  )

  const founder = getFounder(document)
  const memberCount = document.persons.length
  const generationCount =
    generations.size > 0 ? Math.max(...Array.from(generations.values())) : 0

  const subtitle =
    memberCount === 0
      ? '尚未录入成员，从第一位家人开始记录。'
      : [
          founder ? `以 ${founder.name} 为始祖` : '尚未指定始祖',
          `${toChineseNumber(generationCount)}世传承`,
          `${memberCount} 位成员`,
        ].join(' · ')

  const focusPerson = useCallback(
    (personId: string) => {
      const node = flow.getNode(personId)
      if (!node) return
      const zoom = Math.min(1.1, Math.max(flow.getZoom(), 0.82))
      void flow.setCenter(
        node.position.x + PERSON_NODE_WIDTH / 2,
        node.position.y + PERSON_NODE_HEIGHT / 2,
        { zoom, duration: 360 },
      )
    },
    [flow],
  )

  const handleChoose = useCallback(
    (personId: string) => {
      onSelectPerson(personId)
      focusPerson(personId)
    },
    [focusPerson, onSelectPerson],
  )

  const handleSelectRelated = useCallback(
    (personId: string) => {
      onSelectPerson(personId)
      focusPerson(personId)
    },
    [focusPerson, onSelectPerson],
  )

  useEffect(() => {
    if (!nodesReady) {
      // 节点新增/删除或尺寸重新测量期间，下一次 ready 时重新适配画布。
      lastFitSignature.current = null
      return
    }
    if (graph.nodes.length === 0) return
    if (focusRequest) {
      lastFitSignature.current = graph.signature
      return
    }
    if (lastFitSignature.current === graph.signature) return
    lastFitSignature.current = graph.signature
    void flow.fitView(FIT_VIEW_OPTIONS)
  }, [flow, focusRequest, graph.nodes.length, graph.signature, nodesReady])

  useEffect(() => {
    if (!focusRequest || !nodesReady) return
    if (handledFocusToken.current === focusRequest.token) return
    handledFocusToken.current = focusRequest.token

    const target = flow.getNode(focusRequest.personId)
    if (target) {
      const zoom = Math.min(1.1, Math.max(flow.getZoom(), 0.82))
      void flow.setCenter(
        target.position.x + PERSON_NODE_WIDTH / 2,
        target.position.y + PERSON_NODE_HEIGHT / 2,
        { zoom, duration: 360 },
      )
    } else {
      void flow.fitView(FIT_VIEW_OPTIONS)
    }
    onFocusHandled()
  }, [flow, focusRequest, nodesReady, onFocusHandled])

  return (
    <div className="tree-page">
      <header className="page-header">
        <div className="page-header__copy">
          <p className="eyebrow">FAMILY ARCHIVE · 世系图</p>
          <h1 className="page-title">{document.meta.name || '未命名族谱'}</h1>
          <p className="page-subtitle">{subtitle}</p>
        </div>
        <div className="page-header__actions">
          <PersonSearch persons={document.persons} generations={generations} onChoose={handleChoose} />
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

      <div className="tree-layout">
        <section className="tree-canvas-card" aria-label="家族世系图">
          {document.persons.length === 0 ? (
            <EmptyFamilyTree onAdd={onAddPerson} />
          ) : (
            <>
              <ReactFlow
                nodes={graph.nodes}
                edges={graph.edges}
                nodeTypes={NODE_TYPES}
                edgeTypes={EDGE_TYPES}
                minZoom={0.28}
                maxZoom={1.5}
                nodesDraggable={false}
                nodesConnectable={false}
                elementsSelectable={false}
                nodesFocusable={false}
                edgesFocusable={false}
                zoomOnDoubleClick={false}
                proOptions={{ hideAttribution: true }}
                onNodeClick={(_event, node) => onSelectPerson(node.id)}
                fitViewOptions={FIT_VIEW_OPTIONS}
              >
                <Background
                  variant={BackgroundVariant.Dots}
                  gap={22}
                  size={1.2}
                  color="#d7c8b1"
                />
                <Controls showInteractive={false} fitViewOptions={FIT_VIEW_OPTIONS} />
              </ReactFlow>
              <div className="tree-hint" aria-hidden="true">
                点击人物查看档案 · 拖拽平移 · 滚轮缩放
              </div>
            </>
          )}
        </section>

        <PersonDetail
          document={document}
          generations={generations}
          personId={selectedId}
          onSelectRelated={handleSelectRelated}
          onEdit={onEditPerson}
          onDelete={onDeletePerson}
          onClose={() => onSelectPerson(null)}
        />
      </div>
    </div>
  )
}

function EmptyFamilyTree({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="empty-state">
      <div className="empty-state__mark" aria-hidden="true">
        <Sprout size={28} strokeWidth={1.5} />
      </div>
      <h2 className="empty-state__title">谱牒尚空</h2>
      <p className="empty-state__text">从第一位家人开始，记录姓名、生卒与来处。</p>
      <button type="button" className="btn btn--primary" onClick={onAdd}>
        <Plus size={17} strokeWidth={2} />
        添加第一位成员
      </button>
    </div>
  )
}
