import { getStraightPath, type EdgeProps } from '@xyflow/react'
import type { DescentFlowEdge, UnionFlowEdge } from '@renderer/lib/treeLayout'

function buildDescentPath(
  sourceX: number,
  sourceY: number,
  targetX: number,
  targetY: number,
): string {
  const dx = targetX - sourceX
  const dy = targetY - sourceY
  if (Math.abs(dx) < 0.5 || Math.abs(dy) < 1) {
    return `M ${sourceX} ${sourceY} L ${targetX} ${targetY}`
  }

  const midY = sourceY + dy / 2
  const radius = Math.max(0, Math.min(18, Math.abs(dx) / 2, Math.abs(dy) / 2))
  if (radius < 0.5) {
    return `M ${sourceX} ${sourceY} L ${sourceX} ${midY} L ${targetX} ${midY} L ${targetX} ${targetY}`
  }

  const direction = dx > 0 ? 1 : -1
  return [
    `M ${sourceX} ${sourceY}`,
    `L ${sourceX} ${midY - radius}`,
    `Q ${sourceX} ${midY} ${sourceX + direction * radius} ${midY}`,
    `L ${targetX - direction * radius} ${midY}`,
    `Q ${targetX} ${midY} ${targetX} ${midY + radius}`,
    `L ${targetX} ${targetY}`,
  ].join(' ')
}

export function DescentEdge({
  sourceX,
  sourceY,
  targetX,
  targetY,
  data,
}: EdgeProps<DescentFlowEdge>) {
  const path = buildDescentPath(sourceX, sourceY, targetX, targetY)
  const active = Boolean(data?.active)

  return (
    <g className={`edge-descent${active ? ' is-active' : ''}`}>
      <path className="edge-descent__path" d={path} fill="none" />
      <circle className="edge-descent__dot" cx={sourceX} cy={sourceY} r={2.6} />
      <circle className="edge-descent__dot" cx={targetX} cy={targetY} r={2.6} />
    </g>
  )
}

export function UnionEdge({ sourceX, sourceY, targetX, targetY, data }: EdgeProps<UnionFlowEdge>) {
  const [path] = getStraightPath({ sourceX, sourceY, targetX, targetY })
  const active = Boolean(data?.active)
  const kind = data?.kind ?? 'unknown'
  const midpointX = (sourceX + targetX) / 2
  const midpointY = (sourceY + targetY) / 2

  return (
    <g className={`edge-union edge-union--${kind}${active ? ' is-active' : ''}`}>
      <path className="edge-union__path" d={path} fill="none" />
      <circle className="edge-union__ring" cx={midpointX} cy={midpointY} r={4.6} />
      <circle className="edge-union__core" cx={midpointX} cy={midpointY} r={1.8} />
    </g>
  )
}
