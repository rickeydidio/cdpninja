"use client"

import { useSyncStore } from "@/store/sync-store"
import { cn } from "@/lib/utils"
import { Trash2, Edit3, ChevronDown, ChevronUp } from "lucide-react"
import { useState } from "react"
import type { SyncConfig, MappingField } from "@/types"

export function SyncQueue() {
  const syncs = useSyncStore((s) => s.syncs)
  const results = useSyncStore((s) => s.results)
  const removeSync = useSyncStore((s) => s.removeSync)
  const isCreating = useSyncStore((s) => s.isCreating)

  if (syncs.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <div className="mb-3 rounded-full bg-muted p-4">
          <svg viewBox="0 0 24 24" className="h-8 w-8 text-muted-foreground" fill="currentColor">
            <path d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z" />
          </svg>
        </div>
        <h3 className="text-sm font-medium text-foreground">No syncs queued</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Add syncs manually or upload a CSV to get started
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between px-1">
        <span className="text-xs text-muted-foreground">
          {syncs.length} sync{syncs.length !== 1 ? "s" : ""} queued
        </span>
      </div>
      {syncs.map((sync) => {
        const result = results.find((r) => r.syncId === sync.id)
        return (
          <SyncQueueItem
            key={sync.id}
            sync={sync}
            status={result?.status}
            error={result?.error}
            onRemove={() => removeSync(sync.id)}
            disabled={isCreating}
          />
        )
      })}
    </div>
  )
}

function SyncQueueItem({
  sync,
  status,
  error,
  onRemove,
  disabled,
}: {
  sync: SyncConfig
  status?: string
  error?: string
  onRemove: () => void
  disabled: boolean
}) {
  const [expanded, setExpanded] = useState(false)

  const statusColor = {
    pending: "bg-muted-foreground",
    creating: "bg-warning animate-pulse",
    success: "bg-success",
    error: "bg-destructive",
  }[status || "pending"] || "bg-muted-foreground"

  return (
    <div
      className={cn(
        "rounded-lg border border-border bg-card transition-all",
        status === "success" && "border-success/30",
        status === "error" && "border-destructive/30"
      )}
    >
      <div className="flex items-center gap-3 px-4 py-3">
        {/* Status dot */}
        <div className={cn("h-2 w-2 rounded-full shrink-0", statusColor)} />

        {/* Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium truncate">{sync.syncName}</span>
            <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
              {sync.syncType === "page" ? "Page" : "Track+Identify"}
            </span>
          </div>
          {error && (
            <p className="mt-0.5 text-xs text-destructive truncate">{error}</p>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1">
          <button
            onClick={() => setExpanded(!expanded)}
            className="rounded-md p-1.5 text-muted-foreground hover:text-foreground transition-colors"
          >
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
          {!disabled && (
            <button
              onClick={onRemove}
              className="rounded-md p-1.5 text-muted-foreground hover:text-destructive transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Expanded details */}
      {expanded && (
        <div className="border-t border-border px-4 py-3 text-xs space-y-2 animate-ninja-appear">
          <div className="grid grid-cols-2 gap-2">
            <DetailRow label="Source ID" value={sync.eventSourceId} />
            <DetailRow label="Destination ID" value={sync.destinationId} />
            {sync.syncType === "page" && sync.pageFilterValue && (
              <DetailRow label="Page Filter" value={sync.pageFilterValue} />
            )}
            {sync.syncType === "track_identify" && (
              <>
                {sync.amplitudeEventName && <DetailRow label="Amplitude Event" value={sync.amplitudeEventName} />}
                {sync.trackFilterValue && <DetailRow label="Track Filter" value={sync.trackFilterValue} />}
                {sync.identifyFilterValue && <DetailRow label="Identify Filter" value={sync.identifyFilterValue} />}
              </>
            )}
          </div>
          <div className="space-y-1">
            <MappingSummary label="Event Mappings" mappings={sync.eventMappings} />
            <MappingSummary label="Identify Mappings" mappings={sync.identifyMappings} />
          </div>
        </div>
      )}
    </div>
  )
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span className="text-muted-foreground">{label}: </span>
      <span className="font-mono text-foreground">{value}</span>
    </div>
  )
}

function MappingSummary({ label, mappings }: { label: string; mappings: MappingField[] }) {
  return (
    <div className="text-muted-foreground">
      {label}: {mappings.length} field{mappings.length !== 1 ? "s" : ""}{" "}
      <span className="text-foreground/60">
        ({mappings.map((m) => `${m.from} → ${m.to}`).join(", ")})
      </span>
    </div>
  )
}
