"use client"

import { useState } from "react"
import { createPortal } from "react-dom"
import { Sparkles } from "lucide-react"
import type { PlanSnapshot } from "@/lib/lifecycle/plan"
import { RecommendationsPanel, useLifecycleRecommendations } from "./recommendations-panel"

/**
 * "✨ Recommend" button for a tracking plan or contract editor. Opens a
 * right-side panel that streams lifecycle recommendations for the plan
 * currently in the editor. Display-only: it never changes the plan.
 */
export function RecommendButton({ getPlan, disabled }: { getPlan: () => PlanSnapshot; disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  const recs = useLifecycleRecommendations()
  const hasRun = recs.plan !== null

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        title={disabled ? "Add at least one named event first" : "Get lifecycle marketing recommendations for this plan"}
        onClick={() => {
          // First click runs the agent; later clicks reopen the last results (Re-run is in the panel)
          if (!hasRun) recs.run(getPlan())
          setOpen(true)
        }}
        className="flex items-center gap-1.5 rounded-md border border-primary/40 px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Sparkles className="h-3.5 w-3.5" />
        Recommend
      </button>
      {/* Portal: the editors are <form>s, and the panel must sit outside them */}
      {hasRun &&
        createPortal(
          <RecommendationsPanel
            open={open}
            onClose={() => setOpen(false)}
            onRerun={(opts) => recs.run(getPlan(), opts)}
            state={recs}
          />,
          document.body
        )}
    </>
  )
}
