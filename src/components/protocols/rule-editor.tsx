"use client"

import { useState } from "react"
import type { TrackingPlanRuleDef, TrackingPlanRuleType } from "@/types"
import { RulePropertyEditor } from "./rule-property-editor"
import { cn } from "@/lib/utils"
import { ChevronDown, Trash2, Copy } from "lucide-react"

interface RuleEditorProps {
  rule: TrackingPlanRuleDef
  index: number
  onChange: (updates: Partial<TrackingPlanRuleDef>) => void
  onRemove: () => void
  onDuplicate: () => void
}

const RULE_TYPES: { value: TrackingPlanRuleType; label: string }[] = [
  { value: "TRACK", label: "Track" },
  { value: "PAGE", label: "Page" },
  { value: "IDENTIFY", label: "Identify" },
  { value: "SCREEN", label: "Screen" },
  { value: "GROUP", label: "Group" },
]

export function RuleEditor({ rule, index, onChange, onRemove, onDuplicate }: RuleEditorProps) {
  const [isExpanded, setIsExpanded] = useState(true)

  const propertyCount = rule.properties.filter((p) => (p.name ?? "").trim()).length
  const requiredCount = rule.properties.filter((p) => p.required && (p.name ?? "").trim()).length

  const isTraitBased = rule.type === "IDENTIFY" || rule.type === "GROUP"
  const fieldLabel = isTraitBased ? "Traits" : "Properties"
  const fieldLabelSingular = isTraitBased ? "trait" : "prop"

  return (
    <div className="rounded-lg border border-border bg-card overflow-hidden">
      {/* Header */}
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        className="flex w-full items-center justify-between px-4 py-3 text-sm font-medium hover:bg-muted/50 transition-colors"
      >
        <div className="flex items-center gap-3">
          <span className="flex h-6 w-6 items-center justify-center rounded bg-primary/10 text-xs font-bold text-primary">
            {index + 1}
          </span>
          <div className="text-left">
            <div>{rule.key || "Untitled Rule"}</div>
            <div className="text-xs text-muted-foreground font-normal">
              {rule.type.toLowerCase()} v{rule.version}
              {propertyCount > 0 && (
                <span className="ml-1">
                  &middot; {propertyCount} {fieldLabelSingular}{propertyCount !== 1 ? "s" : ""}
                  {requiredCount > 0 && `, ${requiredCount} required`}
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[10px] font-medium",
              rule.type === "TRACK" && "bg-blue-500/10 text-blue-400",
              rule.type === "PAGE" && "bg-purple-500/10 text-purple-400",
              rule.type === "IDENTIFY" && "bg-amber-500/10 text-amber-400",
              rule.type === "SCREEN" && "bg-cyan-500/10 text-cyan-400",
              rule.type === "GROUP" && "bg-rose-500/10 text-rose-400"
            )}
          >
            {rule.type}
          </span>
          <ChevronDown
            className={cn("h-4 w-4 transition-transform", isExpanded && "rotate-180")}
          />
        </div>
      </button>

      {/* Expanded */}
      {isExpanded && (
        <div className="border-t border-border p-4 space-y-4 animate-ninja-appear">
          {/* Rule basics */}
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">
                {rule.type === "IDENTIFY" ? "Label" : "Event Name"} <span className="text-destructive">*</span>
              </label>
              <input
                type="text"
                value={rule.key}
                onChange={(e) => onChange({ key: e.target.value })}
                placeholder={isTraitBased ? "e.g. User Traits" : "e.g. Order Completed"}
                className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">Rule Type</label>
              <select
                value={rule.type}
                onChange={(e) => onChange({ type: e.target.value as TrackingPlanRuleType })}
                className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
              >
                {RULE_TYPES.map((rt) => (
                  <option key={rt.value} value={rt.value}>{rt.label}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">Version</label>
              <input
                type="number"
                value={rule.version}
                onChange={(e) => onChange({ version: Number(e.target.value) || 1 })}
                min={1}
                className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              />
            </div>
          </div>

          {/* Description */}
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Description</label>
            <input
              type="text"
              value={rule.description}
              onChange={(e) => onChange({ description: e.target.value })}
              placeholder="Describe this rule..."
              className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </div>

          {/* Properties / Traits */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-muted-foreground">
                {fieldLabel}
              </label>
              <span className="text-[11px] text-muted-foreground">
                {propertyCount} defined, {requiredCount} required
              </span>
            </div>
            <RulePropertyEditor
              properties={rule.properties}
              onChange={(properties) => onChange({ properties })}
              ruleType={rule.type}
            />
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <button
              type="button"
              onClick={onDuplicate}
              className="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <Copy className="h-3.5 w-3.5" />
              Duplicate
            </button>
            <button
              type="button"
              onClick={onRemove}
              className="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove Rule
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
