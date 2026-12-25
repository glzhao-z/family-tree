import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@shared/errors'
import type { FamilyBookDocument, PersonProfileInput } from '@shared/types'
import { validateDocument } from '@shared/validation'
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

async function readDoc(filePath: string): Promise<FamilyBookDocument> {
  return JSON.parse(await readFile(filePath, 'utf8')) as FamilyBookDocument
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
    expect(validateDocument(await readDoc(info.filePath))).toEqual([])
    const files = await readdir(dir)
    expect(files).toContain('family-tree.json')
    expect(files).toContain('backups')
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
