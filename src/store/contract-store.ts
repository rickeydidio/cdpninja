import { create } from 'zustand'
import type { Contract, ContractResult } from '@/types'

interface ContractStore {
  // Fetched contracts from API
  contracts: Contract[]
  setContracts: (contracts: Contract[]) => void

  // Loading state for list fetch
  listStatus: "idle" | "loading" | "success" | "error"
  listError: string | null
  setListStatus: (status: ContractStore["listStatus"], error?: string) => void

  /** When the list was fetched from the vendor, and whether it came from the server cache */
  listMeta: { cachedAt: number; fromCache: boolean } | null
  setListMeta: (meta: { cachedAt: number; fromCache: boolean } | null) => void

  // Create/update operation result
  result: ContractResult
  setResult: (result: ContractResult) => void
  resetResult: () => void

  // Selected contract for viewing/editing
  selectedContractId: string | null
  setSelectedContractId: (id: string | null) => void

  // Clear everything
  clearAll: () => void
}

export const useContractStore = create<ContractStore>((set) => ({
  contracts: [],
  setContracts: (contracts) => set({ contracts }),

  listStatus: "idle",
  listError: null,
  setListStatus: (listStatus, error) => set({ listStatus, listError: error ?? null }),

  listMeta: null,
  setListMeta: (listMeta) => set({ listMeta }),

  result: { status: "idle" },
  setResult: (result) => set({ result }),
  resetResult: () => set({ result: { status: "idle" } }),

  selectedContractId: null,
  setSelectedContractId: (selectedContractId) => set({ selectedContractId }),

  clearAll: () => set({
    contracts: [],
    listStatus: "idle",
    listError: null,
    listMeta: null,
    result: { status: "idle" },
    selectedContractId: null,
  }),
}))
