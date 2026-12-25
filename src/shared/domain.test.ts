import { describe, expect, it } from 'vitest'
import { removePerson, upsertPerson } from './commands'
import { formatPartialDate, isDeathBeforeBirth, parseDateInput } from './dates'
import { createDemoDocument } from './demo'
import { AppError } from './errors'
import { deriveGenerations } from './generations'
import {
  getBiologicalParentLink,
  getChildrenEntries,
  getParentEntries,
  getParentSlots,
  getSpouseIds,
} from './relations'
import type {
  FamilyBookDocument,
  Gender,
  LifeStatus,
  Person,
  PersonEditorInput,
  PersonProfileInput,
} from './types'
import { validateDocument } from './validation'

const NOW = '2026-01-01T00:00:00.000Z'

function profileFrom(person: Person): PersonProfileInput {
  return {
    name: person.name,
    courtesyName: person.courtesyName,
    aliases: person.aliases,
    gender: person.gender,
    lifeStatus: person.lifeStatus,
    birth: person.birth,
    death: person.death,
    birthPlace: person.birthPlace,
    ancestralHome: person.ancestralHome,
    residence: person.residence,
    occupation: person.occupation,
    biography: person.biography,
    privacy: person.privacy,
    generationOverride: person.generationOverride,
  }
}

function personIn(doc: FamilyBookDocument, id: string): Person {
  const person = doc.persons.find((item) => item.id === id)
  if (!person) throw new Error(`找不到测试人物 ${id}`)
  return person
}

function updateExisting(
  doc: FamilyBookDocument,
  id: string,
  patch: Partial<PersonEditorInput>,
): FamilyBookDocument {
  const person = personIn(doc, id)
  return upsertPerson(
    doc,
    {
      personId: id,
      profile: profileFrom(person),
      ...patch,
    },
    { now: NOW },
  ).document
}

function emptyDoc(): FamilyBookDocument {
  return {
    schemaVersion: 1,
    meta: {
      id: 'test-book',
      name: '测试族谱',
      founderId: null,
      createdAt: NOW,
      updatedAt: NOW,
    },
    persons: [],
    unions: [],
    childLinks: [],
  }
}

function profile(
  name: string,
  overrides: Partial<PersonProfileInput> = {},
): PersonProfileInput {
  return {
    name,
    gender: 'unknown' as Gender,
    lifeStatus: 'living' as LifeStatus,
    ...overrides,
  }
}

function findByName(doc: FamilyBookDocument, name: string): Person {
  const person = doc.persons.find((item) => item.name === name)
  if (!person) throw new Error(`找不到人物 ${name}`)
  return person
}

describe('示例族谱', () => {
  it('结构有效，包含 14 位成员、5 个家庭单元和 8 条亲子链接', () => {
    const doc = createDemoDocument(NOW)
    expect(validateDocument(doc)).toEqual([])
    expect(doc.persons).toHaveLength(14)
    expect(doc.unions).toHaveLength(5)
    expect(doc.childLinks).toHaveLength(8)
    expect(doc.meta.founderId).toBe('p-shouren')
  })

  it('世次按血缘关系推导，伴侣同世', () => {
    const doc = createDemoDocument(NOW)
    const generations = deriveGenerations(doc)

    expect(generations.get('p-shouren')).toBe(1)
    expect(generations.get('p-xiuzhen')).toBe(1)
    expect(generations.get('p-huaiyuan')).toBe(2)
    expect(generations.get('p-wanqing')).toBe(2)
    expect(generations.get('p-mingzhe')).toBe(3)
    expect(generations.get('p-jingyi')).toBe(3)
    expect(generations.get('p-zhixing')).toBe(4)
    expect(generations.get('p-minghui')).toBe(3)
    expect(generations.get('p-zhiwei')).toBe(4)
    expect(generations.size).toBe(doc.persons.length)
  })

  it('可以读取父母、配偶、子女与表单槽位', () => {
    const doc = createDemoDocument(NOW)

    const parents = getParentEntries(doc, 'p-zhixing')
    expect(parents.map((entry) => [entry.person.name, entry.role])).toEqual([
      ['陈明哲', 'father'],
      ['周静怡', 'mother'],
    ])
    expect(getParentSlots(doc, 'p-zhixing')).toEqual({
      fatherId: 'p-mingzhe',
      motherId: 'p-jingyi',
    })
    expect(getSpouseIds(doc, 'p-mingzhe')).toEqual(['p-jingyi'])
    expect(getChildrenEntries(doc, 'p-shouren').map((entry) => entry.person.name)).toEqual([
      '陈怀远',
      '陈怀瑾',
    ])
  })
})

describe('日期输入', () => {
  it('解析年、年月、完整日期和中文写法', () => {
    expect(parseDateInput('1918')).toEqual({
      precision: 'year',
      year: 1918,
      calendar: 'gregorian',
    })
    expect(parseDateInput('1918年3月')).toEqual({
      precision: 'month',
      year: 1918,
      month: 3,
      calendar: 'gregorian',
    })
    expect(parseDateInput('1918年3月12日')).toEqual({
      precision: 'day',
      year: 1918,
      month: 3,
      day: 12,
      calendar: 'gregorian',
    })
    expect(formatPartialDate(parseDateInput('1949-01-15'))).toBe('1949年1月15日')
    expect(parseDateInput('约1940年')).toEqual({
      precision: 'text',
      text: '约1940年',
      calendar: 'unknown',
    })
    expect(parseDateInput('')).toBeUndefined()
  })

  it('拒绝不存在的日期', () => {
    expect(() => parseDateInput('1918-02-30')).toThrow(AppError)
    expect(() => parseDateInput('1918-13')).toThrow(AppError)
  })

  it('可以比较生卒年', () => {
    expect(isDeathBeforeBirth(parseDateInput('1949-01-15'), parseDateInput('1948-12-01'))).toBe(
      true,
    )
    expect(isDeathBeforeBirth(parseDateInput('1949-01-15'), parseDateInput('1949-01-15'))).toBe(
      false,
    )
  })
})

describe('关系命令', () => {
  it('新增带父母的成员时复用已有家庭单元并生成下一世', () => {
    const doc = createDemoDocument(NOW)
    const result = upsertPerson(
      doc,
      {
        profile: profile('陈知远', { gender: 'male' }),
        parentIds: { fatherId: 'p-mingzhe', motherId: 'p-jingyi' },
        spouseIds: [],
      },
      { now: NOW },
    )

    const next = result.document
    const child = personIn(next, result.personId)
    expect(next.persons).toHaveLength(15)
    expect(next.unions).toHaveLength(5)
    expect(next.childLinks).toHaveLength(9)
    expect(deriveGenerations(next).get(child.id)).toBe(4)
    expect(getParentSlots(next, child.id)).toEqual({
      fatherId: 'p-mingzhe',
      motherId: 'p-jingyi',
    })
    expect(validateDocument(next)).toEqual([])
  })

  it('新增带配偶的成员会创建婚姻关系，解除无子女婚姻时删除家庭单元', () => {
    let doc = createDemoDocument(NOW)
    doc = upsertPerson(
      doc,
      {
        profile: profile('周予安', { gender: 'male' }),
        parentIds: { fatherId: null, motherId: null },
        spouseIds: [],
      },
      { now: NOW },
    ).document
    const person = findByName(doc, '周予安')

    doc = updateExisting(doc, person.id, { spouseIds: ['p-minghui'] })
    expect(getSpouseIds(doc, person.id)).toEqual(['p-minghui'])
    expect(getSpouseIds(doc, 'p-minghui')).toContain(person.id)
    expect(doc.unions).toHaveLength(6)

    doc = updateExisting(doc, person.id, { spouseIds: [] })
    expect(getSpouseIds(doc, person.id)).toEqual([])
    expect(getSpouseIds(doc, 'p-minghui')).not.toContain(person.id)
    expect(doc.unions).toHaveLength(5)
    expect(validateDocument(doc)).toEqual([])
  })

  it('有子女的婚姻解除后转为共同父母，重新登记配偶时升级而非重复', () => {
    let doc = createDemoDocument(NOW)
    const beforeUnions = doc.unions.length

    doc = updateExisting(doc, 'p-wanqing', { spouseIds: [] })
    const unionAfterRemove = doc.unions.find((union) =>
      union.partnerIds.includes('p-wanqing') && union.partnerIds.includes('p-huaiyuan'),
    )
    expect(unionAfterRemove?.kind).toBe('coparent')
    expect(getSpouseIds(doc, 'p-wanqing')).toEqual([])
    expect(getParentEntries(doc, 'p-mingzhe').map((entry) => entry.person.id)).toEqual([
      'p-huaiyuan',
      'p-wanqing',
    ])
    expect(validateDocument(doc)).toEqual([])

    doc = updateExisting(doc, 'p-wanqing', { spouseIds: ['p-huaiyuan'] })
    const unionsForPair = doc.unions.filter(
      (union) => union.partnerIds.includes('p-wanqing') && union.partnerIds.includes('p-huaiyuan'),
    )
    expect(unionsForPair).toHaveLength(1)
    expect(unionsForPair[0]?.kind).toBe('marriage')
    expect(doc.unions).toHaveLength(beforeUnions)
    expect(validateDocument(doc)).toEqual([])
  })

  it('允许一位人物拥有多段婚姻，并在表单中保留父母槽位', () => {
    let doc = createDemoDocument(NOW)
    doc = upsertPerson(
      doc,
      { profile: profile('顾清和', { gender: 'female' }), parentIds: {}, spouseIds: [] },
      { now: NOW },
    ).document
    const spouseName = '顾清和'
    for (const name of ['陆远', '沈青']) {
      doc = upsertPerson(
        doc,
        { profile: profile(name, { gender: 'male' }), parentIds: {}, spouseIds: [] },
        { now: NOW },
      ).document
    }
    const lu = findByName(doc, '陆远')
    const shen = findByName(doc, '沈青')
    doc = updateExisting(doc, findByName(doc, spouseName).id, { spouseIds: [lu.id, shen.id] })
    const gu = findByName(doc, spouseName)

    expect(getSpouseIds(doc, gu.id).sort()).toEqual([lu.id, shen.id].sort())
    expect(doc.unions.filter((union) => union.partnerIds.includes(gu.id))).toHaveLength(2)
    expect(validateDocument(doc)).toEqual([])
  })

  it('新增成员时可根据父母创建共同父母家庭单元，登记配偶时升级为婚姻', () => {
    let doc = emptyDoc()
    doc = upsertPerson(
      doc,
      { profile: profile('甲', { gender: 'male' }), parentIds: {}, spouseIds: [] },
      { now: NOW },
    ).document
    doc = upsertPerson(
      doc,
      { profile: profile('乙', { gender: 'female' }), parentIds: {}, spouseIds: [] },
      { now: NOW },
    ).document
    const a = findByName(doc, '甲')
    const b = findByName(doc, '乙')

    doc = upsertPerson(
      doc,
      {
        profile: profile('丙', { gender: 'unknown' }),
        parentIds: { fatherId: a.id, motherId: b.id },
        spouseIds: [],
      },
      { now: NOW },
    ).document
    const child = findByName(doc, '丙')
    const coparentUnion = doc.unions.find((union) =>
      union.partnerIds.includes(a.id) && union.partnerIds.includes(b.id),
    )
    expect(coparentUnion?.kind).toBe('coparent')
    expect(getSpouseIds(doc, a.id)).toEqual([])

    const before = doc.unions.length
    doc = updateExisting(doc, a.id, { spouseIds: [b.id] })
    const upgraded = doc.unions.find(
      (union) => union.partnerIds.includes(a.id) && union.partnerIds.includes(b.id),
    )
    expect(upgraded?.id).toBe(coparentUnion?.id)
    expect(upgraded?.kind).toBe('marriage')
    expect(doc.unions).toHaveLength(before)
    expect(getParentSlots(doc, child.id)).toEqual({ fatherId: a.id, motherId: b.id })

    doc = updateExisting(doc, a.id, { spouseIds: [] })
    expect(getSpouseIds(doc, a.id)).toEqual([])
    expect(
      doc.unions.find((union) => union.partnerIds.includes(a.id) && union.partnerIds.includes(b.id))
        ?.kind,
    ).toBe('coparent')
    expect(validateDocument(doc)).toEqual([])
  })

  it('移出有子女的成员时保留其余父母与子女，并自动重选始祖', () => {
    const doc = createDemoDocument(NOW)
    const next = removePerson(doc, 'p-shouren', { now: NOW }).document

    expect(next.persons).toHaveLength(13)
    expect(next.meta.founderId).toBe('p-xiuzhen')
    expect(getParentEntries(next, 'p-huaiyuan').map((entry) => entry.person.name)).toEqual([
      '林秀贞',
    ])
    expect(getChildrenEntries(next, 'p-xiuzhen').map((entry) => entry.person.name)).toEqual([
      '陈怀远',
      '陈怀瑾',
    ])
    expect(next.unions.find((union) => union.id === 'u-shouren-xiuzhen')?.kind).toBe('coparent')
    expect(validateDocument(next)).toEqual([])
    expect(deriveGenerations(next).get('p-xiuzhen')).toBe(1)
    expect(deriveGenerations(next).get('p-zhixing')).toBe(4)
  })

  it('移出无子女、无配偶的成员时清理其亲子链接', () => {
    const doc = createDemoDocument(NOW)
    const next = removePerson(doc, 'p-minghui', { now: NOW }).document

    expect(next.persons).toHaveLength(13)
    expect(next.childLinks.some((link) => link.childId === 'p-minghui')).toBe(false)
    expect(next.meta.founderId).toBe('p-shouren')
    expect(validateDocument(next)).toEqual([])
  })

  it('阻止把自己设为父母、父母重合或形成祖先环', () => {
    const doc = createDemoDocument(NOW)

    expect(() => updateExisting(doc, 'p-shouren', { parentIds: { fatherId: 'p-shouren' } })).toThrow(
      /不能成为自己的父母/,
    )
    expect(() =>
      updateExisting(doc, 'p-shouren', {
        parentIds: { fatherId: 'p-zhixing', motherId: 'p-zhixing' },
      }),
    ).toThrow(/不能是同一个人/)

    const cycleDoc = createDemoDocument(NOW)
    expect(() =>
      upsertPerson(
        cycleDoc,
        {
          personId: 'p-shouren',
          profile: profileFrom(personIn(cycleDoc, 'p-shouren')),
          parentIds: { fatherId: 'p-zhixing', motherId: null },
        },
        { now: NOW },
      ),
    ).toThrow(/祖先环/)
  })

  it('阻止人物与自己的祖先/后代成为伴侣', () => {
    const doc = createDemoDocument(NOW)
    expect(() => updateExisting(doc, 'p-zhixing', { spouseIds: ['p-mingzhe'] })).toThrow(
      /祖先与后代/,
    )
    expect(() => updateExisting(doc, 'p-mingzhe', { spouseIds: ['p-zhixing'] })).toThrow(
      /祖先与后代/,
    )
  })

  it('校验姓名与生卒日期，并在有逝世日期时自动改为已故', () => {
    const doc = createDemoDocument(NOW)
    expect(() =>
      upsertPerson(doc, { profile: profile('  '), spouseIds: [] }, { now: NOW }),
    ).toThrow(/请填写姓名/)

    expect(() =>
      upsertPerson(
        doc,
        {
          profile: profile('日期测试', {
            birth: parseDateInput('1950-01-01'),
            death: parseDateInput('1949-01-01'),
          }),
          spouseIds: [],
        },
        { now: NOW },
      ),
    ).toThrow(/逝世日期不能早于出生日期/)

    const result = upsertPerson(
      doc,
      {
        profile: profile('自动状态', {
          lifeStatus: 'living',
          birth: parseDateInput('1950-01-01'),
          death: parseDateInput('2020-01-01'),
        }),
        spouseIds: [],
      },
      { now: NOW },
    )
    expect(personIn(result.document, result.personId).lifeStatus).toBe('deceased')
    expect(personIn(result.document, result.personId).birth?.year).toBe(1950)
  })

  it('只编辑姓名时保留未提交的父母与配偶关系', () => {
    const doc = createDemoDocument(NOW)
    const before = getBiologicalParentLink(doc, 'p-zhixing')
    const next = upsertPerson(
      doc,
      {
        personId: 'p-zhixing',
        profile: { ...profileFrom(personIn(doc, 'p-zhixing')), occupation: '建筑师' },
      },
      { now: NOW },
    ).document

    expect(personIn(next, 'p-zhixing').occupation).toBe('建筑师')
    expect(next.childLinks.filter((link) => link.childId === 'p-zhixing')).toHaveLength(1)
    expect(getBiologicalParentLink(next, 'p-zhixing')?.unionId).toBe(before?.unionId)
    expect(getSpouseIds(next, 'p-zhixing')).toEqual([])
  })
})

describe('文档校验', () => {
  it('拒绝重复家庭单元、配偶自指、错误日期与重复亲生链接', () => {
    const doc = createDemoDocument(NOW)

    const duplicateUnion: FamilyBookDocument = structuredClone(doc)
    duplicateUnion.unions.push({
      ...duplicateUnion.unions[0]!,
      id: 'u-duplicate',
    })
    expect(validateDocument(duplicateUnion).join('；')).toMatch(/重复的家庭单元/)

    const selfUnion = structuredClone(doc)
    selfUnion.unions.push({
      id: 'u-self',
      partnerIds: ['p-minghui', 'p-minghui'],
      kind: 'marriage',
      createdAt: NOW,
      updatedAt: NOW,
    })
    expect(validateDocument(selfUnion).join('；')).toMatch(/重复的伴侣/)

    const badDate = structuredClone(doc)
    badDate.persons[0]!.birth = { precision: 'day', year: 1918, month: 2, day: 30 }
    expect(validateDocument(badDate).join('；')).toMatch(/日期不存在/)

    const duplicateBio = structuredClone(doc)
    duplicateBio.childLinks.push({
      id: 'cl-duplicate',
      childId: 'p-zhixing',
      unionId: 'u-mingzhe-jingyi',
      relation: 'biological',
      createdAt: NOW,
      updatedAt: NOW,
    })
    expect(validateDocument(duplicateBio).join('；')).toMatch(/多条亲生父母链接/)
  })

  it('拒绝 JSON 中的非法日期结构和缺失引用', () => {
    const doc = createDemoDocument(NOW) as unknown as Record<string, unknown>
    const broken = structuredClone(doc) as { persons: Array<Record<string, unknown>> }
    broken.persons[0]!.birth = { precision: 'year' }
    expect(validateDocument(broken).join('；')).toMatch(/日期需要包含年份/)

    const missing = structuredClone(doc)
    ;(missing as { meta: { founderId: string } }).meta.founderId = 'p-missing'
    expect(validateDocument(missing).join('；')).toMatch(/founderId 指向了不存在/)
  })
})
