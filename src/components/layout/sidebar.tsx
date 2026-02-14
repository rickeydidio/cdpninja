"use client"

import { useAppStore } from "@/store/app-store"
import { cn } from "@/lib/utils"
import { Zap, FileText, BookOpen } from "lucide-react"
import type { NavSection } from "@/types"

const navItems: { id: NavSection; label: string; icon: React.ElementType; mode?: "hightouch" | "segment" | "both" }[] = [
  { id: "event-forwarding", label: "Event Forwarding Syncs", icon: Zap, mode: "hightouch" },
  { id: "contracts", label: "Contracts", icon: FileText, mode: "hightouch" },
  { id: "protocols", label: "Protocols", icon: BookOpen, mode: "segment" },
]

export function Sidebar() {
  const mode = useAppStore((s) => s.mode)
  const activeSection = useAppStore((s) => s.activeSection)
  const setActiveSection = useAppStore((s) => s.setActiveSection)

  const filteredItems = navItems.filter(
    (item) => !item.mode || item.mode === "both" || item.mode === mode
  )

  return (
    <aside className="flex w-56 flex-col border-r border-border bg-card">
      {/* Logo area */}
      <div className="flex h-14 items-center gap-2 border-b border-border px-4">
        <svg viewBox="0 0 24 24" className="h-5 w-5 text-primary" fill="currentColor">
          <path d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z" />
        </svg>
        <span className="text-sm font-semibold tracking-tight">
          {mode === "hightouch" ? "Black" : "White"} Ninja
        </span>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-3 space-y-1">
        {filteredItems.map((item) => {
          const Icon = item.icon
          const isActive = activeSection === item.id
          return (
            <button
              key={item.id}
              onClick={() => setActiveSection(item.id)}
              className={cn(
                "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all",
                isActive
                  ? "bg-primary/10 text-primary ninja-glow-subtle"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <Icon className="h-4 w-4" />
              {item.label}
              {(item.id === "contracts" || item.id === "protocols") && (
                <span className="ml-auto rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                  Soon
                </span>
              )}
            </button>
          )
        })}
      </nav>

      {/* Footer */}
      <div className="border-t border-border p-3">
        <p className="text-[10px] text-muted-foreground text-center">
          Session data is ephemeral
        </p>
      </div>
    </aside>
  )
}
