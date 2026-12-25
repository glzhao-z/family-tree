import { Handle, Position, type NodeProps } from '@xyflow/react'
import type { PersonFlowNode } from '@renderer/lib/treeLayout'
import { Avatar } from '../Avatar'

export function PersonNode({ data }: NodeProps<PersonFlowNode>) {
  const { person, generationLabel, lifespan, placeLine, isFounder, selected } = data

  return (
    <div
      className={`person-node${selected ? ' is-selected' : ''}${isFounder ? ' is-founder' : ''}`}
      data-testid="person-node"
      data-person-id={person.id}
    >
      <Handle
        type="target"
        position={Position.Top}
        id="top"
        isConnectable={false}
        className="flow-handle"
      />
      <Handle
        type="source"
        position={Position.Bottom}
        id="bottom"
        isConnectable={false}
        className="flow-handle"
      />
      <Handle
        type="source"
        position={Position.Right}
        id="right"
        isConnectable={false}
        className="flow-handle"
      />
      <Handle
        type="target"
        position={Position.Left}
        id="left"
        isConnectable={false}
        className="flow-handle"
      />

      <div className="person-node__main">
        <Avatar person={person} size="sm" />
        <div className="person-node__identity">
          <span className="person-node__name">{person.name}</span>
          <span className="person-node__generation">
            {generationLabel}
            {person.courtesyName ? ` · 字${person.courtesyName}` : ''}
          </span>
        </div>
        {isFounder && <span className="person-node__founder">始祖</span>}
      </div>
      <div className="person-node__footer">
        <span className="person-node__life">{lifespan}</span>
        {placeLine && <span className="person-node__place">{placeLine}</span>}
      </div>
    </div>
  )
}
