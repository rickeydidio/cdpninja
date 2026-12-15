"use client"

import { useState, useCallback, useRef } from "react"
import { useTrackingPlanStore } from "@/store/tracking-plan-store"
import { useCredentialStore } from "@/store/credential-store"
import {
  listTrackingPlans,
  listRules,
  getTrackingPlan,
  createTrackingPlan,
  updateTrackingPlan,
  ruleToFormDef,
  createDefaultFormData,
} from "@/lib/segment/tracking-plans"
import type { TrackingPlan, TrackingPlanRule, TrackingPlanFormData } from "@/types"
import { TrackingPlanForm } from "./tracking-plan-form"
import { TrackingPlanList, type LoadedRules } from "./tracking-plan-list"
import { StaleWriteDialog } from "@/components/shared/stale-write-dialog"
import { diffTrackingPlan } from "@/lib/drift"
import { cn } from "@/lib/utils"
import { toast } from "sonner"

export function TrackingPlanManager() {
  const credentials = useCredentialStore((s) => s.segmentCredentials)
  const hasCredentials = useCredentialStore((s) => s.hasSegmentCredentials())

  const setTrackingPlans = useTrackingPlanStore((s) => s.setTrackingPlans)
  const setListStatus = useTrackingPlanStore((s) => s.setListStatus)
  const setListMeta = useTrackingPlanStore((s) => s.setListMeta)
  const listMeta = useTrackingPlanStore((s) => s.listMeta)
  const result = useTrackingPlanStore((s) => s.result)
  const setResult = useTrackingPlanStore((s) => s.setResult)
  const resetResult = useTrackingPlanStore((s) => s.resetResult)

  const [activeTab, setActiveTab] = useState<"create" | "existing">("create")
  const [editingPlan, setEditingPlan] = useState<TrackingPlan | null>(null)
  const [editFormData, setEditFormData] = useState<TrackingPlanFormData | null>(null)
  // Remounts the form when the editor is reloaded with the latest version
  const [formVersion, setFormVersion] = useState(0)
  // What the user started editing from, to detect someone else's changes on save
  const baseline = useRef<{ plan: TrackingPlan; rules: TrackingPlanRule[] } | null>(null)
  const [drift, setDrift] = useState<{
    changes: string[]
    form: TrackingPlanFormData
    live: { plan: TrackingPlan; rules: TrackingPlanRule[] }
  } | null>(null)

  // Fetch tracking plans
  const handleRefresh = useCallback(async (fresh = false) => {
    if (!credentials || !hasCredentials) {
      toast.error("Enter Segment credentials first (click the gear icon)")
      return
    }

    setListStatus("loading")
    const res = await listTrackingPlans(credentials, { fresh })

    if (res.success && res.trackingPlans) {
      setTrackingPlans(res.trackingPlans)
      setListStatus("success")
      setListMeta({ cachedAt: res.cachedAt ?? Date.now(), fromCache: !!res.cached })
      toast.success(`Loaded ${res.trackingPlans.length} tracking plan(s)${res.cached ? " (from cache)" : ""}`)
    } else {
      setListStatus("error", res.error)
      toast.error(res.error || "Failed to fetch tracking plans")
    }
  }, [credentials, hasCredentials, setTrackingPlans, setListStatus, setListMeta])


  // Create a new tracking plan
  const handleCreate = useCallback(
    async (form: TrackingPlanFormData) => {
      if (!credentials || !hasCredentials) {
        toast.error("Enter Segment credentials first (click the gear icon)")
        return
      }

      setResult({ status: "loading" })
      const res = await createTrackingPlan(form, credentials)

      if (res.success) {
        setResult({ status: "success", trackingPlanId: res.trackingPlan?.id })
        toast.success(`Tracking plan "${form.name}" created successfully`)
        handleRefresh()
        setActiveTab("existing")
      } else {
        setResult({ status: "error", error: res.error })
        toast.error(res.error || "Failed to create tracking plan")
      }
    },
    [credentials, hasCredentials, setResult, handleRefresh]
  )

  // Start editing
  const handleStartEdit = useCallback(
    (plan: TrackingPlan, rules: TrackingPlanRule[]) => {
      const formData: TrackingPlanFormData = {
        name: plan.name,
        description: plan.description || "",
        rules: rules.map((r, i) => ruleToFormDef(r, i)),
      }
      baseline.current = { plan, rules }
      setEditingPlan(plan)
      setEditFormData(formData)
      setFormVersion((v) => v + 1)
      setActiveTab("create")
      resetResult()
    },
    [resetResult]
  )

  // Load rules for a plan. After "Refresh (live)" the list is live, so the
  // rules are pulled live too; otherwise they may come from the server cache.
  const handleLoadRules = useCallback(
    async (planId: string, fresh?: boolean): Promise<LoadedRules> => {
      if (!credentials || !hasCredentials) return { rules: [], meta: null }
      const useFresh = fresh ?? listMeta?.fromCache === false
      const res = await listRules(planId, credentials, { fresh: useFresh })
      if (!res.success) {
        toast.error(res.error || "Failed to load rules")
        return { rules: [], meta: null }
      }
      return {
        rules: res.rules ?? [],
        meta: { cachedAt: res.cachedAt ?? Date.now(), fromCache: !!res.cached },
      }
    },
    [credentials, hasCredentials, listMeta]
  )

  // Editing always starts from the live plan and rules, so the editor never
  // opens on a cached copy.
  const handleEditLive = useCallback(
    async (plan: TrackingPlan, cachedRules: TrackingPlanRule[]) => {
      if (!credentials || !hasCredentials) return
      const toastId = toast.loading("Loading the live tracking plan...")
      const [livePlan, liveRules] = await Promise.all([
        getTrackingPlan(plan.id, credentials, { fresh: true }),
        listRules(plan.id, credentials, { fresh: true }),
      ])
      toast.dismiss(toastId)
      if (livePlan.success && livePlan.trackingPlan && liveRules.success) {
        handleStartEdit(livePlan.trackingPlan, liveRules.rules ?? [])
      } else {
        toast.error("Couldn't load the live version, so the editor opened the cached copy.")
        handleStartEdit(plan, cachedRules)
      }
    },
    [credentials, hasCredentials, handleStartEdit]
  )

  // Save an existing tracking plan (no drift check)
  const performUpdate = useCallback(
    async (form: TrackingPlanFormData) => {
      if (!credentials || !hasCredentials || !editingPlan) return

      setResult({ status: "loading" })
      const res = await updateTrackingPlan(editingPlan.id, form, credentials)

      if (res.success) {
        setResult({ status: "success", trackingPlanId: editingPlan.id })
        toast.success(`Tracking plan "${form.name}" updated successfully`)
        setEditingPlan(null)
        setEditFormData(null)
        baseline.current = null
        handleRefresh()
        setActiveTab("existing")
      } else {
        setResult({ status: "error", error: res.error })
        toast.error(res.error || "Failed to update tracking plan")
      }
    },
    [credentials, hasCredentials, editingPlan, setResult, handleRefresh]
  )

  // Before saving, compare against the live plan (bypassing the cache) so we
  // never overwrite a change someone else made after this edit started.
  const handleUpdate = useCallback(
    async (form: TrackingPlanFormData) => {
      if (!credentials || !hasCredentials || !editingPlan) return

      setResult({ status: "loading" })
      const [livePlan, liveRules] = await Promise.all([
        getTrackingPlan(editingPlan.id, credentials, { fresh: true }),
        listRules(editingPlan.id, credentials, { fresh: true }),
      ])

      if (!livePlan.success || !livePlan.trackingPlan || !liveRules.success) {
        setResult({ status: "error", error: livePlan.error || liveRules.error || "Couldn't check the live plan" })
        toast.error("Couldn't check the live version before saving. Nothing was saved.")
        return
      }

      const live = { plan: livePlan.trackingPlan, rules: liveRules.rules ?? [] }
      const changes = baseline.current ? diffTrackingPlan(baseline.current, live) : []
      if (changes.length > 0) {
        setResult({ status: "idle" })
        setDrift({ changes, form, live })
        return
      }

      await performUpdate(form)
    },
    [credentials, hasCredentials, editingPlan, setResult, performUpdate]
  )

  // Cancel editing
  const handleCancelEdit = () => {
    setEditingPlan(null)
    setEditFormData(null)
    resetResult()
  }

  const isSubmitting = result.status === "loading"

  return (
    <div className="mx-auto max-w-4xl space-y-6 animate-ninja-appear">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold tracking-tight">Protocols</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Create and manage Segment tracking plans. Define rules with JSON Schema validation.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex items-center justify-between">
        <div className="flex gap-1 rounded-lg bg-muted p-1">
          <button
            onClick={() => {
              setActiveTab("create")
              if (!editingPlan) resetResult()
            }}
            className={cn(
              "rounded-md px-4 py-1.5 text-sm font-medium transition-all",
              activeTab === "create"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {editingPlan ? "Edit Plan" : "Create"}
          </button>
          <button
            onClick={() => setActiveTab("existing")}
            className={cn(
              "rounded-md px-4 py-1.5 text-sm font-medium transition-all",
              activeTab === "existing"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Existing
          </button>
        </div>

        {editingPlan && activeTab === "create" && (
          <button
            onClick={handleCancelEdit}
            className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            Cancel Edit
          </button>
        )}
      </div>

      {/* Content */}
      <div className="rounded-lg border border-border bg-card p-6">
        {activeTab === "create" ? (
          <>
            {editingPlan && (
              <div className="mb-4 rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-xs text-primary">
                Editing tracking plan: <strong>{editingPlan.name}</strong> (ID: {editingPlan.id})
              </div>
            )}
            <TrackingPlanForm
              key={`${editingPlan?.id ?? "new"}:${formVersion}`}
              initialData={editFormData ?? undefined}
              onSubmit={editingPlan ? handleUpdate : handleCreate}
              isSubmitting={isSubmitting}
              submitLabel={editingPlan ? "Update Tracking Plan" : "Create Tracking Plan"}
            />
          </>
        ) : (
          <TrackingPlanList
            onEdit={handleEditLive}
            onRefresh={(fresh?: boolean) => handleRefresh(fresh)}
            onLoadRules={handleLoadRules}
          />
        )}
      </div>

      <StaleWriteDialog
        open={!!drift}
        itemLabel="tracking plan"
        changes={drift?.changes ?? []}
        onCancel={() => setDrift(null)}
        onReload={() => {
          if (!drift) return
          handleStartEdit(drift.live.plan, drift.live.rules)
          setDrift(null)
          toast.info("Loaded the latest version. Re-apply your change and save again.")
        }}
        onOverwrite={() => {
          if (!drift) return
          const form = drift.form
          setDrift(null)
          performUpdate(form)
        }}
      />

      {/* Result feedback */}
      {result.status === "success" && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-4 py-3 text-sm text-emerald-400">
          Tracking plan saved successfully.
          {result.trackingPlanId && (
            <span className="ml-1 text-xs text-muted-foreground">(ID: {result.trackingPlanId})</span>
          )}
        </div>
      )}

      {result.status === "error" && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {result.error}
        </div>
      )}

      {/* Credential reminder */}
      {!hasCredentials && (
        <div className="rounded-lg border border-warning/30 bg-warning/5 px-4 py-3 text-sm text-warning">
          Enter your Segment credentials (gear icon in header) to create or fetch tracking plans.
        </div>
      )}
    </div>
  )
}
