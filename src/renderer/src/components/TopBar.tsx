import { FolderOpen, Home, Network, Plus, Settings, Users } from 'lucide-react'
import type { GenerationMap } from '@shared/generations'
import type { FamilyBookSummary, Person } from '@shared/types'
import { FamilySwitcher } from './FamilySwitcher'
import { TopBarSearch } from './TopBarSearch'

export type TopBarSection = 'home' | 'tree' | 'members'
export type TopBarStatusTone = 'ok' | 'busy' | 'error'

interface TopBarBaseProps {
  statusLabel: string
  statusTone?: TopBarStatusTone
}

interface TopBarStaticProps extends TopBarBaseProps {
  mode: 'loading' | 'error'
  familyName: string
}

interface TopBarReadyProps extends TopBarBaseProps {
  mode: 'ready'
  activeSection: Exclude<TopBarSection, 'home'>
  memberCount: number
  books: FamilyBookSummary[]
  activeBookId: string
  onSwitchBook: (bookId: string) => Promise<void>
  onOpenSettings: () => void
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

function BrandMark() {
  return (
    <>
      <span className="seal-mark seal-mark--tiny" aria-hidden="true">
        谱
      </span>
      <span className="topbar__app">宗谱</span>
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
          <BrandMark />
          <span className="topbar__divider" aria-hidden="true" />
          <span className="topbar__family">{props.familyName}</span>
        </div>
        <div className="topbar__spacer" />
        <Status tone={props.statusTone ?? 'ok'} label={props.statusLabel} />
      </header>
    )
  }

  const {
    statusLabel,
    statusTone = 'ok',
    activeSection,
    memberCount,
    books,
    activeBookId,
    onSwitchBook,
    onOpenSettings,
    searchQuery,
    onSearchChange,
    persons,
    generations,
    onSearchChoose,
    onNavigate,
    onAddPerson,
    onOpenDataFolder,
  } = props
  const activeBookName = books.find((book) => book.id === activeBookId)?.name
  const searchMode = activeSection === 'members' ? 'members' : 'tree'

  return (
    <header className="topbar" data-platform={platform} data-testid="app-topbar">
      <div className="topbar__identity">
        <button
          type="button"
          className="topbar__brand"
          onClick={() => onNavigate('home')}
          title={activeBookName ? `返回首页 · ${activeBookName}` : '返回首页'}
          aria-label="返回宗谱首页"
        >
          <BrandMark />
        </button>

        <span className="topbar__divider" aria-hidden="true" />

        <FamilySwitcher
          books={books}
          activeBookId={activeBookId}
          onSwitchBook={onSwitchBook}
          onOpenSettings={onOpenSettings}
        />
      </div>

      <nav className="topbar__nav" aria-label="主导航">
        <button
          type="button"
          className="topbar__tab"
          onClick={() => onNavigate('home')}
          title="返回宗谱首页"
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

      <button
        type="button"
        className="icon-button topbar__icon-button topbar__settings-button"
        title="族系设置：添加或管理族系"
        aria-label="族系设置"
        onClick={onOpenSettings}
        data-testid="open-family-settings-button"
      >
        <Settings size={16} strokeWidth={1.8} />
      </button>

      <Status tone={statusTone} label={statusLabel} />
    </header>
  )
}
