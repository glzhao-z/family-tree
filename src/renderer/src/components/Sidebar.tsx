import { FolderOpen, Network, Users } from 'lucide-react'
import { getGenerationLabel, type GenerationMap } from '@shared/generations'
import type { FamilyBookDocument } from '@shared/types'

export type WorkspaceView = 'tree' | 'members'

interface SidebarProps {
  document: FamilyBookDocument
  generations: GenerationMap
  activeView: WorkspaceView
  onNavigate: (view: WorkspaceView) => void
  onOpenDataFolder: () => void
}

export function Sidebar({
  document,
  generations,
  activeView,
  onNavigate,
  onOpenDataFolder,
}: SidebarProps) {
  const generationCount =
    generations.size > 0 ? Math.max(...Array.from(generations.values())) : 0
  const memberCount = document.persons.length
  const familyCount = document.unions.length

  return (
    <aside className="sidebar">
      <div className="sidebar__inner">
        <div className="sidebar__eyebrow">谱牒</div>
        <nav className="sidebar__nav" aria-label="主导航">
          <button
            type="button"
            className={`nav-item${activeView === 'tree' ? ' is-active' : ''}`}
            aria-current={activeView === 'tree' ? 'page' : undefined}
            onClick={() => onNavigate('tree')}
          >
            <Network size={18} strokeWidth={1.7} />
            <span>世系图</span>
          </button>
          <button
            type="button"
            className={`nav-item${activeView === 'members' ? ' is-active' : ''}`}
            aria-current={activeView === 'members' ? 'page' : undefined}
            onClick={() => onNavigate('members')}
          >
            <Users size={18} strokeWidth={1.7} />
            <span>成员名录</span>
            <span className="nav-item__badge">{memberCount}</span>
          </button>
        </nav>

        <section className="sidebar__stats" aria-label="家族概览">
          <div className="sidebar__section-title">
            <span>家族概览</span>
            <span className="sidebar__section-rule" aria-hidden="true" />
          </div>
          <div className="sidebar__stat-grid">
            <div className="sidebar__stat">
              <strong>{generationCount}</strong>
              <span>世次</span>
            </div>
            <div className="sidebar__stat">
              <strong>{memberCount}</strong>
              <span>成员</span>
            </div>
            <div className="sidebar__stat">
              <strong>{familyCount}</strong>
              <span>家庭</span>
            </div>
          </div>
          {document.meta.description && (
            <p className="sidebar__description">{document.meta.description}</p>
          )}
          {generationCount > 0 && (
            <p className="sidebar__generation-note">
              谱系已延续至 {getGenerationLabel(generationCount)}
            </p>
          )}
        </section>

        <div className="sidebar__spacer" />

        <blockquote className="sidebar__quote">
          <span className="sidebar__quote-mark" aria-hidden="true">
            “
          </span>
          木有本，水有源；家有谱，世有序。
        </blockquote>

        <div className="sidebar__storage">
          <div className="sidebar__storage-line">
            <span className="sidebar__storage-dot" aria-hidden="true" />
            本机存储 · 自动保存
          </div>
          <button type="button" className="sidebar__folder" onClick={onOpenDataFolder}>
            <FolderOpen size={15} strokeWidth={1.7} />
            打开数据文件夹
          </button>
        </div>
      </div>
    </aside>
  )
}
