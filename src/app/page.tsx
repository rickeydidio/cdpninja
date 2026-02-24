"use client"

import { useAppStore } from "@/store/app-store"
import { SyncCreator } from "@/components/event-forwarding/sync-creator"
import { ContractManager } from "@/components/contracts/contract-manager"
import { TrackingPlanManager } from "@/components/protocols/tracking-plan-manager"

export default function Home() {
  const activeSection = useAppStore((s) => s.activeSection)

  return (
    <>
      {activeSection === "event-forwarding" && <SyncCreator />}
      {activeSection === "contracts" && <ContractManager />}
      {activeSection === "protocols" && <TrackingPlanManager />}
    </>
  )
}
