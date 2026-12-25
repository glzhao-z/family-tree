import { contextBridge, ipcRenderer } from 'electron'
import { IPC_CHANNELS, type FamilyApi } from '../shared/ipc'
import type { FamilyBookDocument, PersonEditorInput } from '../shared/types'
import type {
  DataInfo,
  IpcResult,
  RemovePersonResult,
  UpsertPersonResult,
} from '../shared/ipc'

const api: FamilyApi = {
  platform: process.platform,
  getSnapshot: () =>
    ipcRenderer.invoke(IPC_CHANNELS.getSnapshot) as Promise<IpcResult<FamilyBookDocument>>,
  upsertPerson: (input: PersonEditorInput) =>
    ipcRenderer.invoke(IPC_CHANNELS.upsertPerson, input) as Promise<IpcResult<UpsertPersonResult>>,
  removePerson: (personId: string) =>
    ipcRenderer.invoke(IPC_CHANNELS.removePerson, personId) as Promise<IpcResult<RemovePersonResult>>,
  getDataInfo: () =>
    ipcRenderer.invoke(IPC_CHANNELS.getDataInfo) as Promise<IpcResult<DataInfo>>,
  openDataFolder: () =>
    ipcRenderer.invoke(IPC_CHANNELS.openDataFolder) as Promise<IpcResult<null>>,
}

contextBridge.exposeInMainWorld('familyApi', api)
