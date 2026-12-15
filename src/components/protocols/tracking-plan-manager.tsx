"use client"

import { useState, useCallback } from "react"
import { useTrackingPlanStore } from "@/store/tracking-plan-store"
import { useCredentialStore } from "@/store/credential-store"
import {
  listTrackingPlans,
  listRules,
  createTrackingPlan,
  updateTrackingPlan,
  ruleToFormDef,
  createDefaultFormData,
} from "@/lib/segment/tracking-plans"
import type { TrackingPlan, TrackingPlanRule, TrackingPlanFormData } from "@/types"
import { TrackingPlanForm } from "./tracking-plan-form"
import { TrackingPlanList } from "./tracking-plan-list"
import { cn } from "@/lib/utils"
import { toast } from "sonner"

export function TrackingPlanManager() {
  const credentials = useCredentialStore((s) => s.segmentCredentials)
  const hasCredentials = useCredentialStore((s) => s.hasSegmentCredentials())

  const setTrackingPlans = useTrackingPlanStore((s) => s.setTrackingPlans)
  const setListStatus = useTrackingPlanStore((s) => s.setListStatus)
  const result = useTrackingPlanStore((s) => s.result)
  const setResult = useTrackingPlanStore((s) => s.setResult)
  const resetResult = useTrackingPlanStore((s) => s.resetResult)

  const [activeTab, setActiveTab] = useState<"create" | "existing">("create")
  const [editingPlan, setEditingPlan] = useState<TrackingPlan | null>(null)
  const [editFormData, setEditFormData] = useState<TrackingPlanFormData | null>(null)

  // Fetch tracking plans
  const handleRefresh = useCallback(async () => {
    if (!credentials || !hasCredentials) {
      toast.error("Enter Segment credentials first (click the gear icon)")
      return
    }

    setListStatus("loading")
    const res = await listTrackingPlans(credentials)

    if (res.success && res.trackingPlans) {
      setTrackingPlans(res.trackingPlans)
      setListStatus("success")
      toast.success(`Loaded ${res.trackingPlans.length} tracking plan(s)${res.cached ? " (from cache)" : ""}`)
    } else {
      setListStatus("error", res.error)
      toast.error(res.error || "Failed to fetch tracking plans")
    }
  }, [credentials, hasCredentials, setTrackingPlans, setListStatus])

  // Load rules for a plan
  const handleLoadRules = useCallback(
    async (planId: string): Promise<TrackingPlanRule[]> => {
      if (!credentials || !hasCredentials) return []
      const res = await listRules(planId, credentials)
      return res.success && res.rules ? res.rules : []
    },
    [credentials, hasCredentials]
  )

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
      setEditingPlan(plan)
      setEditFormData(formData)
      setActiveTab("create")
      resetResult()
    },
    [resetResult]
  )

  // Update an existing tracking plan
  const handleUpdate = useCallback(
    async (form: TrackingPlanFormData) => {
      if (!credentials || !hasCredentials || !editingPlan) return

      setResult({ status: "loading" })
      const res = await updateTrackingPlan(editingPlan.id, form, credentials)

      if (res.success) {
        setResult({ status: "success", trackingPlanId: editingPlan.id })
        toast.success(`Tracking plan "${form.name}" updated successfully`)
        setEditingPlan(null)
        setEditFormData(null)
        handleRefresh()
        setActiveTab("existing")
      } else {
        setResult({ status: "error", error: res.error })
        toast.error(res.error || "Failed to update tracking plan")
      }
    },
    [credentials, hasCredentials, editingPlan, setResult, handleRefresh]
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
              key={editingPlan?.id ?? "new"}
              initialData={editFormData ?? undefined}
              onSubmit={editingPlan ? handleUpdate : handleCreate}
              isSubmitting={isSubmitting}
              submitLabel={editingPlan ? "Update Tracking Plan" : "Create Tracking Plan"}
            />
          </>
        ) : (
          <TrackingPlanList
            onEdit={handleStartEdit}
            onRefresh={handleRefresh}
            onLoadRules={handleLoadRules}
          />
        )}
      </div>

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
