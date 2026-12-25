import { contextBridge, ipcRenderer } from 'electron'
import {
  IPC_CHANNELS,
  type DataInfo,
  type FamilyApi,
  type FamilyLibrarySnapshot,
  type IpcResult,
  type RemovePersonResult,
  type UpsertPersonResult,
} from '../shared/ipc'
import type { CreateFamilyBookInput, PersonEditorInput } from '../shared/types'

const api: FamilyApi = {
  platform: process.platform,
  getLibrary: () =>
    ipcRenderer.invoke(IPC_CHANNELS.getLibrary) as Promise<IpcResult<FamilyLibrarySnapshot>>,
  switchBook: (bookId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.switchBook, bookId) as Promise<
      IpcResult<FamilyLibrarySnapshot>
    >,
  createBook: (input: CreateFamilyBookInput) =>
    ipcRenderer.invoke(IPC_CHANNELS.createBook, input) as Promise<IpcResult<FamilyLibrarySnapshot>>,
  upsertPerson: (input: PersonEditorInput) =>
    ipcRenderer.invoke(IPC_CHANNELS.upsertPerson, input) as Promise<IpcResult<UpsertPersonResult>>,
  removePerson: (personId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.removePerson, personId) as Promise<
      IpcResult<RemovePersonResult>
    >,
  getDataInfo: () => ipcRenderer.invoke(IPC_CHANNELS.getDataInfo) as Promise<IpcResult<DataInfo>>,
  openDataFolder: () => ipcRenderer.invoke(IPC_CHANNELS.openDataFolder) as Promise<IpcResult<null>>,
}

contextBridge.exposeInMainWorld('familyApi', api)
