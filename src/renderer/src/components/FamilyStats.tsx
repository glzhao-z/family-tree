import type { GenerationMap } from '@shared/generations'
import type { FamilyBookDocument } from '@shared/types'

interface FamilyStatsProps {
  document: FamilyBookDocument
  generations: GenerationMap
}

export function FamilyStats({ document, generations }: FamilyStatsProps) {
  const generationCount = generations.size > 0 ? Math.max(...Array.from(generations.values())) : 0
  const memberCount = document.persons.length
  const familyCount = document.unions.length

  return (
    <div className="family-stats" role="group" aria-label="家族概览">
      <div className="family-stat">
        <strong className="family-stat__value">{generationCount}</strong>
        <span className="family-stat__label">世次</span>
      </div>
      <div className="family-stat">
        <strong className="family-stat__value">{memberCount}</strong>
        <span className="family-stat__label">成员</span>
      </div>
      <div className="family-stat">
        <strong className="family-stat__value">{familyCount}</strong>
        <span className="family-stat__label">家庭</span>
      </div>
    </div>
  )
}
