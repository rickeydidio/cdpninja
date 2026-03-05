"use client"

import { useState } from "react"
import { useSyncStore } from "@/store/sync-store"
import { useCredentialStore } from "@/store/credential-store"
import { createSyncsBulk } from "@/lib/hightouch/event-forwarding"
import { SyncForm } from "./sync-form"
import { SyncQueue } from "./sync-queue"
import { SyncViewer } from "./sync-viewer"
import { CsvHandler } from "./csv-handler"
import { cn } from "@/lib/utils"
import { toast } from "sonner"
import { Play, Trash2, StopCircle } from "lucide-react"

export function SyncCreator() {
  const syncs = useSyncStore((s) => s.syncs)
  const isCreating = useSyncStore((s) => s.isCreating)
  const setIsCreating = useSyncStore((s) => s.setIsCreating)
  const setResults = useSyncStore((s) => s.setResults)
  const updateResult = useSyncStore((s) => s.updateResult)
  const clearSyncs = useSyncStore((s) => s.clearSyncs)
  const credentials = useCredentialStore((s) => s.hightouchCredentials)
  const hasCredentials = useCredentialStore((s) => s.hasHightouchCookieCredentials())

  const [activeTab, setActiveTab] = useState<"form" | "queue" | "get">("form")
  const [abortController, setAbortController] = useState<AbortController | null>(null)

  const handleCreateAll = async () => {
    if (!credentials || !hasCredentials) {
      toast.error("Enter Hightouch credentials first (click the gear icon)")
      return
    }

    if (syncs.length === 0) {
      toast.error("No syncs in queue")
      return
    }

    // Initialize results
    const initialResults = syncs.map((s) => ({
      syncId: s.id,
      syncName: s.syncName,
      status: "pending" as const,
    }))
    setResults(initialResults)
    setIsCreating(true)

    const controller = new AbortController()
    setAbortController(controller)

    try {
      await createSyncsBulk(
        syncs,
        credentials,
        (syncId, result) => {
          if (controller.signal.aborted) return
          updateResult(syncId, {
            status: result.success ? "success" : "error",
            error: result.error,
            hightouchSyncId: result.syncId,
          })
        },
        1200
      )

      if (!controller.signal.aborted) {
        const store = useSyncStore.getState()
        const successes = store.results.filter((r) => r.status === "success").length
        const failures = store.results.filter((r) => r.status === "error").length

        if (failures === 0) {
          toast.success(`All ${successes} sync(s) created successfully`)
        } else {
          toast.warning(`${successes} succeeded, ${failures} failed`)
        }
      }
    } catch (err) {
      toast.error("Bulk creation failed: " + (err instanceof Error ? err.message : "Unknown error"))
    } finally {
      setIsCreating(false)
      setAbortController(null)
    }
  }

  const handleAbort = () => {
    abortController?.abort()
    setIsCreating(false)
    toast.info("Creation stopped")
  }

  const completedCount = useSyncStore.getState().results.filter(
    (r) => r.status === "success" || r.status === "error"
  ).length

  return (
    <div className="mx-auto max-w-4xl space-y-6 animate-ninja-appear">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold tracking-tight">Event Forwarding Syncs</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Create Hightouch event forwarding syncs in bulk. Add syncs manually or upload a CSV.
        </p>
      </div>

      {/* Tabs + CSV actions */}
      <div className="flex items-center justify-between">
        <div className="flex gap-1 rounded-lg bg-muted p-1">
          <button
            onClick={() => setActiveTab("form")}
            className={cn(
              "rounded-md px-4 py-1.5 text-sm font-medium transition-all",
              activeTab === "form"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Add Sync
          </button>
          <button
            onClick={() => setActiveTab("get")}
            className={cn(
              "rounded-md px-4 py-1.5 text-sm font-medium transition-all",
              activeTab === "get"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Get Sync
          </button>
          <button
            onClick={() => setActiveTab("queue")}
            className={cn(
              "rounded-md px-4 py-1.5 text-sm font-medium transition-all",
              activeTab === "queue"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Queue
            {syncs.length > 0 && (
              <span className="ml-1.5 rounded-full bg-primary/20 px-1.5 text-xs text-primary">
                {syncs.length}
              </span>
            )}
          </button>
        </div>

        <CsvHandler />
      </div>

      {/* Content */}
      <div className="rounded-lg border border-border bg-card p-6">
        {activeTab === "form" && (
          <SyncForm onAdded={() => setActiveTab("queue")} />
        )}
        {activeTab === "get" && (
          <SyncViewer />
        )}
        {activeTab === "queue" && (
          <SyncQueue />
        )}
      </div>

      {/* Action bar */}
      {syncs.length > 0 && (
        <div className="flex items-center justify-between rounded-lg border border-border bg-card px-6 py-4">
          <div className="text-sm">
            <span className="font-medium">{syncs.length}</span>{" "}
            <span className="text-muted-foreground">sync{syncs.length !== 1 ? "s" : ""} ready</span>
            {isCreating && (
              <span className="ml-2 text-warning">
                Creating... ({completedCount}/{syncs.length})
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {!isCreating && (
              <button
                onClick={clearSyncs}
                className="flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium text-muted-foreground hover:text-destructive transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear All
              </button>
            )}

            {isCreating ? (
              <button
                onClick={handleAbort}
                className="flex items-center gap-2 rounded-lg bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground hover:opacity-90 transition-all"
              >
                <StopCircle className="h-4 w-4" />
                Stop
              </button>
            ) : (
              <button
                onClick={handleCreateAll}
                disabled={!hasCredentials}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all",
                  hasCredentials
                    ? "bg-primary text-primary-foreground hover:opacity-90 ninja-glow-subtle"
                    : "bg-muted text-muted-foreground cursor-not-allowed"
                )}
              >
                <Play className="h-4 w-4" />
                Create All
              </button>
            )}
          </div>
        </div>
      )}

      {/* Credential reminder */}
      {!hasCredentials && syncs.length > 0 && (
        <div className="rounded-lg border border-warning/30 bg-warning/5 px-4 py-3 text-sm text-warning">
          Enter your Hightouch credentials (gear icon in header) before creating syncs.
        </div>
      )}
    </div>
  )
}
