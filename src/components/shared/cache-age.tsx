"use client"

import { useEffect, useState } from "react"
import { Database, Zap } from "lucide-react"

function ago(ms: number): string {
  const min = Math.floor(ms / 60_000)
  if (min < 1) return "just now"
  if (min === 1) return "1 min ago"
  return `${min} min ago`
}

/** "From cache · fetched 8 min ago" or "Live · fetched just now". Updates every 30s. */
export function CacheAge({ meta }: { meta: { cachedAt: number; fromCache: boolean } | null }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(t)
  }, [])

  if (!meta) return null
  const Icon = meta.fromCache ? Database : Zap
  return (
    <span
      className="flex items-center gap-1 text-[11px] text-muted-foreground"
      title="Schema data is cached server-side for up to 10 minutes. Refresh pulls it live."
    >
      <Icon className="h-3 w-3" />
      {meta.fromCache ? "From cache" : "Live"} · fetched {ago(Math.max(0, now - meta.cachedAt))}
    </span>
  )
}
