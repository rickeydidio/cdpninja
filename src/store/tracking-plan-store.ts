import { create } from "zustand"
import type { TrackingPlan, TrackingPlanResult } from "@/types"

interface TrackingPlanStore {
  trackingPlans: TrackingPlan[]
  setTrackingPlans: (plans: TrackingPlan[]) => void

  listStatus: "idle" | "loading" | "success" | "error"
  listError: string | null
  setListStatus: (status: TrackingPlanStore["listStatus"], error?: string) => void

  result: TrackingPlanResult
  setResult: (result: TrackingPlanResult) => void
  resetResult: () => void

  selectedPlanId: string | null
  setSelectedPlanId: (id: string | null) => void

  clearAll: () => void
}

export const useTrackingPlanStore = create<TrackingPlanStore>((set) => ({
  trackingPlans: [],
  setTrackingPlans: (trackingPlans) => set({ trackingPlans }),

  listStatus: "idle",
  listError: null,
  setListStatus: (listStatus, error) => set({ listStatus, listError: error ?? null }),

  result: { status: "idle" },
  setResult: (result) => set({ result }),
  resetResult: () => set({ result: { status: "idle" } }),

  selectedPlanId: null,
  setSelectedPlanId: (selectedPlanId) => set({ selectedPlanId }),

  clearAll: () =>
    set({
      trackingPlans: [],
      listStatus: "idle",
      listError: null,
      result: { status: "idle" },
      selectedPlanId: null,
    }),
}))
