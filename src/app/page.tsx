"use client"

import { useAppStore } from "@/store/app-store"
import { SyncCreator } from "@/components/event-forwarding/sync-creator"
import { ContractManager } from "@/components/contracts/contract-manager"

export default function Home() {
  const activeSection = useAppStore((s) => s.activeSection)

  return (
    <>
      {activeSection === "event-forwarding" && <SyncCreator />}
      {activeSection === "contracts" && <ContractManager />}
      {activeSection === "protocols" && <ComingSoon label="Segment Protocols" />}
    </>
  )
}

function ComingSoon({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center animate-ninja-appear">
      <div className="mb-4 rounded-full bg-muted p-6">
        <svg viewBox="0 0 24 24" className="h-10 w-10 text-muted-foreground" fill="currentColor">
          <path d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z" />
        </svg>
      </div>
      <h2 className="text-lg font-bold">{label}</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        This feature is coming soon. Check back later.
      </p>
    </div>
  )
}
