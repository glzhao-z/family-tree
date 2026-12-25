import type { FamilyBookDocument, PersonEditorInput } from './types'

export const IPC_CHANNELS = {
  getSnapshot: 'family:get-snapshot',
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
  getSnapshot(): Promise<IpcResult<FamilyBookDocument>>
  upsertPerson(input: PersonEditorInput): Promise<IpcResult<UpsertPersonResult>>
  removePerson(personId: string): Promise<IpcResult<RemovePersonResult>>
  getDataInfo(): Promise<IpcResult<DataInfo>>
  openDataFolder(): Promise<IpcResult<null>>
}
