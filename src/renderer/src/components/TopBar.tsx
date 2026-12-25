import { FolderOpen, Home, Network, Plus, Users } from 'lucide-react'
import type { GenerationMap } from '@shared/generations'
import type { Person } from '@shared/types'
import { TopBarSearch } from './TopBarSearch'

export type TopBarSection = 'home' | 'tree' | 'members'
export type TopBarStatusTone = 'ok' | 'busy' | 'error'

interface TopBarBaseProps {
  familyName: string
  statusLabel: string
  statusTone?: TopBarStatusTone
}

interface TopBarStaticProps extends TopBarBaseProps {
  mode: 'loading' | 'error'
}

interface TopBarReadyProps extends TopBarBaseProps {
  mode: 'ready'
  activeSection: TopBarSection
  memberCount: number
  searchQuery: string
  onSearchChange: (value: string) => void
  persons: Person[]
  generations: GenerationMap
  onSearchChoose: (personId: string) => void
  onNavigate: (section: TopBarSection) => void
  onAddPerson: () => void
  onOpenDataFolder: () => void
}

export type TopBarProps = TopBarStaticProps | TopBarReadyProps

function BrandContent({ familyName }: { familyName: string }) {
  return (
    <>
      <span className="seal-mark seal-mark--tiny" aria-hidden="true">
        谱
      </span>
      <span className="topbar__app">宗谱</span>
      <span className="topbar__divider" aria-hidden="true" />
      <span className="topbar__family">{familyName}</span>
    </>
  )
}

function Status({ tone, label }: { tone: TopBarStatusTone; label: string }) {
  return (
    <div className="topbar__status" role="status" aria-live="polite">
      <span className={`topbar__dot topbar__dot--${tone}`} aria-hidden="true" />
      <span className="topbar__status-label">{label}</span>
    </div>
  )
}

export function TopBar(props: TopBarProps) {
  const platform = window.familyApi.platform

  if (props.mode !== 'ready') {
    return (
      <header className="topbar" data-platform={platform} data-testid="app-topbar">
        <div className="topbar__brand topbar__brand--static">
          <BrandContent familyName={props.familyName} />
        </div>
        <div className="topbar__spacer" />
        <Status tone={props.statusTone ?? 'ok'} label={props.statusLabel} />
      </header>
    )
  }

  const {
    familyName,
    statusLabel,
    statusTone = 'ok',
    activeSection,
    memberCount,
    searchQuery,
    onSearchChange,
    persons,
    generations,
    onSearchChoose,
    onNavigate,
    onAddPerson,
    onOpenDataFolder,
  } = props
  const isHome = activeSection === 'home'
  const searchMode = activeSection === 'members' ? 'members' : 'tree'

  return (
    <header className="topbar" data-platform={platform} data-testid="app-topbar">
      <button
        type="button"
        className="topbar__brand"
        onClick={() => onNavigate('home')}
        title={isHome ? '当前位于首页' : '返回首页'}
        aria-label={isHome ? `${familyName}，当前位于首页` : '返回首页'}
      >
        <BrandContent familyName={familyName} />
      </button>

      <nav className="topbar__nav" aria-label="主导航">
        <button
          type="button"
          className={`topbar__tab${activeSection === 'home' ? ' is-active' : ''}`}
          aria-current={activeSection === 'home' ? 'page' : undefined}
          onClick={() => onNavigate('home')}
          data-testid="topbar-home-tab"
        >
          <Home size={15} strokeWidth={1.8} aria-hidden="true" />
          <span>首页</span>
        </button>
        <button
          type="button"
          className={`topbar__tab${activeSection === 'tree' ? ' is-active' : ''}`}
          aria-current={activeSection === 'tree' ? 'page' : undefined}
          onClick={() => onNavigate('tree')}
          data-testid="topbar-tree-tab"
        >
          <Network size={15} strokeWidth={1.8} aria-hidden="true" />
          <span>世系图</span>
        </button>
        <button
          type="button"
          className={`topbar__tab${activeSection === 'members' ? ' is-active' : ''}`}
          aria-current={activeSection === 'members' ? 'page' : undefined}
          onClick={() => onNavigate('members')}
          data-testid="topbar-members-tab"
        >
          <Users size={15} strokeWidth={1.8} aria-hidden="true" />
          <span>成员名录</span>
          <span className="topbar__count">{memberCount}</span>
        </button>
      </nav>

      <div className="topbar__spacer" />

      {!isHome && (
        <div className="topbar__actions">
          <TopBarSearch
            mode={searchMode}
            value={searchQuery}
            onChange={onSearchChange}
            persons={persons}
            generations={generations}
            onChoosePerson={onSearchChoose}
          />
          <button
            type="button"
            className="btn btn--primary btn--small topbar__add"
            onClick={onAddPerson}
            data-testid="add-member-button"
          >
            <Plus size={16} strokeWidth={2} />
            添加成员
          </button>
          <button
            type="button"
            className="icon-button topbar__icon-button"
            title="打开数据文件夹"
            aria-label="打开数据文件夹"
            onClick={onOpenDataFolder}
            data-testid="open-data-folder-button"
          >
            <FolderOpen size={16} strokeWidth={1.8} />
          </button>
        </div>
      )}

      <Status tone={statusTone} label={statusLabel} />
    </header>
  )
}
