import { create } from 'zustand'
import type { HightouchCredentials, SegmentCredentials } from '@/types'

/**
 * Ask the server to expire this user's cached schema metadata.
 * Fire-and-forget with keepalive so it still runs during tab close.
 */
function purgeServerCache(segmentToken?: string, hightouchKey?: string) {
  if (!segmentToken && !hightouchKey) return
  const headers: Record<string, string> = {}
  if (segmentToken) headers['x-segment-token'] = segmentToken
  if (hightouchKey) headers['x-ht-api-key'] = hightouchKey
  try {
    fetch('/api/cache', { method: 'DELETE', headers, keepalive: true }).catch(() => {})
  } catch {
    // Best effort: the 10-minute TTL still bounds how long anything is cached
  }
}

interface CredentialStore {
  hightouchCredentials: HightouchCredentials | null
  segmentCredentials: SegmentCredentials | null
  lastActivity: number
  setHightouchCredentials: (creds: HightouchCredentials) => void
  setSegmentCredentials: (creds: SegmentCredentials) => void
  clearAll: () => void
  /** True when cookie-based credentials are set (Event Forwarding / GraphQL) */
  hasHightouchCookieCredentials: () => boolean
  /** True when the REST API key is set (Contracts) */
  hasHightouchApiKeyCredentials: () => boolean
  /** True when any Hightouch credential set is complete */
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

  clearAll: () => {
    const { segmentCredentials, hightouchCredentials } = get()
    purgeServerCache(segmentCredentials?.apiToken, hightouchCredentials?.apiKey)
    set({
      hightouchCredentials: null,
      segmentCredentials: null,
      lastActivity: 0,
    })
  },

  hasHightouchCookieCredentials: () => {
    const creds = get().hightouchCredentials
    if (!creds) return false
    return (
      creds.htCookie.trim() !== '' &&
      creds.htjsUserId.trim() !== '' &&
      creds.workspaceId.trim() !== ''
    )
  },

  hasHightouchApiKeyCredentials: () => {
    const creds = get().hightouchCredentials
    if (!creds) return false
    return creds.apiKey.trim() !== ''
  },

  hasHightouchCredentials: () => {
    const store = get()
    return store.hasHightouchCookieCredentials() || store.hasHightouchApiKeyCredentials()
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
