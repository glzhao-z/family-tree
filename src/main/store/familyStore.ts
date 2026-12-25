import { existsSync } from 'node:fs'
import { copyFile, mkdir, readdir, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { createFamilyBook, removePerson, upsertPerson } from '@shared/commands'
import { createDemoDocument } from '@shared/demo'
import { AppError } from '@shared/errors'
import type {
  DataInfo,
  FamilyLibrarySnapshot,
  RemovePersonResult,
  UpsertPersonResult,
} from '@shared/ipc'
import type {
  CreateFamilyBookInput,
  FamilyBookDocument,
  FamilyBookSummary,
  FamilyLibraryDocument,
  PersonEditorInput,
} from '@shared/types'
import { validateDocument, validateLibrary } from '@shared/validation'
import { writeFileAtomic } from './atomicFile'

const MAX_BACKUPS = 5
const DATA_FILE_NAME = 'family-tree.json'
const BACKUP_PREFIX = 'family-tree-'
const LIBRARY_SCHEMA_VERSION = 2

export interface FamilyStoreOptions {
  now?: () => string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function timestampForFileName(date: Date): string {
  return date.toISOString().replace(/[:.]/g, '-')
}

function normalizedBookName(name: string): string {
  return name.trim().toLocaleLowerCase('zh-CN')
}

export class FamilyStore {
  readonly directory: string
  readonly backupDirectory: string
  readonly filePath: string

  private library: FamilyLibraryDocument | null = null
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
        const library: FamilyLibraryDocument = {
          schemaVersion: LIBRARY_SCHEMA_VERSION,
          activeBookId: demo.meta.id,
          books: [demo],
        }
        await this.writeLibrary(library, false)
        this.library = library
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

      if (
        isRecord(parsed) &&
        (Array.isArray(parsed.books) || parsed.schemaVersion === LIBRARY_SCHEMA_VERSION)
      ) {
        const errors = validateLibrary(parsed)
        if (errors.length > 0) {
          await this.preserveCorruptFile()
          this.fatalError = new AppError(
            'DATA_CORRUPT',
            `族谱库数据文件校验失败：${errors[0]} 原文件未被覆盖，并已保留损坏副本；请打开数据文件夹检查。`,
          )
          return
        }
        this.library = parsed as unknown as FamilyLibraryDocument
        this.fatalError = null
        return
      }

      // M0 的单族谱文件在首次加载时迁移为族谱库；原文件先进入备份。
      const errors = validateDocument(parsed)
      if (errors.length > 0) {
        await this.preserveCorruptFile()
        this.fatalError = new AppError(
          'DATA_CORRUPT',
          `族谱数据文件校验失败：${errors[0]} 原文件未被覆盖，并已保留损坏副本；请打开数据文件夹检查。`,
        )
        return
      }

      const legacy = parsed as FamilyBookDocument
      const library: FamilyLibraryDocument = {
        schemaVersion: LIBRARY_SCHEMA_VERSION,
        activeBookId: legacy.meta.id,
        books: [legacy],
      }
      await this.writeLibrary(library, true)
      this.library = library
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

  async getLibrary(): Promise<FamilyLibrarySnapshot> {
    return this.enqueue(() => this.librarySnapshot(this.requireLibrary()))
  }

  async getSnapshot(): Promise<FamilyBookDocument> {
    return this.enqueue(() => structuredClone(this.requireDocument()))
  }

  async switchBook(bookId: string): Promise<FamilyLibrarySnapshot> {
    return this.enqueue(async () => {
      const library = this.requireLibrary()
      if (typeof bookId !== 'string' || bookId.trim().length === 0) {
        throw new AppError('INVALID_REQUEST', '族系 id 格式不正确。')
      }
      const targetId = bookId.trim()
      if (!library.books.some((book) => book.meta.id === targetId)) {
        throw new AppError('NOT_FOUND', '要切换的族系不存在，可能已被移除。')
      }
      if (library.activeBookId === targetId) {
        return this.librarySnapshot(library)
      }

      const nextLibrary: FamilyLibraryDocument = { ...library, activeBookId: targetId }
      await this.writeLibrary(nextLibrary, true)
      this.library = nextLibrary
      return this.librarySnapshot(nextLibrary)
    })
  }

  async createBook(input: CreateFamilyBookInput): Promise<FamilyLibrarySnapshot> {
    return this.enqueue(async () => {
      const library = this.requireLibrary()
      const book = createFamilyBook(input, { now: this.now() })
      const nameKey = normalizedBookName(book.meta.name)
      if (library.books.some((existing) => normalizedBookName(existing.meta.name) === nameKey)) {
        throw new AppError(
          'VALIDATION_ERROR',
          `已存在名为「${book.meta.name}」的族系，请换一个名称。`,
        )
      }
      if (library.books.some((existing) => existing.meta.id === book.meta.id)) {
        throw new AppError('STORAGE_ERROR', '族系标识冲突，请重试。')
      }

      const nextLibrary: FamilyLibraryDocument = {
        schemaVersion: LIBRARY_SCHEMA_VERSION,
        activeBookId: book.meta.id,
        books: [...library.books, book],
      }
      const errors = validateLibrary(nextLibrary)
      if (errors.length > 0) {
        throw new AppError('VALIDATION_ERROR', errors[0] ?? '族系数据校验失败。')
      }

      await this.writeLibrary(nextLibrary, true)
      this.library = nextLibrary
      return this.librarySnapshot(nextLibrary)
    })
  }

  async upsertPerson(input: PersonEditorInput): Promise<UpsertPersonResult> {
    return this.enqueue(async () => {
      const library = this.requireLibrary()
      const current = this.activeBook(library)
      const result = upsertPerson(current, input, { now: this.now() })
      const nextLibrary: FamilyLibraryDocument = {
        ...library,
        books: library.books.map((book) =>
          book.meta.id === library.activeBookId ? result.document : book,
        ),
      }
      await this.writeLibrary(nextLibrary, true)
      this.library = nextLibrary
      return structuredClone(result)
    })
  }

  async removePerson(personId: string): Promise<RemovePersonResult> {
    return this.enqueue(async () => {
      const library = this.requireLibrary()
      const current = this.activeBook(library)
      const result = removePerson(current, personId, { now: this.now() })
      const nextLibrary: FamilyLibraryDocument = {
        ...library,
        books: library.books.map((book) =>
          book.meta.id === library.activeBookId ? result.document : book,
        ),
      }
      await this.writeLibrary(nextLibrary, true)
      this.library = nextLibrary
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

  private requireLibrary(): FamilyLibraryDocument {
    if (this.fatalError) throw this.fatalError
    if (!this.library) throw new AppError('STORAGE_ERROR', '族谱数据尚未加载。')
    return this.library
  }

  private activeBook(library: FamilyLibraryDocument): FamilyBookDocument {
    const book = library.books.find((item) => item.meta.id === library.activeBookId)
    if (!book) throw new AppError('STORAGE_ERROR', '当前族系不存在，数据可能已损坏。')
    return book
  }

  private requireDocument(): FamilyBookDocument {
    return this.activeBook(this.requireLibrary())
  }

  private librarySnapshot(library: FamilyLibraryDocument): FamilyLibrarySnapshot {
    const document = this.activeBook(library)
    const books: FamilyBookSummary[] = library.books.map((book) => ({
      id: book.meta.id,
      name: book.meta.name,
      memberCount: book.persons.length,
      updatedAt: book.meta.updatedAt,
    }))
    return structuredClone({
      activeBookId: library.activeBookId,
      books,
      document,
    })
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

  private async writeLibrary(library: FamilyLibraryDocument, backup: boolean): Promise<void> {
    const payload = `${JSON.stringify(library, null, 2)}\n`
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
