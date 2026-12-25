export type Gender = 'male' | 'female' | 'unknown'
export type LifeStatus = 'living' | 'deceased' | 'unknown'

export type DatePrecision = 'day' | 'month' | 'year' | 'text' | 'unknown'
export type DateCalendar = 'gregorian' | 'lunar' | 'unknown'

export interface PartialDate {
  precision: DatePrecision
  year?: number
  month?: number
  day?: number
  text?: string
  calendar?: DateCalendar
}

export type PrivacyLevel = 'public' | 'family' | 'private'

export interface Person {
  id: string
  name: string
  courtesyName?: string
  aliases?: string[]
  gender: Gender
  lifeStatus: LifeStatus
  birth?: PartialDate
  death?: PartialDate
  birthPlace?: string
  ancestralHome?: string
  residence?: string
  occupation?: string
  biography?: string
  privacy?: PrivacyLevel
  generationOverride?: number
  createdAt: string
  updatedAt: string
}

export type UnionKind = 'marriage' | 'partnership' | 'coparent' | 'unknown'
export type UnionStatus = 'married' | 'divorced' | 'widowed' | 'separated' | 'unknown'

export interface Union {
  id: string
  partnerIds: string[]
  kind: UnionKind
  status?: UnionStatus
  startDate?: PartialDate
  endDate?: PartialDate
  place?: string
  note?: string
  createdAt: string
  updatedAt: string
}

export type ChildRelationKind = 'biological' | 'adopted' | 'step' | 'foster'
export type ParentRole = 'father' | 'mother' | 'parent'

export interface ChildLink {
  id: string
  childId: string
  unionId: string
  relation: ChildRelationKind
  parentIds?: string[]
  parentRoles?: Record<string, ParentRole>
  birthOrder?: number
  note?: string
  createdAt: string
  updatedAt: string
}

export interface FamilyBookMeta {
  id: string
  name: string
  description?: string
  founderId: string | null
  createdAt: string
  updatedAt: string
}

export interface FamilyBookDocument {
  schemaVersion: 1
  meta: FamilyBookMeta
  persons: Person[]
  unions: Union[]
  childLinks: ChildLink[]
}

/** 本地族谱库文件：包含全部族系（FamilyBook）以及当前选中的族系。 */
export interface FamilyLibraryDocument {
  schemaVersion: 2
  activeBookId: string
  books: FamilyBookDocument[]
}

export interface FamilyBookSummary {
  id: string
  name: string
  memberCount: number
  updatedAt: string
}

export interface CreateFamilyBookInput {
  name: string
  founderName?: string
  description?: string
}

export interface PersonProfileInput {
  name: string
  courtesyName?: string
  aliases?: string[]
  gender: Gender
  lifeStatus: LifeStatus
  birth?: PartialDate
  death?: PartialDate
  birthPlace?: string
  ancestralHome?: string
  residence?: string
  occupation?: string
  biography?: string
  privacy?: PrivacyLevel
  generationOverride?: number
}

export interface ParentSelection {
  fatherId?: string | null
  motherId?: string | null
}

export interface PersonEditorInput {
  personId?: string
  profile: PersonProfileInput
  parentIds?: ParentSelection
  spouseIds?: string[]
}
