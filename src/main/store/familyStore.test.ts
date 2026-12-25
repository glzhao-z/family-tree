import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createDemoDocument } from '@shared/demo'
import { AppError } from '@shared/errors'
import type { FamilyLibraryDocument, PersonProfileInput } from '@shared/types'
import { validateDocument, validateLibrary } from '@shared/validation'
import { FamilyStore } from './familyStore'

const FIXED_NOW = '2026-01-01T00:00:00.000Z'
const tempDirs: string[] = []

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'zongpu-store-'))
  tempDirs.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

function sampleProfile(
  name: string,
  overrides: Partial<PersonProfileInput> = {},
): PersonProfileInput {
  return {
    name,
    gender: 'unknown',
    lifeStatus: 'living',
    ...overrides,
  }
}

async function readLibrary(filePath: string): Promise<FamilyLibraryDocument> {
  return JSON.parse(await readFile(filePath, 'utf8')) as FamilyLibraryDocument
}

describe('FamilyStore', () => {
  it('首次启动生成示例谱并写入可校验的数据文件', async () => {
    const dir = await makeTempDir()
    const store = new FamilyStore(dir, { now: () => FIXED_NOW })
    await store.init()

    expect(store.getFatalError()).toBeNull()
    const info = store.getDataInfo()
    expect(info.filePath).toBe(join(dir, 'family-tree.json'))
    const doc = await store.getSnapshot()
    expect(doc.persons).toHaveLength(14)
    expect(validateDocument(doc)).toEqual([])
    const library = await readLibrary(info.filePath)
    expect(validateLibrary(library)).toEqual([])
    expect(library.books).toHaveLength(1)
    expect(library.activeBookId).toBe(doc.meta.id)
    const files = await readdir(dir)
    expect(files).toContain('family-tree.json')
    expect(files).toContain('backups')
  })

  it('旧版单族谱文件首次加载时迁移为族谱库并保留备份', async () => {
    const dir = await makeTempDir()
    const legacy = createDemoDocument(FIXED_NOW)
    const filePath = join(dir, 'family-tree.json')
    await writeFile(filePath, `${JSON.stringify(legacy, null, 2)}\n`, 'utf8')

    const store = new FamilyStore(dir, { now: () => FIXED_NOW })
    await store.init()

    expect(store.getFatalError()).toBeNull()
    const library = await readLibrary(filePath)
    expect(validateLibrary(library)).toEqual([])
    expect(library.schemaVersion).toBe(2)
    expect(library.activeBookId).toBe(legacy.meta.id)
    expect(library.books).toHaveLength(1)
    expect((await store.getSnapshot()).meta.name).toBe('陈氏宗谱')
    const backups = await readdir(join(dir, 'backups'))
    expect(backups.length).toBeGreaterThanOrEqual(1)
  })

  it('新增、修改、移出都会落盘，重新打开后数据仍存在', async () => {
    const dir = await makeTempDir()
    const store = new FamilyStore(dir, { now: () => FIXED_NOW })
    await store.init()

    const created = await store.upsertPerson({
      profile: sampleProfile('林书言', { gender: 'female' }),
      parentIds: { fatherId: null, motherId: null },
      spouseIds: [],
    })
    expect(created.document.persons).toHaveLength(15)
    expect(created.document.persons.some((person) => person.id === created.personId)).toBe(true)

    const updated = await store.upsertPerson({
      personId: created.personId,
      profile: sampleProfile('林书言', {
        gender: 'female',
        occupation: '编辑',
        birth: { precision: 'year', year: 1990, calendar: 'gregorian' },
      }),
      spouseIds: [],
    })
    expect(
      updated.document.persons.find((person) => person.id === created.personId)?.occupation,
    ).toBe('编辑')

    const backupsAfterTwoWrites = await readdir(join(dir, 'backups'))
    expect(backupsAfterTwoWrites.length).toBeGreaterThanOrEqual(2)

    const reopened = new FamilyStore(dir, { now: () => FIXED_NOW })
    await reopened.init()
    const snapshot = await reopened.getSnapshot()
    expect(snapshot.persons).toHaveLength(15)
    expect(snapshot.persons.find((person) => person.id === created.personId)?.name).toBe('林书言')

    const removed = await reopened.removePerson(created.personId)
    expect(removed.document.persons).toHaveLength(14)
    expect(validateDocument(removed.document)).toEqual([])

    const reopenedAgain = new FamilyStore(dir, { now: () => FIXED_NOW })
    await reopenedAgain.init()
    expect((await reopenedAgain.getSnapshot()).persons).toHaveLength(14)
  })

  it('可创建并切换族系，重启后族谱库状态保留', async () => {
    const dir = await makeTempDir()
    const store = new FamilyStore(dir, { now: () => FIXED_NOW })
    await store.init()
    const initial = await store.getLibrary()
    expect(initial.books).toHaveLength(1)

    const created = await store.createBook({
      name: '赵氏宗谱',
      founderName: '赵明德',
      description: '赵氏支谱',
    })
    expect(created.books).toHaveLength(2)
    expect(created.activeBookId).not.toBe(initial.activeBookId)
    expect(created.document.meta.name).toBe('赵氏宗谱')
    expect(created.document.persons).toHaveLength(1)
    expect(created.document.persons[0]?.name).toBe('赵明德')
    expect(created.document.meta.founderId).toBe(created.document.persons[0]?.id ?? null)
    expect(created.books.find((book) => book.id === created.activeBookId)?.memberCount).toBe(1)
    expect(validateDocument(created.document)).toEqual([])
    expect(validateLibrary(await readLibrary(join(dir, 'family-tree.json')))).toEqual([])

    const reopened = new FamilyStore(dir, { now: () => FIXED_NOW })
    await reopened.init()
    const reopenedLibrary = await reopened.getLibrary()
    expect(reopenedLibrary.books).toHaveLength(2)
    expect(reopenedLibrary.activeBookId).toBe(created.activeBookId)
    expect((await reopened.getSnapshot()).meta.name).toBe('赵氏宗谱')

    const switched = await reopened.switchBook(initial.activeBookId)
    expect(switched.activeBookId).toBe(initial.activeBookId)
    expect(switched.document.persons).toHaveLength(14)

    const reopenedAgain = new FamilyStore(dir, { now: () => FIXED_NOW })
    await reopenedAgain.init()
    expect((await reopenedAgain.getLibrary()).activeBookId).toBe(initial.activeBookId)
  })

  it('新建空族系后，第一位成员成为始祖且成员统计更新', async () => {
    const dir = await makeTempDir()
    const store = new FamilyStore(dir, { now: () => FIXED_NOW })
    await store.init()

    const created = await store.createBook({ name: '钱氏宗谱' })
    expect(created.document.persons).toHaveLength(0)
    expect(created.document.meta.founderId).toBeNull()

    const createdPerson = await store.upsertPerson({
      profile: sampleProfile('钱启明'),
      parentIds: { fatherId: null, motherId: null },
      spouseIds: [],
    })
    expect(createdPerson.document.persons).toHaveLength(1)
    expect(createdPerson.document.meta.founderId).toBe(createdPerson.personId)
    const library = await store.getLibrary()
    expect(library.books.find((book) => book.id === created.activeBookId)?.memberCount).toBe(1)
  })

  it('拒绝重复族系名称、空名称和不存在的族系，且不写入脏数据', async () => {
    const dir = await makeTempDir()
    const store = new FamilyStore(dir, { now: () => FIXED_NOW })
    await store.init()

    await expect(store.createBook({ name: ' 陈氏宗谱 ' })).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    })
    await expect(store.createBook({ name: '   ' })).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    })
    await expect(store.switchBook('missing-book')).rejects.toMatchObject({ code: 'NOT_FOUND' })

    const library = await store.getLibrary()
    expect(library.books).toHaveLength(1)
    expect(library.activeBookId).toBe('book-chen')
  })

  it('损坏的族谱库结构不会被覆盖', async () => {
    const dir = await makeTempDir()
    const filePath = join(dir, 'family-tree.json')
    const invalid = { schemaVersion: 2, activeBookId: 'missing', books: [] }
    await writeFile(filePath, JSON.stringify(invalid), 'utf8')

    const store = new FamilyStore(dir, { now: () => FIXED_NOW })
    await store.init()

    expect(store.getFatalError()?.code).toBe('DATA_CORRUPT')
    expect(JSON.parse(await readFile(filePath, 'utf8'))).toEqual(invalid)
    await expect(store.getLibrary()).rejects.toMatchObject({ code: 'DATA_CORRUPT' })
  })

  it('并发写入会串行执行，不互相覆盖', async () => {
    const dir = await makeTempDir()
    const store = new FamilyStore(dir, { now: () => FIXED_NOW })
    await store.init()

    const results = await Promise.all(
      ['甲一', '乙二', '丙三'].map((name) =>
        store.upsertPerson({
          profile: sampleProfile(name),
          parentIds: { fatherId: null, motherId: null },
          spouseIds: [],
        }),
      ),
    )
    expect(results).toHaveLength(3)

    const doc = await store.getSnapshot()
    expect(doc.persons).toHaveLength(17)
    for (const name of ['甲一', '乙二', '丙三']) {
      expect(doc.persons.some((person) => person.name === name)).toBe(true)
    }
    expect(validateDocument(doc)).toEqual([])
  })

  it('自动备份只保留最近 5 份', async () => {
    const dir = await makeTempDir()
    const store = new FamilyStore(dir, { now: () => FIXED_NOW })
    await store.init()

    for (let index = 0; index < 8; index += 1) {
      await store.upsertPerson({
        profile: sampleProfile(`备份测试${index}`),
        parentIds: { fatherId: null, motherId: null },
        spouseIds: [],
      })
    }

    const backups = (await readdir(join(dir, 'backups'))).filter((name) =>
      name.startsWith('family-tree-'),
    )
    expect(backups).toHaveLength(5)
  })

  it('损坏的 JSON 不会被覆盖，会保留副本并返回明确错误', async () => {
    const dir = await makeTempDir()
    const filePath = join(dir, 'family-tree.json')
    const brokenContent = '{ this is not json'
    await writeFile(filePath, brokenContent, 'utf8')

    const store = new FamilyStore(dir, { now: () => FIXED_NOW })
    await store.init()

    expect(store.getFatalError()?.code).toBe('DATA_CORRUPT')
    expect(await readFile(filePath, 'utf8')).toBe(brokenContent)

    const files = await readdir(dir)
    expect(files.some((name) => name.startsWith('family-tree.corrupt-'))).toBe(true)

    await expect(store.getSnapshot()).rejects.toMatchObject({ code: 'DATA_CORRUPT' })
    await expect(
      store.upsertPerson({
        profile: sampleProfile('不应写入'),
        spouseIds: [],
      }),
    ).rejects.toBeInstanceOf(AppError)
    expect(await readFile(filePath, 'utf8')).toBe(brokenContent)
  })

  it('结构非法但 JSON 合法时会保留原文件，不静默替换成示例谱', async () => {
    const dir = await makeTempDir()
    const filePath = join(dir, 'family-tree.json')
    const invalid = { schemaVersion: 1, meta: { id: 'x', name: '坏数据' }, persons: [], unions: [] }
    await writeFile(filePath, JSON.stringify(invalid), 'utf8')

    const store = new FamilyStore(dir, { now: () => FIXED_NOW })
    await store.init()

    expect(store.getFatalError()?.code).toBe('DATA_CORRUPT')
    expect(JSON.parse(await readFile(filePath, 'utf8'))).toEqual(invalid)
    await expect(store.getSnapshot()).rejects.toMatchObject({ code: 'DATA_CORRUPT' })
  })

  it('数据目录不可用时返回存储错误，而不是崩溃', async () => {
    const dir = await makeTempDir()
    const pathAsFile = join(dir, 'not-a-directory')
    await writeFile(pathAsFile, 'occupied', 'utf8')

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const store = new FamilyStore(pathAsFile, { now: () => FIXED_NOW })
    await expect(store.init()).resolves.toBeUndefined()
    expect(store.getFatalError()?.code).toBe('STORAGE_ERROR')
    await expect(store.getSnapshot()).rejects.toMatchObject({ code: 'STORAGE_ERROR' })
    expect(errorSpy).toHaveBeenCalled()
    errorSpy.mockRestore()
  })

  it('数据目录可以是新建的嵌套目录', async () => {
    const dir = await makeTempDir()
    const nested = join(dir, 'deep', 'data')
    await mkdir(join(dir, 'deep'))
    const store = new FamilyStore(nested, { now: () => FIXED_NOW })
    await store.init()
    expect(store.getFatalError()).toBeNull()
    expect((await store.getSnapshot()).persons).toHaveLength(14)
  })
})
