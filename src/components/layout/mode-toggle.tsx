"use client"

import { useAppStore } from "@/store/app-store"
import { cn } from "@/lib/utils"

export function ModeToggle() {
  const mode = useAppStore((s) => s.mode)
  const setMode = useAppStore((s) => s.setMode)

  return (
    <div className="flex items-center gap-2">
      <button
        onClick={() => setMode("hightouch")}
        className={cn(
          "rounded-md px-3 py-1.5 text-xs font-medium transition-all",
          mode === "hightouch"
            ? "bg-primary text-primary-foreground ninja-glow-subtle"
            : "text-muted-foreground hover:text-foreground"
        )}
      >
        Hightouch
      </button>
      <button
        onClick={() => setMode("segment")}
        className={cn(
          "rounded-md px-3 py-1.5 text-xs font-medium transition-all",
          mode === "segment"
            ? "bg-primary text-primary-foreground ninja-glow-subtle"
            : "text-muted-foreground hover:text-foreground"
        )}
      >
        Segment
      </button>
    </div>
  )
}
