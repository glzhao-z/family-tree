import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { deriveGenerations } from '@shared/generations'
import type { FamilyLibrarySnapshot } from '@shared/ipc'
import { findPerson, getChildrenEntries, getParentEntries, getSpouseIds } from '@shared/relations'
import type {
  CreateFamilyBookInput,
  FamilyBookDocument,
  FamilyBookSummary,
  PersonEditorInput,
} from '@shared/types'
import { ConfirmDialog } from '@renderer/components/ConfirmDialog'
import { FamilySettingsModal } from '@renderer/components/FamilySettingsModal'
import { GateCover } from '@renderer/components/GateCover'
import { MemberFormModal } from '@renderer/components/MemberFormModal'
import {
  FatalScreen,
  LoadingScreen,
  ToastViewport,
  type ToastMessage,
} from '@renderer/components/Overlays'
import { TopBar, type TopBarSection } from '@renderer/components/TopBar'
import { unwrap, toErrorMessage } from '@renderer/lib/api'
import { MembersPage } from '@renderer/pages/MembersPage'
import { TreePage, type TreeFocusRequest } from '@renderer/pages/TreePage'

type LoadState = 'loading' | 'ready' | 'error'
type WorkspaceView = 'tree' | 'members'
type MemberFormState = { mode: 'create' } | { mode: 'edit'; personId: string }

export function App() {
  const [tree, setTree] = useState<FamilyBookDocument | null>(null)
  const [books, setBooks] = useState<FamilyBookSummary[]>([])
  const [loadState, setLoadState] = useState<LoadState>('loading')
  const [startupError, setStartupError] = useState<string | null>(null)
  const [isHome, setIsHome] = useState(true)
  const [view, setView] = useState<WorkspaceView>('tree')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [focusRequest, setFocusRequest] = useState<TreeFocusRequest | null>(null)
  const [formState, setFormState] = useState<MemberFormState | null>(null)
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [toasts, setToasts] = useState<ToastMessage[]>([])

  const toastSequence = useRef(0)
  const focusSequence = useRef(0)

  const pushToast = useCallback((message: string, tone: ToastMessage['tone'] = 'success') => {
    toastSequence.current += 1
    const id = toastSequence.current
    setToasts((current) => [...current.slice(-2), { id, tone, message }])
    window.setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id))
    }, 3200)
  }, [])

  const syncBookSummary = useCallback((document: FamilyBookDocument) => {
    setBooks((current) =>
      current.map((book) =>
        book.id === document.meta.id
          ? {
              ...book,
              name: document.meta.name,
              memberCount: document.persons.length,
              updatedAt: document.meta.updatedAt,
            }
          : book,
      ),
    )
  }, [])

  const applyLibrarySnapshot = useCallback((snapshot: FamilyLibrarySnapshot) => {
    setTree(snapshot.document)
    setBooks(snapshot.books)
    setSelectedId(snapshot.document.meta.founderId ?? snapshot.document.persons[0]?.id ?? null)
    setSearchQuery('')
    setFocusRequest(null)
    setFormState(null)
    setDeleteTargetId(null)
  }, [])

  const applyLoadedLibrary = useCallback(
    (snapshot: FamilyLibrarySnapshot) => {
      applyLibrarySnapshot(snapshot)
      setView('tree')
      setIsHome(true)
      setStartupError(null)
      setLoadState('ready')
    },
    [applyLibrarySnapshot],
  )

  const applyLoadError = useCallback((error: unknown) => {
    setTree(null)
    setBooks([])
    setStartupError(toErrorMessage(error))
    setLoadState('error')
  }, [])

  const loadLibrary = useCallback(() => {
    unwrap(window.familyApi.getLibrary()).then(applyLoadedLibrary, applyLoadError)
  }, [applyLoadError, applyLoadedLibrary])

  useEffect(() => {
    let active = true
    unwrap(window.familyApi.getLibrary()).then(
      (snapshot) => {
        if (active) applyLoadedLibrary(snapshot)
      },
      (error: unknown) => {
        if (active) applyLoadError(error)
      },
    )
    return () => {
      active = false
    }
  }, [applyLoadError, applyLoadedLibrary])

  const handleRetry = useCallback(() => {
    setLoadState('loading')
    setStartupError(null)
    loadLibrary()
  }, [loadLibrary])

  useEffect(() => {
    document.title = tree?.meta.name ? `${tree.meta.name} · 宗谱` : '宗谱 · 族谱'
  }, [tree?.meta.name])

  const generations = useMemo(
    () => (tree ? deriveGenerations(tree) : new Map<string, number>()),
    [tree],
  )

  const handleSelectPerson = useCallback((personId: string | null) => {
    setSelectedId(personId)
  }, [])

  const handleFocusHandled = useCallback(() => {
    setFocusRequest(null)
  }, [])

  const handleEnterFromGate = useCallback(() => {
    setIsHome(false)
  }, [])

  const handleNavigate = useCallback(
    (section: TopBarSection) => {
      if (section === 'home') {
        setIsHome(true)
        setSearchQuery('')
        setFocusRequest(null)
        return
      }
      if (isHome || view !== section) {
        setView(section)
        setSearchQuery('')
        setFocusRequest(null)
      }
      setIsHome(false)
    },
    [isHome, view],
  )

  const handleSearchChoose = useCallback((personId: string) => {
    focusSequence.current += 1
    setSelectedId(personId)
    setIsHome(false)
    setView('tree')
    setSearchQuery('')
    setFocusRequest({ personId, token: focusSequence.current })
  }, [])

  const handleClearSearch = useCallback(() => {
    setSearchQuery('')
  }, [])

  const handleViewInTree = useCallback((personId: string) => {
    focusSequence.current += 1
    setSelectedId(personId)
    setIsHome(false)
    setView('tree')
    setSearchQuery('')
    setFocusRequest({ personId, token: focusSequence.current })
  }, [])

  const handleSwitchBook = useCallback(
    async (bookId: string): Promise<void> => {
      if (!tree || bookId === tree.meta.id) return
      const snapshot = await unwrap(window.familyApi.switchBook(bookId))
      applyLibrarySnapshot(snapshot)
      pushToast(`已切换到「${snapshot.document.meta.name}」`)
    },
    [applyLibrarySnapshot, pushToast, tree],
  )

  const handleCreateBook = useCallback(
    async (input: CreateFamilyBookInput): Promise<void> => {
      const snapshot = await unwrap(window.familyApi.createBook(input))
      applyLibrarySnapshot(snapshot)
      pushToast(`已添加族系「${snapshot.document.meta.name}」`)
    },
    [applyLibrarySnapshot, pushToast],
  )

  const handleOpenDataFolder = useCallback(async (): Promise<void> => {
    await unwrap(window.familyApi.openDataFolder())
  }, [])

  const handleOpenDataFolderAction = useCallback(() => {
    void handleOpenDataFolder().catch((error: unknown) => {
      pushToast(toErrorMessage(error), 'error')
    })
  }, [handleOpenDataFolder, pushToast])

  const openSettings = useCallback(() => setSettingsOpen(true), [])
  const closeSettings = useCallback(() => setSettingsOpen(false), [])
  const openCreateForm = useCallback(() => setFormState({ mode: 'create' }), [])
  const openEditForm = useCallback((personId: string) => {
    setFormState({ mode: 'edit', personId })
  }, [])
  const openDeleteDialog = useCallback((personId: string) => {
    setDeleteTargetId(personId)
  }, [])

  const handleFormSubmit = async (input: PersonEditorInput): Promise<void> => {
    if (!tree || !formState) return
    setSaving(true)
    try {
      if (formState.mode === 'edit') {
        const result = await unwrap(
          window.familyApi.upsertPerson({ ...input, personId: formState.personId }),
        )
        setTree(result.document)
        syncBookSummary(result.document)
        setSelectedId(result.personId)
        pushToast('人物档案已更新')
      } else {
        const result = await unwrap(window.familyApi.upsertPerson(input))
        setTree(result.document)
        syncBookSummary(result.document)
        setSelectedId(result.personId)
        pushToast('新成员已录入族谱')
      }
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteConfirm = async (): Promise<void> => {
    if (!tree || !deleteTargetId) return
    const targetId = deleteTargetId
    const targetName = findPerson(tree, targetId)?.name ?? '该成员'
    setSaving(true)
    try {
      const result = await unwrap(window.familyApi.removePerson(targetId))
      setTree(result.document)
      syncBookSummary(result.document)
      setSelectedId((current) =>
        current === targetId
          ? (result.document.meta.founderId ?? result.document.persons[0]?.id ?? null)
          : current,
      )
      pushToast(`已将「${targetName}」移出族谱`)
    } finally {
      setSaving(false)
    }
  }

  if (loadState === 'loading') {
    return (
      <div className="app app--immersion">
        <TopBar mode="loading" familyName="族谱" statusLabel="正在载入…" statusTone="busy" />
        <LoadingScreen />
      </div>
    )
  }

  if (loadState === 'error' || !tree) {
    return (
      <div className="app app--immersion">
        <TopBar mode="error" familyName="族谱" statusLabel="数据未载入" statusTone="error" />
        <FatalScreen
          message={startupError ?? '族谱数据不可用。'}
          onRetry={handleRetry}
          onOpenFolder={handleOpenDataFolder}
        />
      </div>
    )
  }

  const formPerson =
    formState?.mode === 'edit' && tree ? findPerson(tree, formState.personId) : undefined
  const showFormModal = formState !== null && (formState.mode === 'create' || Boolean(formPerson))
  const deleteTarget = deleteTargetId ? findPerson(tree, deleteTargetId) : undefined

  let deleteDescription = ''
  if (deleteTarget) {
    const spouseCount = getSpouseIds(tree, deleteTarget.id).length
    const parentCount = getParentEntries(tree, deleteTarget.id).length
    const childCount = getChildrenEntries(tree, deleteTarget.id).length
    const related = [
      spouseCount > 0 ? `${spouseCount} 位配偶` : null,
      parentCount > 0 ? `${parentCount} 位父母` : null,
      childCount > 0 ? `${childCount} 位子女` : null,
    ].filter((part): part is string => Boolean(part))

    deleteDescription =
      related.length > 0
        ? `「${deleteTarget.name}」的${related.join('、')}不会被删除，但相关关系将被解除。`
        : `「${deleteTarget.name}」当前没有记录中的亲属关系，移出后将从族谱中消失。`
  }

  const familyName = tree.meta.name || '未命名族谱'
  const activeBookId = tree.meta.id
  const statusLabel = saving ? '正在保存…' : '已保存至本机'
  const statusTone = saving ? 'busy' : 'ok'

  return (
    <div className="app">
      {isHome ? (
        <GateCover
          familyName={familyName}
          books={books}
          activeBookId={activeBookId}
          onSwitchBook={handleSwitchBook}
          onOpenSettings={openSettings}
          onEnter={handleEnterFromGate}
        />
      ) : (
        <>
          <TopBar
            mode="ready"
            statusLabel={statusLabel}
            statusTone={statusTone}
            activeSection={view}
            memberCount={tree.persons.length}
            books={books}
            activeBookId={activeBookId}
            onSwitchBook={handleSwitchBook}
            onOpenSettings={openSettings}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            persons={tree.persons}
            generations={generations}
            onSearchChoose={handleSearchChoose}
            onNavigate={handleNavigate}
            onAddPerson={openCreateForm}
            onOpenDataFolder={handleOpenDataFolderAction}
          />
          <div className="workspace">
            <main className="main">
              {view === 'tree' ? (
                <TreePage
                  key={activeBookId}
                  document={tree}
                  generations={generations}
                  selectedId={selectedId}
                  focusRequest={focusRequest}
                  onFocusHandled={handleFocusHandled}
                  onSelectPerson={handleSelectPerson}
                  onAddPerson={openCreateForm}
                  onEditPerson={openEditForm}
                  onDeletePerson={openDeleteDialog}
                />
              ) : (
                <MembersPage
                  key={activeBookId}
                  document={tree}
                  generations={generations}
                  searchQuery={searchQuery}
                  onClearSearch={handleClearSearch}
                  onAddPerson={openCreateForm}
                  onEditPerson={openEditForm}
                  onDeletePerson={openDeleteDialog}
                  onViewInTree={handleViewInTree}
                />
              )}
            </main>
          </div>
        </>
      )}

      <ToastViewport messages={toasts} />

      {showFormModal && formState && (
        <MemberFormModal
          key={formState.mode === 'edit' ? `edit-${formState.personId}` : 'create'}
          mode={formState.mode}
          tree={tree}
          person={formPerson}
          onClose={() => setFormState(null)}
          onSubmit={handleFormSubmit}
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          key={deleteTarget.id}
          title={`移出「${deleteTarget.name}」？`}
          description={deleteDescription}
          note="此操作会立即保存，应用内暂不提供撤销。"
          confirmLabel="移出族谱"
          onConfirm={handleDeleteConfirm}
          onClose={() => setDeleteTargetId(null)}
        />
      )}

      {settingsOpen && (
        <FamilySettingsModal
          activeBookId={activeBookId}
          books={books}
          onClose={closeSettings}
          onSwitchBook={handleSwitchBook}
          onCreateBook={handleCreateBook}
        />
      )}
    </div>
  )
}
