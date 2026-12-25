import { AppError } from './errors'
import type { DateCalendar, DatePrecision, PartialDate } from './types'

const DATE_PATTERN = /^(\d{4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?$/

const PRECISIONS: readonly DatePrecision[] = ['day', 'month', 'year', 'text', 'unknown']
const CALENDARS: readonly DateCalendar[] = ['gregorian', 'lunar', 'unknown']

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value)
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
    return leap ? 29 : 28
  }
  return [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0
}

function normalizeNumericText(text: string): string {
  return text
    .trim()
    .replace(/\s+/g, '')
    .replace(/年/g, '-')
    .replace(/月/g, '-')
    .replace(/日/g, '')
    .replace(/[./]/g, '-')
    .replace(/-+$/g, '')
}

/**
 * 接受 1918 / 1918-03 / 1918-03-12 / 1918年3月12日 等写法。
 * 无法解析为数字日期的文本会被保留为 precision: 'text' 的原始记录。
 */
export function parseDateInput(input: string | null | undefined): PartialDate | undefined {
  const raw = (input ?? '').trim()
  if (!raw) return undefined

  const normalized = normalizeNumericText(raw)
  const match = DATE_PATTERN.exec(normalized)
  if (!match) {
    return { precision: 'text', text: raw, calendar: 'unknown' }
  }

  const year = Number(match[1])
  const month = match[2] === undefined ? undefined : Number(match[2])
  const day = match[3] === undefined ? undefined : Number(match[3])

  if (year < 1 || year > 9999) {
    throw new AppError('VALIDATION_ERROR', '年份需在 1 到 9999 之间。')
  }
  if (month !== undefined && (month < 1 || month > 12)) {
    throw new AppError('VALIDATION_ERROR', '月份需在 1 到 12 之间。')
  }
  if (day !== undefined) {
    if (month === undefined) {
      throw new AppError('VALIDATION_ERROR', '填写日期时必须同时填写月份。')
    }
    if (day < 1 || day > daysInMonth(year, month)) {
      throw new AppError('VALIDATION_ERROR', '日期不存在，请检查月份和日期。')
    }
  }

  const precision: DatePrecision =
    day !== undefined ? 'day' : month !== undefined ? 'month' : 'year'
  const date: PartialDate = { precision, year, calendar: 'gregorian' }
  if (month !== undefined) date.month = month
  if (day !== undefined) date.day = day
  return date
}

export function validatePartialDateValue(value: unknown): string | null {
  if (!isRecord(value)) return '日期字段必须是对象。'
  if (
    typeof value.precision !== 'string' ||
    !PRECISIONS.includes(value.precision as DatePrecision)
  ) {
    return '日期的精度类型无效。'
  }
  const precision = value.precision as DatePrecision

  if (value.calendar !== undefined) {
    if (typeof value.calendar !== 'string' || !CALENDARS.includes(value.calendar as DateCalendar)) {
      return '日期的历法类型无效。'
    }
  }

  const hasYear = value.year !== undefined
  const hasMonth = value.month !== undefined
  const hasDay = value.day !== undefined

  if (hasYear && (!isInteger(value.year) || value.year < 1 || value.year > 9999)) {
    return '年份需为 1 到 9999 之间的整数。'
  }
  if (hasMonth && (!isInteger(value.month) || value.month < 1 || value.month > 12)) {
    return '月份需为 1 到 12 之间的整数。'
  }
  if (hasMonth && !hasYear) return '填写月份时必须填写年份。'
  if (hasDay && (!hasMonth || !hasYear)) return '填写日期时必须填写年份和月份。'
  if (hasDay) {
    const year = value.year as number
    const month = value.month as number
    const day = value.day as number
    if (!isInteger(day) || day < 1 || day > daysInMonth(year, month)) {
      return '日期不存在，请检查月份和日期。'
    }
  }

  if (value.text !== undefined && typeof value.text !== 'string') {
    return '日期的文本描述必须是字符串。'
  }

  if (precision === 'day' && (!hasYear || !hasMonth || !hasDay)) return '日期需要包含年、月、日。'
  if (precision === 'month' && (!hasYear || !hasMonth)) return '日期需要包含年和月。'
  if (precision === 'year' && !hasYear) return '日期需要包含年份。'
  if (precision === 'text' && (!value.text || value.text.trim().length === 0)) {
    return '文本日期不能为空。'
  }
  if (precision === 'unknown' && hasDay && !hasMonth) return '日期结构不完整。'

  return null
}

export function formatPartialDate(date: PartialDate | null | undefined): string {
  if (!date) return ''
  if (date.precision === 'text' || !date.year) return date.text?.trim() ?? ''

  let text = `${date.year}年`
  if (date.month !== undefined) {
    text += `${date.month}月`
    if (date.day !== undefined) text += `${date.day}日`
  }
  if (date.text?.trim() && date.precision === 'unknown') return date.text.trim()
  return date.calendar === 'lunar' ? `农历${text}` : text
}

export function formatPartialDateInput(date: PartialDate | null | undefined): string {
  if (!date) return ''
  if (date.precision === 'text') return date.text ?? ''
  if (!date.year) return date.text ?? ''

  let text = String(date.year)
  if (date.month !== undefined) {
    text += `-${String(date.month).padStart(2, '0')}`
    if (date.day !== undefined) text += `-${String(date.day).padStart(2, '0')}`
  }
  return text
}

export function formatYear(date: PartialDate | null | undefined): string {
  if (!date) return ''
  if (date.year !== undefined) return String(date.year)
  return date.text?.trim() ?? ''
}

/** 只比较双方都已知的部分；任何一方信息不足时返回 false。 */
export function isDeathBeforeBirth(
  birth: PartialDate | null | undefined,
  death: PartialDate | null | undefined,
): boolean {
  if (!birth?.year || !death?.year) return false
  if (death.year !== birth.year) return death.year < birth.year
  if (birth.month === undefined || death.month === undefined) return false
  if (death.month !== birth.month) return death.month < birth.month
  if (birth.day === undefined || death.day === undefined) return false
  return death.day < birth.day
}

export function compareDateValues(
  a: PartialDate | null | undefined,
  b: PartialDate | null | undefined,
): number {
  const aValue = dateSortValue(a)
  const bValue = dateSortValue(b)
  return aValue - bValue
}

function dateSortValue(date: PartialDate | null | undefined): number {
  if (!date?.year) return Number.POSITIVE_INFINITY
  const month = date.month ?? 0
  const day = date.day ?? 0
  return date.year * 10000 + month * 100 + day
}
