import { create } from 'zustand'
import type { SyncConfig, SyncResult } from '@/types'

interface SyncStore {
  syncs: SyncConfig[]
  results: SyncResult[]
  isCreating: boolean
  addSync: (config: SyncConfig) => void
  addSyncs: (configs: SyncConfig[]) => void
  removeSync: (id: string) => void
  updateSync: (id: string, updates: Partial<SyncConfig>) => void
  clearSyncs: () => void
  setResults: (results: SyncResult[]) => void
  updateResult: (syncId: string, updates: Partial<SyncResult>) => void
  setIsCreating: (val: boolean) => void
}

export const useSyncStore = create<SyncStore>((set) => ({
  syncs: [],
  results: [],
  isCreating: false,

  addSync: (config) =>
    set((state) => ({ syncs: [...state.syncs, config] })),

  addSyncs: (configs) =>
    set((state) => ({ syncs: [...state.syncs, ...configs] })),

  removeSync: (id) =>
    set((state) => ({ syncs: state.syncs.filter((s) => s.id !== id) })),

  updateSync: (id, updates) =>
    set((state) => ({
      syncs: state.syncs.map((s) =>
        s.id === id ? { ...s, ...updates } : s
      ),
    })),

  clearSyncs: () => set({ syncs: [], results: [] }),

  setResults: (results) => set({ results }),

  updateResult: (syncId, updates) =>
    set((state) => ({
      results: state.results.map((r) =>
        r.syncId === syncId ? { ...r, ...updates } : r
      ),
    })),

  setIsCreating: (val) => set({ isCreating: val }),
}))
