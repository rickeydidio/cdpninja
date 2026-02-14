import { create } from 'zustand'
import type { HightouchCredentials, SegmentCredentials } from '@/types'

interface CredentialStore {
  hightouchCredentials: HightouchCredentials | null
  segmentCredentials: SegmentCredentials | null
  lastActivity: number
  setHightouchCredentials: (creds: HightouchCredentials) => void
  setSegmentCredentials: (creds: SegmentCredentials) => void
  clearAll: () => void
  hasHightouchCredentials: () => boolean
  hasSegmentCredentials: () => boolean
  updateActivity: () => void
}

export const useCredentialStore = create<CredentialStore>((set, get) => ({
  hightouchCredentials: null,
  segmentCredentials: null,
  lastActivity: Date.now(),

  setHightouchCredentials: (creds) =>
    set({ hightouchCredentials: creds, lastActivity: Date.now() }),

  setSegmentCredentials: (creds) =>
    set({ segmentCredentials: creds, lastActivity: Date.now() }),

  clearAll: () =>
    set({
      hightouchCredentials: null,
      segmentCredentials: null,
      lastActivity: 0,
    }),

  hasHightouchCredentials: () => {
    const creds = get().hightouchCredentials
    if (!creds) return false
    return (
      creds.htCookie.trim() !== '' &&
      creds.htjsUserId.trim() !== '' &&
      creds.workspaceId.trim() !== ''
    )
  },

  hasSegmentCredentials: () => {
    const creds = get().segmentCredentials
    if (!creds) return false
    return (
      creds.apiToken.trim() !== '' &&
      creds.workspaceSlug.trim() !== ''
    )
  },

  updateActivity: () => set({ lastActivity: Date.now() }),
}))
