import { ipcMain, shell, type IpcMainInvokeEvent } from 'electron'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { AppError, isAppError } from '@shared/errors'
import {
  IPC_CHANNELS,
  type FamilyLibrarySnapshot,
  type IpcResult,
  type RemovePersonResult,
  type UpsertPersonResult,
} from '@shared/ipc'
import type { CreateFamilyBookInput, PersonEditorInput } from '@shared/types'
import type { FamilyStore } from './store/familyStore'

function failure(code: string, message: string): IpcResult<never> {
  return { ok: false, error: { code, message } }
}

function toPublicError(error: unknown): { code: string; message: string } {
  if (isAppError(error)) return { code: error.code, message: error.message }
  return { code: 'INTERNAL_ERROR', message: '操作未完成，请稍后重试。' }
}

function isTrustedSender(event: IpcMainInvokeEvent, devServerUrl: string | undefined): boolean {
  const frameUrl = event.senderFrame?.url
  if (!frameUrl) return false

  if (devServerUrl) {
    try {
      return new URL(frameUrl).origin === new URL(devServerUrl).origin
    } catch {
      return false
    }
  }

  const expected = pathToFileURL(join(__dirname, '../renderer/index.html')).href
  return (
    frameUrl === expected ||
    frameUrl.startsWith(`${expected}?`) ||
    frameUrl.startsWith(`${expected}#`)
  )
}

async function invoke<T>(
  event: IpcMainInvokeEvent,
  devServerUrl: string | undefined,
  channel: string,
  operation: () => Promise<T> | T,
): Promise<IpcResult<T>> {
  if (!isTrustedSender(event, devServerUrl)) {
    console.warn(`[IPC] 已拒绝来自不受信任页面的调用：${channel}`)
    return failure('FORBIDDEN', '无权执行该操作。')
  }

  try {
    return { ok: true, data: await operation() }
  } catch (error) {
    console.error(`[IPC] ${channel} 执行失败`, error)
    return { ok: false, error: toPublicError(error) }
  }
}

export function registerIpcHandlers(store: FamilyStore, devServerUrl: string | undefined): void {
  ipcMain.handle(IPC_CHANNELS.getLibrary, (event) =>
    invoke<FamilyLibrarySnapshot>(event, devServerUrl, IPC_CHANNELS.getLibrary, () =>
      store.getLibrary(),
    ),
  )

  ipcMain.handle(IPC_CHANNELS.switchBook, (event, rawBookId: unknown) =>
    invoke<FamilyLibrarySnapshot>(event, devServerUrl, IPC_CHANNELS.switchBook, () => {
      if (typeof rawBookId !== 'string' || rawBookId.trim().length === 0) {
        throw new AppError('INVALID_REQUEST', '族系 id 格式不正确。')
      }
      return store.switchBook(rawBookId.trim())
    }),
  )

  ipcMain.handle(IPC_CHANNELS.createBook, (event, rawInput: unknown) =>
    invoke<FamilyLibrarySnapshot>(event, devServerUrl, IPC_CHANNELS.createBook, () =>
      store.createBook(rawInput as CreateFamilyBookInput),
    ),
  )

  ipcMain.handle(IPC_CHANNELS.upsertPerson, (event, rawInput: unknown) =>
    invoke<UpsertPersonResult>(event, devServerUrl, IPC_CHANNELS.upsertPerson, () =>
      store.upsertPerson(rawInput as PersonEditorInput),
    ),
  )

  ipcMain.handle(IPC_CHANNELS.removePerson, (event, rawPersonId: unknown) =>
    invoke<RemovePersonResult>(event, devServerUrl, IPC_CHANNELS.removePerson, () => {
      if (typeof rawPersonId !== 'string' || rawPersonId.trim().length === 0) {
        throw new AppError('INVALID_REQUEST', '成员 id 格式不正确。')
      }
      return store.removePerson(rawPersonId.trim())
    }),
  )

  ipcMain.handle(IPC_CHANNELS.getDataInfo, (event) =>
    invoke(event, devServerUrl, IPC_CHANNELS.getDataInfo, () => store.getDataInfo()),
  )

  ipcMain.handle(IPC_CHANNELS.openDataFolder, (event) =>
    invoke<null>(event, devServerUrl, IPC_CHANNELS.openDataFolder, async () => {
      const error = await shell.openPath(store.directory)
      if (error) throw new AppError('STORAGE_ERROR', '无法打开数据文件夹，请检查目录是否存在。')
      return null
    }),
  )
}
