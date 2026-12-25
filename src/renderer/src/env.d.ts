import type { FamilyApi } from '@shared/ipc'

declare global {
  interface Window {
    familyApi: FamilyApi
  }
}

export {}
