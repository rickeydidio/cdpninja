"use client"

import { useState, useCallback } from "react"
import type { SyncConfig, SyncType, MappingField } from "@/types"
import { useCredentialStore } from "@/store/credential-store"
import { getSync, fetchedSyncToConfig, updateSync, type FetchedSync } from "@/lib/hightouch/event-forwarding"
import { exportSyncsToCsv, downloadCsv } from "@/lib/csv/parser"
import { MappingEditor } from "./mapping-editor"
import { cn } from "@/lib/utils"
import { toast } from "sonner"
import { Search, Download, Save, Eye, EyeOff, RefreshCw } from "lucide-react"

export function SyncViewer() {
  const credentials = useCredentialStore((s) => s.hightouchCredentials)
  const hasCredentials = useCredentialStore((s) => s.hasHightouchCredentials())

  const [syncId, setSyncId] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [isUpdating, setIsUpdating] = useState(false)
  const [fetchedSync, setFetchedSync] = useState<FetchedSync | null>(null)
  const [config, setConfig] = useState<SyncConfig | null>(null)
  const [showRawPayload, setShowRawPayload] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [updateSuccess, setUpdateSuccess] = useState(false)

  const handleFetch = useCallback(async () => {
    if (!credentials || !hasCredentials) {
      toast.error("Enter Hightouch credentials first (click the gear icon)")
      return
    }
    if (!syncId.trim()) {
      toast.error("Enter a sync ID")
      return
    }

    setIsLoading(true)
    setError(null)
    setFetchedSync(null)
    setConfig(null)
    setUpdateSuccess(false)

    const res = await getSync(syncId.trim(), credentials)

    if (res.success && res.sync) {
      setFetchedSync(res.sync)
      setConfig(fetchedSyncToConfig(res.sync))
      toast.success(`Loaded sync: ${res.sync.name}`)
    } else {
      setError(res.error || "Failed to fetch sync")
      toast.error(res.error || "Failed to fetch sync")
    }

    setIsLoading(false)
  }, [syncId, credentials, hasCredentials])

  const handleExportCsv = useCallback(() => {
    if (!config) return
    const csv = exportSyncsToCsv([config])
    downloadCsv(csv, `cdp-ninja-sync-${syncId}-${Date.now()}.csv`)
    toast.success("Exported sync to CSV")
  }, [config, syncId])

  const handleUpdate = useCallback(async () => {
    if (!credentials || !hasCredentials || !config || !fetchedSync) return

    setIsUpdating(true)
    setUpdateSuccess(false)

    const res = await updateSync(fetchedSync.id, config, credentials)

    if (res.success) {
      setUpdateSuccess(true)
      toast.success("Sync updated successfully")
    } else {
      toast.error(res.error || "Failed to update sync")
    }

    setIsUpdating(false)
  }, [credentials, hasCredentials, config, fetchedSync])

  const updateConfig = (updates: Partial<SyncConfig>) => {
    if (!config) return
    setConfig({ ...config, ...updates })
    setUpdateSuccess(false)
  }

  const handleTypeChange = (type: SyncType) => {
    updateConfig({ syncType: type })
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault()
      handleFetch()
    }
  }

  return (
    <div className="space-y-6">
      {/* Search bar */}
      <div className="flex gap-2">
        <div className="flex-1">
          <input
            type="text"
            value={syncId}
            onChange={(e) => setSyncId(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Enter Sync ID (e.g. cl...)"
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <button
          type="button"
          onClick={handleFetch}
          disabled={isLoading || !syncId.trim() || !hasCredentials}
          className={cn(
            "flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-all",
            !isLoading && syncId.trim() && hasCredentials
              ? "bg-primary text-primary-foreground hover:opacity-90"
              : "bg-muted text-muted-foreground cursor-not-allowed"
          )}
        >
          {isLoading ? (
            <RefreshCw className="h-4 w-4 animate-spin" />
          ) : (
            <Search className="h-4 w-4" />
          )}
          {isLoading ? "Loading..." : "Get Sync"}
        </button>
      </div>

      {/* Error */}
      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Sync form (editable) */}
      {config && fetchedSync && (
        <div className="space-y-6 animate-ninja-appear">
          {/* Sync info banner */}
          <div className="rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-xs text-primary flex items-center justify-between">
            <div>
              Sync: <strong>{fetchedSync.name}</strong> (ID: {fetchedSync.id}) —{" "}
              {fetchedSync.enabled ? "Enabled" : "Disabled"}
            </div>
            <div className="flex items-center gap-2 text-muted-foreground text-[11px]">
              <span>Source: {fetchedSync.eventSource.name} ({fetchedSync.eventSource.id})</span>
              <span className="text-border">|</span>
              <span>Dest: {fetchedSync.destination.name} ({fetchedSync.destination.id})</span>
            </div>
          </div>

          {/* Editable fields */}
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Sync Name">
              <input
                type="text"
                value={config.syncName}
                onChange={(e) => updateConfig({ syncName: e.target.value })}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </FormField>
            <FormField label="Sync Type">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleTypeChange("page")}
                  className={cn(
                    "flex-1 rounded-md border px-3 py-2 text-sm font-medium transition-all",
                    config.syncType === "page"
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-input text-muted-foreground hover:border-foreground hover:text-foreground"
                  )}
                >
                  Page
                </button>
                <button
                  type="button"
                  onClick={() => handleTypeChange("track_identify")}
                  className={cn(
                    "flex-1 rounded-md border px-3 py-2 text-sm font-medium transition-all",
                    config.syncType === "track_identify"
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-input text-muted-foreground hover:border-foreground hover:text-foreground"
                  )}
                >
                  Track + Identify
                </button>
              </div>
            </FormField>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <FormField label="Event Source ID">
              <input
                type="text"
                value={config.eventSourceId}
                onChange={(e) => updateConfig({ eventSourceId: e.target.value })}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </FormField>
            <FormField label="Destination ID">
              <input
                type="text"
                value={config.destinationId}
                onChange={(e) => updateConfig({ destinationId: e.target.value })}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </FormField>
          </div>

          {/* Type-specific fields */}
          {config.syncType === "page" ? (
            <FormField label="Page Filter Value" hint="Multiple values separated by | (OR logic)">
              <input
                type="text"
                value={config.pageFilterValue ?? ""}
                onChange={(e) => updateConfig({ pageFilterValue: e.target.value })}
                placeholder="e.g. /home | /about"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </FormField>
          ) : (
            <div className="grid grid-cols-3 gap-4">
              <FormField label="Amplitude Event Name">
                <input
                  type="text"
                  value={config.amplitudeEventName ?? ""}
                  onChange={(e) => updateConfig({ amplitudeEventName: e.target.value })}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </FormField>
              <FormField label="Track Filter Value" hint="Use | for OR">
                <input
                  type="text"
                  value={config.trackFilterValue ?? ""}
                  onChange={(e) => updateConfig({ trackFilterValue: e.target.value })}
                  placeholder="e.g. Button Clicked | Form Submitted"
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </FormField>
              <FormField label="Identify Filter Value" hint="Use | for OR">
                <input
                  type="text"
                  value={config.identifyFilterValue ?? ""}
                  onChange={(e) => updateConfig({ identifyFilterValue: e.target.value })}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </FormField>
            </div>
          )}

          {/* Mapping Editors */}
          <div className="space-y-3">
            <MappingEditor
              label="Event Mappings"
              description="Map source event fields to destination properties"
              mappings={config.eventMappings}
              onChange={(eventMappings) => updateConfig({ eventMappings })}
            />
            <MappingEditor
              label="Identify Trait Mappings"
              description="Map identify traits to user properties"
              mappings={config.identifyMappings}
              onChange={(identifyMappings) => updateConfig({ identifyMappings })}
            />
          </div>

          {/* Raw payload toggle */}
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => setShowRawPayload(!showRawPayload)}
              className="flex items-center gap-2 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              {showRawPayload ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {showRawPayload ? "Hide" : "Show"} Raw API Payload
            </button>

            {showRawPayload && (
              <div className="rounded-lg border border-border bg-background p-4 animate-ninja-appear">
                <pre className="text-xs text-muted-foreground overflow-x-auto max-h-80 overflow-y-auto">
                  {JSON.stringify(fetchedSync, null, 2)}
                </pre>
              </div>
            )}
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleExportCsv}
              className="flex items-center gap-2 rounded-lg border border-border px-4 py-2.5 text-sm font-medium text-foreground hover:bg-muted transition-colors"
            >
              <Download className="h-4 w-4" />
              Export to CSV
            </button>

            <button
              type="button"
              onClick={handleUpdate}
              disabled={isUpdating || !hasCredentials}
              className={cn(
                "flex flex-1 items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-medium transition-all",
                !isUpdating && hasCredentials
                  ? "bg-primary text-primary-foreground hover:opacity-90 ninja-glow-subtle"
                  : "bg-muted text-muted-foreground cursor-not-allowed"
              )}
            >
              <Save className="h-4 w-4" />
              {isUpdating ? "Updating..." : "Update Sync"}
            </button>
          </div>

          {/* Success message */}
          {updateSuccess && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-4 py-3 text-sm text-emerald-400">
              Sync updated successfully.
            </div>
          )}
        </div>
      )}

      {/* Empty state */}
      {!config && !error && !isLoading && (
        <div className="rounded-lg border border-dashed border-border p-8 text-center">
          <p className="text-sm text-muted-foreground">
            Enter a sync ID above to fetch its configuration.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            You can find the sync ID in the Hightouch UI URL (e.g. the ID after /syncs/).
          </p>
        </div>
      )}
    </div>
  )
}

function FormField({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-muted-foreground">{label}</label>
      {children}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  )
}
