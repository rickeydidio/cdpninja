import { create } from 'zustand'
import type { AppMode, NavSection } from '@/types'

interface AppStore {
  mode: AppMode
  activeSection: NavSection
  setMode: (mode: AppMode) => void
  setActiveSection: (section: NavSection) => void
}

export const useAppStore = create<AppStore>((set) => ({
  mode: 'hightouch',
  activeSection: 'event-forwarding',
  setMode: (mode) => set({ mode }),
  setActiveSection: (section) => set({ activeSection: section }),
}))
