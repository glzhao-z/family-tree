import { existsSync } from 'node:fs'
import { copyFile, mkdir, readdir, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { removePerson, upsertPerson } from '@shared/commands'
import { createDemoDocument } from '@shared/demo'
import { AppError } from '@shared/errors'
import type {
  DataInfo,
  RemovePersonResult,
  UpsertPersonResult,
} from '@shared/ipc'
import type { FamilyBookDocument, PersonEditorInput } from '@shared/types'
import { validateDocument } from '@shared/validation'
import { writeFileAtomic } from './atomicFile'

const MAX_BACKUPS = 5
const DATA_FILE_NAME = 'family-tree.json'
const BACKUP_PREFIX = 'family-tree-'

export interface FamilyStoreOptions {
  now?: () => string
}

function timestampForFileName(date: Date): string {
  return date.toISOString().replace(/[:.]/g, '-')
}

export class FamilyStore {
  readonly directory: string
  readonly backupDirectory: string
  readonly filePath: string

  private document: FamilyBookDocument | null = null
  private fatalError: AppError | null = null
  private queue: Promise<void> = Promise.resolve()
  private backupSequence = 0
  private readonly now: () => string

  constructor(directory: string, options: FamilyStoreOptions = {}) {
    this.directory = directory
    this.backupDirectory = join(directory, 'backups')
    this.filePath = join(directory, DATA_FILE_NAME)
    this.now = options.now ?? (() => new Date().toISOString())
  }

  async init(): Promise<void> {
    try {
      await mkdir(this.directory, { recursive: true })
      await mkdir(this.backupDirectory, { recursive: true })

      let raw: string | null = null
      try {
        raw = await readFile(this.filePath, 'utf8')
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      }

      if (raw === null) {
        const demo = createDemoDocument(this.now())
        await this.writeSnapshot(demo, false)
        this.document = demo
        this.fatalError = null
        return
      }

      let parsed: unknown
      try {
        parsed = JSON.parse(raw)
      } catch {
        await this.preserveCorruptFile()
        this.fatalError = new AppError(
          'DATA_CORRUPT',
          '族谱数据文件无法读取：JSON 格式已损坏。原文件未被覆盖，并已保留损坏副本；请打开数据文件夹检查。',
        )
        return
      }

      const errors = validateDocument(parsed)
      if (errors.length > 0) {
        await this.preserveCorruptFile()
        this.fatalError = new AppError(
          'DATA_CORRUPT',
          `族谱数据文件校验失败：${errors[0]} 原文件未被覆盖，并已保留损坏副本；请打开数据文件夹检查。`,
        )
        return
      }

      this.document = parsed as FamilyBookDocument
      this.fatalError = null
    } catch (error) {
      console.error('[FamilyStore] 初始化失败', error)
      this.fatalError = new AppError(
        'STORAGE_ERROR',
        '无法读取或初始化本地族谱数据，请确认数据文件夹存在且可写。',
      )
    }
  }

  getFatalError(): AppError | null {
    return this.fatalError
  }

  getDataInfo(): DataInfo {
    return {
      directory: this.directory,
      filePath: this.filePath,
      backupDirectory: this.backupDirectory,
    }
  }

  async getSnapshot(): Promise<FamilyBookDocument> {
    return this.enqueue(() => structuredClone(this.requireDocument()))
  }

  async upsertPerson(input: PersonEditorInput): Promise<UpsertPersonResult> {
    return this.enqueue(async () => {
      const current = this.requireDocument()
      const result = upsertPerson(current, input, { now: this.now() })
      await this.writeSnapshot(result.document, true)
      this.document = result.document
      return structuredClone(result)
    })
  }

  async removePerson(personId: string): Promise<RemovePersonResult> {
    return this.enqueue(async () => {
      const current = this.requireDocument()
      const result = removePerson(current, personId, { now: this.now() })
      await this.writeSnapshot(result.document, true)
      this.document = result.document
      return structuredClone(result)
    })
  }

  private enqueue<T>(task: () => Promise<T> | T): Promise<T> {
    const run = this.queue.then(task, task)
    this.queue = run.then(
      () => undefined,
      () => undefined,
    )
    return run
  }

  private requireDocument(): FamilyBookDocument {
    if (this.fatalError) throw this.fatalError
    if (!this.document) throw new AppError('STORAGE_ERROR', '族谱数据尚未加载。')
    return this.document
  }

  private async preserveCorruptFile(): Promise<void> {
    try {
      if (!existsSync(this.filePath)) return
      const target = join(
        this.directory,
        `${DATA_FILE_NAME.replace(/\.json$/, '')}.corrupt-${timestampForFileName(new Date())}.json`,
      )
      await copyFile(this.filePath, target)
    } catch (error) {
      console.error('[FamilyStore] 无法保留损坏文件副本', error)
    }
  }

  private async writeSnapshot(doc: FamilyBookDocument, backup: boolean): Promise<void> {
    const payload = `${JSON.stringify(doc, null, 2)}\n`
    try {
      if (backup && existsSync(this.filePath)) {
        await this.createBackup()
      }
      await writeFileAtomic(this.filePath, payload)
    } catch (error) {
      console.error('[FamilyStore] 写入数据失败', error)
      if (error instanceof AppError) throw error
      throw new AppError('STORAGE_ERROR', '保存族谱数据失败，请检查磁盘空间和文件权限。')
    }
  }

  private async createBackup(): Promise<void> {
    await mkdir(this.backupDirectory, { recursive: true })
    this.backupSequence += 1
    const name = `${BACKUP_PREFIX}${timestampForFileName(new Date())}-${String(
      this.backupSequence,
    ).padStart(3, '0')}.json`
    await copyFile(this.filePath, join(this.backupDirectory, name))
    await this.rotateBackups()
  }

  private async rotateBackups(): Promise<void> {
    const files = (await readdir(this.backupDirectory))
      .filter((name) => name.startsWith(BACKUP_PREFIX) && name.endsWith('.json'))
      .sort()

    while (files.length > MAX_BACKUPS) {
      const oldest = files.shift()
      if (!oldest) break
      await rm(join(this.backupDirectory, oldest), { force: true })
    }
  }
}
