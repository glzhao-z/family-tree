import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Plus, X } from 'lucide-react'
import type { CreateFamilyBookInput, FamilyBookSummary } from '@shared/types'
import { toErrorMessage } from '@renderer/lib/api'

interface FamilySettingsModalProps {
  activeBookId: string
  books: FamilyBookSummary[]
  onClose: () => void
  onSwitchBook: (bookId: string) => Promise<void>
  onCreateBook: (input: CreateFamilyBookInput) => Promise<void>
}

export function FamilySettingsModal({
  activeBookId,
  books,
  onClose,
  onSwitchBook,
  onCreateBook,
}: FamilySettingsModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const nameInputRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState('')
  const [founderName, setFounderName] = useState('')
  const [description, setDescription] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [switchingId, setSwitchingId] = useState<string | null>(null)

  const busy = submitting || switchingId !== null

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (!dialog.open) dialog.showModal()
    nameInputRef.current?.focus()
    return () => {
      if (dialog.open) dialog.close()
    }
  }, [])

  const requestClose = (): void => {
    if (!busy) onClose()
  }

  const handleSwitch = async (bookId: string): Promise<void> => {
    if (busy || bookId === activeBookId) return
    setSwitchingId(bookId)
    setActionError(null)
    try {
      await onSwitchBook(bookId)
      onClose()
    } catch (cause) {
      setActionError(toErrorMessage(cause))
      setSwitchingId(null)
    }
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (busy) return

    const trimmedName = name.trim()
    if (!trimmedName) {
      setNameError('请填写族系名称。')
      return
    }

    setSubmitting(true)
    setFormError(null)
    try {
      await onCreateBook({
        name: trimmedName,
        founderName: founderName.trim() || undefined,
        description: description.trim() || undefined,
      })
      onClose()
    } catch (cause) {
      setFormError(toErrorMessage(cause))
      setSubmitting(false)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="modal modal--settings"
      aria-labelledby="family-settings-title"
      data-testid="family-settings-dialog"
      onCancel={(event) => {
        event.preventDefault()
        requestClose()
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) requestClose()
      }}
    >
      <div className="family-settings">
        <header className="modal__header">
          <div>
            <p className="modal__eyebrow">FAMILY LINES · 族系</p>
            <h2 id="family-settings-title" className="modal__title">
              族系设置
            </h2>
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={requestClose}
            disabled={busy}
            aria-label="关闭"
          >
            <X size={20} strokeWidth={1.8} />
          </button>
        </header>

        <div className="modal__body">
          <p className="family-settings__intro">
            每个族系对应一份独立宗谱。可在这里添加新的族系，或切换当前族系；切换后会保留当前所在页面。
          </p>

          {actionError && (
            <div className="form-error" role="alert">
              {actionError}
            </div>
          )}

          <section className="family-settings__section" aria-labelledby="family-list-title">
            <div className="form-section__heading">
              <h3 id="family-list-title">已存在族系</h3>
              <span>共 {books.length} 个</span>
            </div>
            <ul className="family-list">
              {books.map((book) => {
                const isActive = book.id === activeBookId
                return (
                  <li
                    key={book.id}
                    className={`family-list__item${isActive ? ' is-active' : ''}`}
                    data-testid="family-row"
                  >
                    <div className="family-list__main">
                      <span className="family-list__name">{book.name}</span>
                      <span className="family-list__meta">
                        {book.memberCount > 0 ? `${book.memberCount} 位成员` : '尚无成员'}
                      </span>
                    </div>
                    {isActive ? (
                      <span className="mini-seal" data-testid="family-current-badge">
                        当前
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="btn btn--secondary btn--small"
                        onClick={() => void handleSwitch(book.id)}
                        disabled={busy}
                        data-testid={`family-switch-${book.id}`}
                      >
                        {switchingId === book.id ? '切换中…' : '切换'}
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>

          <section className="family-settings__section" aria-labelledby="family-add-title">
            <div className="form-section__heading">
              <h3 id="family-add-title">添加族系</h3>
              <span>创建后自动切换</span>
            </div>

            {formError && (
              <div className="form-error" role="alert">
                {formError}
              </div>
            )}

            <form
              className="family-add-form"
              onSubmit={(event) => void handleSubmit(event)}
              noValidate
            >
              <div className="form-grid">
                <div className={`field field--half${nameError ? ' has-error' : ''}`}>
                  <label htmlFor="family-name">
                    族系名称 <span className="field__required">*</span>
                  </label>
                  <input
                    ref={nameInputRef}
                    id="family-name"
                    data-testid="family-name-input"
                    type="text"
                    maxLength={40}
                    placeholder="例如：赵氏宗谱"
                    value={name}
                    disabled={busy}
                    aria-invalid={Boolean(nameError)}
                    aria-describedby={nameError ? 'family-name-error' : undefined}
                    onChange={(event) => {
                      setName(event.target.value)
                      setNameError(null)
                      setFormError(null)
                    }}
                  />
                  {nameError && (
                    <p className="field__error" id="family-name-error">
                      {nameError}
                    </p>
                  )}
                </div>

                <div className="field field--half">
                  <label htmlFor="family-founder">始祖姓名（可选）</label>
                  <input
                    id="family-founder"
                    data-testid="family-founder-input"
                    type="text"
                    maxLength={40}
                    placeholder="可稍后在族谱中添加"
                    value={founderName}
                    disabled={busy}
                    onChange={(event) => setFounderName(event.target.value)}
                  />
                </div>

                <div className="field field--full">
                  <label htmlFor="family-description">简介（可选）</label>
                  <textarea
                    id="family-description"
                    data-testid="family-description-input"
                    rows={2}
                    maxLength={400}
                    placeholder="一句话说明这一支族的来处"
                    value={description}
                    disabled={busy}
                    onChange={(event) => setDescription(event.target.value)}
                  />
                </div>
              </div>

              <div className="family-add-form__actions">
                <span className="family-add-form__hint">
                  新族系会立即写入本机，并切换为当前族系。
                </span>
                <button
                  type="submit"
                  className="btn btn--primary"
                  disabled={busy}
                  data-testid="create-family-button"
                >
                  <Plus size={16} strokeWidth={2} />
                  {submitting ? '正在创建…' : '添加族系'}
                </button>
              </div>
            </form>
          </section>
        </div>

        <footer className="modal__footer">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={requestClose}
            disabled={busy}
          >
            关闭
          </button>
        </footer>
      </div>
    </dialog>
  )
}
