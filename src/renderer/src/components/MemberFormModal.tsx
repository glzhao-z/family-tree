import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { X } from 'lucide-react'
import { formatPartialDateInput, isDeathBeforeBirth, parseDateInput } from '@shared/dates'
import { deriveGenerations, getGenerationLabel } from '@shared/generations'
import {
  comparePersonsByBirth,
  getAncestorIds,
  getDescendantIds,
  getParentSlots,
  getSpouseIds,
} from '@shared/relations'
import type {
  FamilyBookDocument,
  Gender,
  LifeStatus,
  PartialDate,
  Person,
  PersonEditorInput,
  PersonProfileInput,
} from '@shared/types'
import { toErrorMessage } from '@renderer/lib/api'
import {
  GENDER_OPTIONS,
  LIFE_STATUS_OPTIONS,
  trimToUndefined,
} from '@renderer/lib/format'
import { Avatar } from './Avatar'

type FieldErrorKey = 'name' | 'birthDate' | 'deathDate' | 'parents' | 'spouseIds'
type FieldErrors = Partial<Record<FieldErrorKey, string>>

interface MemberFormValues {
  name: string
  courtesyName: string
  gender: Gender
  lifeStatus: LifeStatus
  birthDate: string
  deathDate: string
  birthPlace: string
  ancestralHome: string
  residence: string
  occupation: string
  biography: string
  fatherId: string
  motherId: string
  spouseIds: string[]
}

interface MemberFormModalProps {
  mode: 'create' | 'edit'
  tree: FamilyBookDocument
  person?: Person
  onClose: () => void
  onSubmit: (input: PersonEditorInput) => Promise<void>
}

function initialValues(person: Person | undefined, tree: FamilyBookDocument): MemberFormValues {
  if (!person) {
    return {
      name: '',
      courtesyName: '',
      gender: 'unknown',
      lifeStatus: 'living',
      birthDate: '',
      deathDate: '',
      birthPlace: '',
      ancestralHome: '',
      residence: '',
      occupation: '',
      biography: '',
      fatherId: '',
      motherId: '',
      spouseIds: [],
    }
  }

  const slots = getParentSlots(tree, person.id)
  return {
    name: person.name,
    courtesyName: person.courtesyName ?? '',
    gender: person.gender,
    lifeStatus: person.lifeStatus,
    birthDate: formatPartialDateInput(person.birth),
    deathDate: formatPartialDateInput(person.death),
    birthPlace: person.birthPlace ?? '',
    ancestralHome: person.ancestralHome ?? '',
    residence: person.residence ?? '',
    occupation: person.occupation ?? '',
    biography: person.biography ?? '',
    fatherId: slots.fatherId ?? '',
    motherId: slots.motherId ?? '',
    spouseIds: getSpouseIds(tree, person.id),
  }
}

export function MemberFormModal({
  mode,
  tree,
  person,
  onClose,
  onSubmit,
}: MemberFormModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const isEdit = mode === 'edit'
  const [values, setValues] = useState<MemberFormValues>(() => initialValues(person, tree))
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (!dialog.open) dialog.showModal()
    return () => {
      if (dialog.open) dialog.close()
    }
  }, [])

  const generations = useMemo(() => deriveGenerations(tree), [tree])
  const personById = useMemo(
    () => new Map(tree.persons.map((item) => [item.id, item])),
    [tree.persons],
  )

  const orderedPersons = useMemo(
    () =>
      [...tree.persons].sort((a, b) => {
        const generationDiff = (generations.get(a.id) ?? 1) - (generations.get(b.id) ?? 1)
        if (generationDiff !== 0) return generationDiff
        return comparePersonsByBirth(a, b)
      }),
    [generations, tree.persons],
  )

  const descendantIds = useMemo(
    () => (person ? getDescendantIds(tree, person.id) : new Set<string>()),
    [person, tree],
  )
  const ancestorIds = useMemo(
    () => (person ? getAncestorIds(tree, person.id) : new Set<string>()),
    [person, tree],
  )

  const parentCandidates = useMemo(
    () =>
      orderedPersons.filter(
        (candidate) =>
          candidate.id !== person?.id &&
          !descendantIds.has(candidate.id) &&
          !values.spouseIds.includes(candidate.id),
      ),
    [descendantIds, orderedPersons, person?.id, values.spouseIds],
  )
  const fatherCandidates = useMemo(
    () => parentCandidates.filter((candidate) => candidate.id !== values.motherId),
    [parentCandidates, values.motherId],
  )
  const motherCandidates = useMemo(
    () => parentCandidates.filter((candidate) => candidate.id !== values.fatherId),
    [parentCandidates, values.fatherId],
  )

  const spouseCandidates = useMemo(
    () =>
      orderedPersons.filter(
        (candidate) =>
          candidate.id !== person?.id &&
          !descendantIds.has(candidate.id) &&
          !ancestorIds.has(candidate.id) &&
          candidate.id !== values.fatherId &&
          candidate.id !== values.motherId &&
          !values.spouseIds.includes(candidate.id),
      ),
    [
      ancestorIds,
      descendantIds,
      orderedPersons,
      person?.id,
      values.fatherId,
      values.motherId,
      values.spouseIds,
    ],
  )

  const selectedSpouses = useMemo(
    () =>
      values.spouseIds
        .map((id) => personById.get(id))
        .filter((spouse): spouse is Person => Boolean(spouse)),
    [personById, values.spouseIds],
  )

  const clearError = (key: FieldErrorKey): void => {
    setErrors((previous) => {
      if (!previous[key]) return previous
      const next = { ...previous }
      delete next[key]
      return next
    })
  }

  const patch = (next: Partial<MemberFormValues>): void => {
    setValues((previous) => ({ ...previous, ...next }))
    setFormError(null)
  }

  const optionLabel = (candidate: Person): string => {
    const generationLabel = getGenerationLabel(generations.get(candidate.id) ?? 1)
    const birthYear = candidate.birth?.year
    return `${candidate.name} · ${generationLabel}${birthYear ? `（${birthYear}）` : ''}`
  }

  const buildInput = (): PersonEditorInput | null => {
    const nextErrors: FieldErrors = {}
    const name = values.name.trim()

    if (!name) nextErrors.name = '请填写姓名。'
    else if (name.length > 40) nextErrors.name = '姓名不能超过 40 个字符。'

    if (values.fatherId && values.motherId && values.fatherId === values.motherId) {
      nextErrors.parents = '父亲和母亲不能是同一个人。'
    }
    if (isEdit && person && (values.fatherId === person.id || values.motherId === person.id)) {
      nextErrors.parents = '不能选择本人作为父母。'
    }
    if (isEdit && person && values.spouseIds.includes(person.id)) {
      nextErrors.spouseIds = '不能把自己设为配偶。'
    }
    if (values.deathDate.trim() && values.lifeStatus === 'living') {
      nextErrors.deathDate = '已填写逝世日期时，生死状态不能为“健在”。'
    }

    let birth: PartialDate | undefined
    let death: PartialDate | undefined
    try {
      birth = parseDateInput(values.birthDate)
    } catch (error) {
      nextErrors.birthDate = toErrorMessage(error)
    }
    try {
      death = parseDateInput(values.deathDate)
    } catch (error) {
      nextErrors.deathDate = toErrorMessage(error)
    }

    if (!nextErrors.birthDate && !nextErrors.deathDate && isDeathBeforeBirth(birth, death)) {
      nextErrors.deathDate = '逝世日期不能早于出生日期。'
    }

    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return null

    const profile: PersonProfileInput = {
      name,
      courtesyName: trimToUndefined(values.courtesyName),
      gender: values.gender,
      lifeStatus: values.lifeStatus,
      birth,
      death,
      birthPlace: trimToUndefined(values.birthPlace),
      ancestralHome: trimToUndefined(values.ancestralHome),
      residence: trimToUndefined(values.residence),
      occupation: trimToUndefined(values.occupation),
      biography: trimToUndefined(values.biography),
    }

    if (person) {
      if (person.aliases !== undefined) profile.aliases = person.aliases
      if (person.privacy !== undefined) profile.privacy = person.privacy
      if (person.generationOverride !== undefined) {
        profile.generationOverride = person.generationOverride
      }
    }

    return {
      profile,
      parentIds: {
        fatherId: values.fatherId || null,
        motherId: values.motherId || null,
      },
      spouseIds: values.spouseIds,
    }
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (submitting) return

    const input = buildInput()
    if (!input) return

    setSubmitting(true)
    setFormError(null)
    try {
      await onSubmit(input)
      onClose()
    } catch (error) {
      setFormError(toErrorMessage(error))
      setSubmitting(false)
    }
  }

  const requestClose = (): void => {
    if (!submitting) onClose()
  }

  return (
    <dialog
      ref={dialogRef}
      className="modal modal--form"
      aria-labelledby="member-form-title"
      onCancel={(event) => {
        event.preventDefault()
        requestClose()
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) requestClose()
      }}
    >
      <form className="member-form" onSubmit={(event) => void handleSubmit(event)} noValidate>
        <header className="modal__header">
          <div>
            <p className="modal__eyebrow">{isEdit ? 'EDIT PROFILE' : 'NEW MEMBER'}</p>
            <h2 id="member-form-title" className="modal__title">
              {isEdit ? '编辑人物档案' : '添加家族成员'}
            </h2>
          </div>
          <button
            type="button"
            className="icon-button"
            onClick={requestClose}
            disabled={submitting}
            aria-label="关闭"
          >
            <X size={20} strokeWidth={1.8} />
          </button>
        </header>

        <div className="modal__body">
          {formError && (
            <div className="form-error" role="alert">
              {formError}
            </div>
          )}

          <section className="form-section" aria-labelledby="member-basic-title">
            <div className="form-section__heading">
              <h3 id="member-basic-title">基本信息</h3>
              <span>带 * 为必填</span>
            </div>
            <div className="form-grid">
              <div className={`field field--name${errors.name ? ' has-error' : ''}`}>
                <label htmlFor="member-name">
                  姓名 <span className="field__required">*</span>
                </label>
                <input
                  id="member-name"
                  data-testid="member-name-input"
                  type="text"
                  autoFocus
                  maxLength={40}
                  placeholder="谱名或常用姓名"
                  value={values.name}
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? 'member-name-error' : undefined}
                  onChange={(event) => {
                    patch({ name: event.target.value })
                    clearError('name')
                  }}
                />
                {errors.name && (
                  <p className="field__error" id="member-name-error">
                    {errors.name}
                  </p>
                )}
              </div>

              <div className="field field--courtesy">
                <label htmlFor="member-courtesy">字号</label>
                <input
                  id="member-courtesy"
                  type="text"
                  maxLength={40}
                  placeholder="如：德修"
                  value={values.courtesyName}
                  onChange={(event) => patch({ courtesyName: event.target.value })}
                />
              </div>

              <div className="field field--quarter">
                <span className="field__label" id="member-gender-label">
                  性别
                </span>
                <div className="segmented" role="radiogroup" aria-labelledby="member-gender-label">
                  {GENDER_OPTIONS.map((option) => (
                    <label
                      key={option.value}
                      className={`segmented__item${values.gender === option.value ? ' is-selected' : ''}`}
                    >
                      <input
                        type="radio"
                        name="member-gender"
                        value={option.value}
                        checked={values.gender === option.value}
                        onChange={() => patch({ gender: option.value })}
                      />
                      <span>{option.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="field field--quarter">
                <span className="field__label" id="member-life-label">
                  状态
                </span>
                <div className="segmented" role="radiogroup" aria-labelledby="member-life-label">
                  {LIFE_STATUS_OPTIONS.map((option) => (
                    <label
                      key={option.value}
                      className={`segmented__item${values.lifeStatus === option.value ? ' is-selected' : ''}`}
                    >
                      <input
                        type="radio"
                        name="member-life-status"
                        value={option.value}
                        checked={values.lifeStatus === option.value}
                        onChange={() => patch({ lifeStatus: option.value })}
                      />
                      <span>{option.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className={`field field--quarter${errors.birthDate ? ' has-error' : ''}`}>
                <label htmlFor="member-birth">出生日期</label>
                <input
                  id="member-birth"
                  type="text"
                  placeholder="年 / 年月 / 日期"
                  value={values.birthDate}
                  aria-invalid={Boolean(errors.birthDate)}
                  aria-describedby={errors.birthDate ? 'member-birth-error' : undefined}
                  onChange={(event) => {
                    patch({ birthDate: event.target.value })
                    clearError('birthDate')
                  }}
                />
                {errors.birthDate && (
                  <p className="field__error" id="member-birth-error">
                    {errors.birthDate}
                  </p>
                )}
              </div>

              <div className={`field field--quarter${errors.deathDate ? ' has-error' : ''}`}>
                <label htmlFor="member-death">逝世日期</label>
                <input
                  id="member-death"
                  type="text"
                  placeholder="年 / 年月 / 日期"
                  value={values.deathDate}
                  aria-invalid={Boolean(errors.deathDate)}
                  aria-describedby={errors.deathDate ? 'member-death-error' : undefined}
                  onChange={(event) => {
                    const nextDeath = event.target.value
                    const next: Partial<MemberFormValues> = { deathDate: nextDeath }
                    if (nextDeath.trim() && values.lifeStatus !== 'deceased') {
                      next.lifeStatus = 'deceased'
                    }
                    patch(next)
                    clearError('deathDate')
                  }}
                />
                {errors.deathDate && (
                  <p className="field__error" id="member-death-error">
                    {errors.deathDate}
                  </p>
                )}
              </div>

              <div className="field field--third">
                <label htmlFor="member-birthplace">出生地</label>
                <input
                  id="member-birthplace"
                  type="text"
                  maxLength={80}
                  placeholder="如：福建 · 泉州"
                  value={values.birthPlace}
                  onChange={(event) => patch({ birthPlace: event.target.value })}
                />
              </div>

              <div className="field field--third">
                <label htmlFor="member-ancestral-home">祖籍</label>
                <input
                  id="member-ancestral-home"
                  type="text"
                  maxLength={80}
                  placeholder="如：福建 · 泉州"
                  value={values.ancestralHome}
                  onChange={(event) => patch({ ancestralHome: event.target.value })}
                />
              </div>

              <div className="field field--third">
                <label htmlFor="member-residence">居住地</label>
                <input
                  id="member-residence"
                  type="text"
                  maxLength={80}
                  placeholder="如：浙江 · 杭州"
                  value={values.residence}
                  onChange={(event) => patch({ residence: event.target.value })}
                />
              </div>

              <div className="field field--occupation">
                <label htmlFor="member-occupation">职业</label>
                <input
                  id="member-occupation"
                  type="text"
                  maxLength={80}
                  placeholder="如：教师、医生"
                  value={values.occupation}
                  onChange={(event) => patch({ occupation: event.target.value })}
                />
              </div>

              <div className="field field--bio">
                <label htmlFor="member-biography">小传</label>
                <textarea
                  id="member-biography"
                  rows={3}
                  maxLength={2000}
                  placeholder="记录生平、迁徙、志趣或家族记忆…"
                  value={values.biography}
                  onChange={(event) => patch({ biography: event.target.value })}
                />
              </div>
            </div>
            <p className="form-note">日期可只填写年份或年月，也可保留原谱中的原文。</p>
          </section>

          <div className="form-divider" aria-hidden="true" />

          <section className="form-section" aria-labelledby="member-relations-title">
            <div className="form-section__heading">
              <h3 id="member-relations-title">亲属关系</h3>
              <span>保存后自动推算世次</span>
            </div>
            <div className="form-grid">
              <div className={`field field--half${errors.parents ? ' has-error' : ''}`}>
                <label htmlFor="member-father">父亲</label>
                <select
                  id="member-father"
                  value={values.fatherId}
                  onChange={(event) => {
                    patch({ fatherId: event.target.value })
                    clearError('parents')
                    clearError('spouseIds')
                  }}
                >
                  <option value="">— 未记录 —</option>
                  {fatherCandidates.map((candidate) => (
                    <option key={candidate.id} value={candidate.id}>
                      {optionLabel(candidate)}
                    </option>
                  ))}
                </select>
              </div>

              <div className={`field field--half${errors.parents ? ' has-error' : ''}`}>
                <label htmlFor="member-mother">母亲</label>
                <select
                  id="member-mother"
                  value={values.motherId}
                  onChange={(event) => {
                    patch({ motherId: event.target.value })
                    clearError('parents')
                    clearError('spouseIds')
                  }}
                >
                  <option value="">— 未记录 —</option>
                  {motherCandidates.map((candidate) => (
                    <option key={candidate.id} value={candidate.id}>
                      {optionLabel(candidate)}
                    </option>
                  ))}
                </select>
              </div>

              {errors.parents && (
                <p className="field__error field__error--full" role="alert">
                  {errors.parents}
                </p>
              )}

              <div className={`field field--full${errors.spouseIds ? ' has-error' : ''}`}>
                <label htmlFor="member-spouse-add">配偶</label>
                <div className="spouse-picker">
                  <div className="spouse-chips">
                    {selectedSpouses.length === 0 ? (
                      <span className="spouse-picker__empty">尚未选择配偶</span>
                    ) : (
                      selectedSpouses.map((spouse) => (
                        <span className="spouse-chip" key={spouse.id}>
                          <Avatar person={spouse} size="xs" />
                          <span>{spouse.name}</span>
                          <button
                            type="button"
                            aria-label={`移除配偶 ${spouse.name}`}
                            onClick={() => {
                              patch({
                                spouseIds: values.spouseIds.filter((id) => id !== spouse.id),
                              })
                              clearError('spouseIds')
                            }}
                          >
                            <X size={12} strokeWidth={2} />
                          </button>
                        </span>
                      ))
                    )}
                  </div>
                  <select
                    id="member-spouse-add"
                    value=""
                    disabled={spouseCandidates.length === 0}
                    aria-label="添加配偶"
                    onChange={(event) => {
                      const spouseId = event.target.value
                      if (!spouseId) return
                      patch({ spouseIds: [...values.spouseIds, spouseId] })
                      clearError('spouseIds')
                    }}
                  >
                    <option value="">
                      {spouseCandidates.length > 0 ? '添加配偶…' : '暂无可添加的配偶'}
                    </option>
                    {spouseCandidates.map((candidate) => (
                      <option key={candidate.id} value={candidate.id}>
                        {optionLabel(candidate)}
                      </option>
                    ))}
                  </select>
                </div>
                {errors.spouseIds && (
                  <p className="field__error" role="alert">
                    {errors.spouseIds}
                  </p>
                )}
              </div>
            </div>
            <p className="form-note">
              世次由父母与配偶关系自动推算；同一人物可以登记多位配偶，解除有子女的婚姻会保留共同父母关系。
            </p>
          </section>
        </div>

        <footer className="modal__footer">
          <button
            type="button"
            className="btn btn--ghost"
            onClick={requestClose}
            disabled={submitting}
          >
            取消
          </button>
          <button
            type="submit"
            className="btn btn--primary"
            disabled={submitting}
            data-testid="save-member-button"
          >
            {submitting ? '正在保存…' : isEdit ? '保存修改' : '收录成员'}
          </button>
        </footer>
      </form>
    </dialog>
  )
}
