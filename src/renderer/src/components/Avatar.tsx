import type { CSSProperties } from 'react'
import type { Person } from '@shared/types'

const TONES = [
  { bg: '#e2ece6', fg: '#315a4a' },
  { bg: '#f2e0d8', fg: '#934432' },
  { bg: '#f2e8d2', fg: '#80602a' },
  { bg: '#e7ebd8', fg: '#586733' },
  { bg: '#eee1e8', fg: '#74425f' },
  { bg: '#e2e8ee', fg: '#405c72' },
  { bg: '#eee5da', fg: '#735f4b' },
]

function toneFor(id: string): (typeof TONES)[number] {
  let hash = 0
  for (const character of id) {
    hash = (hash * 31 + (character.codePointAt(0) ?? 0)) % 9973
  }
  return TONES[hash % TONES.length]!
}

type AvatarSize = 'xs' | 'sm' | 'md' | 'lg'

interface AvatarProps {
  person: Pick<Person, 'id' | 'name'>
  size?: AvatarSize
  className?: string
}

export function Avatar({ person, size = 'sm', className }: AvatarProps) {
  const tone = toneFor(person.id)
  const initial = Array.from(person.name.trim())[0] ?? '·'
  const style = {
    '--avatar-bg': tone.bg,
    '--avatar-fg': tone.fg,
  } as CSSProperties

  return (
    <span
      className={`avatar avatar--${size}${className ? ` ${className}` : ''}`}
      style={style}
      aria-hidden="true"
    >
      {initial}
    </span>
  )
}
