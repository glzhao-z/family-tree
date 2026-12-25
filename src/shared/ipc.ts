import type {
  CreateFamilyBookInput,
  FamilyBookDocument,
  FamilyBookSummary,
  PersonEditorInput,
} from './types'

export const IPC_CHANNELS = {
  getLibrary: 'family:get-library',
  switchBook: 'family:switch-book',
  createBook: 'family:create-book',
  upsertPerson: 'family:upsert-person',
  removePerson: 'family:remove-person',
  getDataInfo: 'family:get-data-info',
  openDataFolder: 'family:open-data-folder',
} as const

export interface IpcError {
  code: string
  message: string
}

export type IpcResult<T> = { ok: true; data: T } | { ok: false; error: IpcError }

export interface FamilyLibrarySnapshot {
  activeBookId: string
  books: FamilyBookSummary[]
  document: FamilyBookDocument
}

export interface UpsertPersonResult {
  document: FamilyBookDocument
  personId: string
}

export interface RemovePersonResult {
  document: FamilyBookDocument
}

export interface DataInfo {
  directory: string
  filePath: string
  backupDirectory: string
}

export interface FamilyApi {
  readonly platform: string
  getLibrary(): Promise<IpcResult<FamilyLibrarySnapshot>>
  switchBook(bookId: string): Promise<IpcResult<FamilyLibrarySnapshot>>
  createBook(input: CreateFamilyBookInput): Promise<IpcResult<FamilyLibrarySnapshot>>
  upsertPerson(input: PersonEditorInput): Promise<IpcResult<UpsertPersonResult>>
  removePerson(personId: string): Promise<IpcResult<RemovePersonResult>>
  getDataInfo(): Promise<IpcResult<DataInfo>>
  openDataFolder(): Promise<IpcResult<null>>
}
