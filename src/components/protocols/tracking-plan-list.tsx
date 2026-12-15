"use client"

import { useState } from "react"
import type { TrackingPlan, TrackingPlanRule } from "@/types"
import { useTrackingPlanStore } from "@/store/tracking-plan-store"
import { cn } from "@/lib/utils"
import { CacheAge } from "@/components/shared/cache-age"
import { ChevronDown, RefreshCw, BookOpen, AlertCircle } from "lucide-react"

type CacheMeta = { cachedAt: number; fromCache: boolean }

export type LoadedRules = { rules: TrackingPlanRule[]; meta: CacheMeta | null }

interface TrackingPlanListProps {
  onEdit: (plan: TrackingPlan, rules: TrackingPlanRule[]) => void
  onRefresh: (fresh?: boolean) => void
  onLoadRules: (planId: string, fresh?: boolean) => Promise<LoadedRules>
}

export function TrackingPlanList({ onEdit, onRefresh, onLoadRules }: TrackingPlanListProps) {
  const trackingPlans = useTrackingPlanStore((s) => s.trackingPlans)
  const listStatus = useTrackingPlanStore((s) => s.listStatus)
  const listError = useTrackingPlanStore((s) => s.listError)
  const listMeta = useTrackingPlanStore((s) => s.listMeta)

  if (listStatus === "loading") {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <RefreshCw className="h-6 w-6 animate-spin text-primary mb-3" />
        <p className="text-sm text-muted-foreground">Loading tracking plans...</p>
      </div>
    )
  }

  if (listStatus === "error") {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <AlertCircle className="h-6 w-6 text-destructive mb-3" />
        <p className="text-sm text-destructive font-medium">Failed to load tracking plans</p>
        <p className="text-xs text-muted-foreground mt-1">{listError}</p>
        <button
          onClick={() => onRefresh(true)}
          className="mt-3 text-xs font-medium text-primary hover:underline"
        >
          Try again
        </button>
      </div>
    )
  }

  if (trackingPlans.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <BookOpen className="h-6 w-6 text-muted-foreground mb-3" />
        <p className="text-sm text-muted-foreground">No tracking plans found</p>
        <p className="text-xs text-muted-foreground mt-1">
          {listStatus === "idle"
            ? "Click Refresh to load tracking plans from Segment"
            : "Create your first tracking plan using the Create tab"}
        </p>
        {listStatus === "idle" && (
          <button
            onClick={() => onRefresh()}
            className="mt-3 flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
          >
            <RefreshCw className="h-3 w-3" />
            Fetch Tracking Plans
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <p className="text-xs text-muted-foreground">
            {trackingPlans.length} tracking plan{trackingPlans.length !== 1 ? "s" : ""} found
          </p>
          <CacheAge meta={listMeta} />
        </div>
        <button
          onClick={() => onRefresh(true)}
          className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
        >
          <RefreshCw className="h-3 w-3" />
          Refresh (live)
        </button>
      </div>

      {trackingPlans.map((plan) => (
        <TrackingPlanCard
          key={`${plan.id}:${listMeta?.cachedAt ?? 0}`}
          plan={plan}
          onEdit={(rules) => onEdit(plan, rules)}
          onLoadRules={onLoadRules}
        />
      ))}
    </div>
  )
}

function TrackingPlanCard({
  plan,
  onEdit,
  onLoadRules,
}: {
  plan: TrackingPlan
  onEdit: (rules: TrackingPlanRule[]) => void
  onLoadRules: (planId: string, fresh?: boolean) => Promise<LoadedRules>
}) {
  const [isExpanded, setIsExpanded] = useState(false)
  const [rules, setRules] = useState<TrackingPlanRule[]>([])
  const [rulesMeta, setRulesMeta] = useState<CacheMeta | null>(null)
  const [rulesLoaded, setRulesLoaded] = useState(false)
  const [loadingRules, setLoadingRules] = useState(false)

  const loadRules = async (fresh?: boolean) => {
    setLoadingRules(true)
    try {
      const loaded = await onLoadRules(plan.id, fresh)
      setRules(loaded.rules)
      setRulesMeta(loaded.meta)
      setRulesLoaded(true)
    } finally {
      setLoadingRules(false)
    }
  }

  const handleExpand = async () => {
    const newExpanded = !isExpanded
    setIsExpanded(newExpanded)
    if (newExpanded && !rulesLoaded) await loadRules()
  }

  return (
    <div className="rounded-lg border border-border bg-background">
      <button
        type="button"
        onClick={handleExpand}
        className="flex w-full items-center justify-between px-4 py-3 text-sm hover:bg-muted/30 transition-colors"
      >
        <div className="text-left">
          <div className="font-medium">{plan.name}</div>
          <div className="text-xs text-muted-foreground">
            {plan.description || "No description"}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-mono text-muted-foreground">{plan.id}</span>
          <ChevronDown className={cn("h-4 w-4 transition-transform", isExpanded && "rotate-180")} />
        </div>
      </button>

      {isExpanded && (
        <div className="border-t border-border p-4 space-y-3 animate-ninja-appear">
          <div className="grid grid-cols-3 gap-3 text-xs">
            <div>
              <span className="text-muted-foreground">ID:</span>{" "}
              <span className="font-mono">{plan.id}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Slug:</span>{" "}
              <span className="font-mono">{plan.slug}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Updated:</span>{" "}
              {new Date(plan.updatedAt).toLocaleDateString()}
            </div>
          </div>

          {/* Rules freshness */}
          {rulesLoaded && !loadingRules && (
            <div className="flex items-center justify-between">
              <CacheAge meta={rulesMeta} />
              <button
                type="button"
                onClick={() => loadRules(true)}
                className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
              >
                <RefreshCw className="h-3 w-3" />
                Reload rules (live)
              </button>
            </div>
          )}

          {/* Rules */}
          {loadingRules ? (
            <div className="flex items-center gap-2 py-2 text-xs text-muted-foreground">
              <RefreshCw className="h-3 w-3 animate-spin" />
              Loading rules...
            </div>
          ) : rules.length > 0 ? (
            <div className="space-y-2">
              <h4 className="text-xs font-medium text-muted-foreground">
                Rules ({rules.length})
              </h4>
              {rules.map((rule, i) => (
                <TrackingPlanRuleRow key={`${rule.key}-${i}`} rule={rule} />
              ))}
            </div>
          ) : rulesLoaded ? (
            <p className="text-xs text-muted-foreground">No rules defined</p>
          ) : null}

          <div className="pt-2 border-t border-border">
            <button
              onClick={() => onEdit(rules)}
              className="text-xs font-medium text-primary hover:underline"
            >
              Edit this tracking plan
            </button>
            <span className="ml-2 text-[11px] text-muted-foreground">Opens the live version</span>
          </div>
        </div>
      )}
    </div>
  )
}

function TrackingPlanRuleRow({ rule }: { rule: TrackingPlanRule }) {
  const [showSchema, setShowSchema] = useState(false)

  // Count properties from the appropriate wrapper
  const isTraitBased = rule.type === "IDENTIFY" || rule.type === "GROUP"
  const wrapperKey = isTraitBased ? "traits" : "properties"
  const topProps = (rule.jsonSchema?.properties || {}) as Record<string, Record<string, unknown>>
  const wrapper = topProps[wrapperKey] || {}
  const innerProps = (wrapper.properties || {}) as Record<string, unknown>
  const propCount = Object.keys(innerProps).length
  const reqCount = Array.isArray(wrapper.required) ? wrapper.required.length : 0
  const fieldLabel = isTraitBased ? "trait" : "prop"

  return (
    <div className="rounded-md border border-border bg-card px-3 py-2 text-xs">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "rounded-full px-1.5 py-0.5 text-[10px] font-medium",
              rule.type === "TRACK" && "bg-blue-500/10 text-blue-400",
              rule.type === "PAGE" && "bg-purple-500/10 text-purple-400",
              rule.type === "IDENTIFY" && "bg-amber-500/10 text-amber-400",
              rule.type === "SCREEN" && "bg-cyan-500/10 text-cyan-400",
              rule.type === "GROUP" && "bg-rose-500/10 text-rose-400"
            )}
          >
            {rule.type}
          </span>
          <span className="font-medium">{rule.key}</span>
          <span className="text-muted-foreground">v{rule.version}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground">
            {propCount} {fieldLabel}{propCount !== 1 ? "s" : ""}
            {reqCount > 0 && `, ${reqCount} req`}
          </span>
          <button
            onClick={() => setShowSchema(!showSchema)}
            className="text-primary hover:underline"
          >
            {showSchema ? "Hide" : "Schema"}
          </button>
        </div>
      </div>

      {showSchema && (
        <pre className="mt-2 p-2 rounded bg-background text-[11px] text-muted-foreground overflow-x-auto max-h-40 overflow-y-auto border border-border">
          {JSON.stringify(rule.jsonSchema, null, 2)}
        </pre>
      )}
    </div>
  )
}
