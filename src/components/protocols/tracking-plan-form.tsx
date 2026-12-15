"use client"

import { useState } from "react"
import type { TrackingPlanFormData, TrackingPlanRuleDef } from "@/types"
import { createEmptyRule, createDefaultFormData, rulesToPayload, formDataToCreatePayload } from "@/lib/segment/tracking-plans"
import { RuleEditor } from "./rule-editor"
import { TrackingPlanCsvHandler } from "./tracking-plan-csv-handler"
import { RecommendButton } from "@/components/lifecycle/recommend-button"
import { snapshotFromTrackingPlan } from "@/lib/lifecycle/plan"
import { cn } from "@/lib/utils"
import { Plus, Eye, EyeOff, Send } from "lucide-react"

interface TrackingPlanFormProps {
  initialData?: TrackingPlanFormData
  onSubmit: (form: TrackingPlanFormData) => void
  isSubmitting: boolean
  submitLabel: string
}

export function TrackingPlanForm({ initialData, onSubmit, isSubmitting, submitLabel }: TrackingPlanFormProps) {
  const [form, setForm] = useState<TrackingPlanFormData>(initialData ?? createDefaultFormData())
  const [showPreview, setShowPreview] = useState(false)

  const updateForm = (updates: Partial<TrackingPlanFormData>) => {
    setForm((prev) => ({ ...prev, ...updates }))
  }

  const updateRule = (ruleId: string, updates: Partial<TrackingPlanRuleDef>) => {
    setForm((prev) => ({
      ...prev,
      rules: prev.rules.map((r) => (r.id === ruleId ? { ...r, ...updates } : r)),
    }))
  }

  const addRule = () => {
    setForm((prev) => ({
      ...prev,
      rules: [...prev.rules, createEmptyRule()],
    }))
  }

  const removeRule = (ruleId: string) => {
    setForm((prev) => ({
      ...prev,
      rules: prev.rules.filter((r) => r.id !== ruleId),
    }))
  }

  const duplicateRule = (ruleId: string) => {
    setForm((prev) => {
      const source = prev.rules.find((r) => r.id === ruleId)
      if (!source) return prev
      const duplicate: TrackingPlanRuleDef = {
        ...source,
        id: `rule-${Date.now()}`,
        key: `${source.key} (copy)`,
        properties: source.properties.map((p, i) => ({
          ...p,
          id: `prop-${Date.now()}-${i}`,
        })),
      }
      const idx = prev.rules.findIndex((r) => r.id === ruleId)
      const newRules = [...prev.rules]
      newRules.splice(idx + 1, 0, duplicate)
      return { ...prev, rules: newRules }
    })
  }

  const handleCsvImport = (rules: TrackingPlanRuleDef[]) => {
    setForm((prev) => ({
      ...prev,
      rules: [...prev.rules, ...rules],
    }))
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    onSubmit(form)
  }

  const isValid = (form.name ?? "").trim() && form.rules.some((r) => (r.key ?? "").trim())

  // Build preview JSON
  const previewPayload = {
    ...formDataToCreatePayload(form),
    ...rulesToPayload(form.rules),
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Plan basics */}
      <div className="space-y-4">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">
            Tracking Plan Name <span className="text-destructive">*</span>
          </label>
          <input
            type="text"
            value={form.name}
            onChange={(e) => updateForm({ name: e.target.value })}
            placeholder="e.g. E-commerce Tracking Plan"
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">Description</label>
          <input
            type="text"
            value={form.description}
            onChange={(e) => updateForm({ description: e.target.value })}
            placeholder="Describe this tracking plan..."
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
      </div>

      {/* Rules */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold">Tracking Plan Rules</h3>
            <p className="text-xs text-muted-foreground">
              Define the rules for your tracking plan. Each rule validates an event type.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <RecommendButton
              getPlan={() => snapshotFromTrackingPlan(form)}
              disabled={snapshotFromTrackingPlan(form).events.length === 0}
            />
            <TrackingPlanCsvHandler rules={form.rules} onImport={handleCsvImport} />
            <button
              type="button"
              onClick={addRule}
              className="flex items-center gap-1.5 rounded-md bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary hover:bg-primary/20 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Rule
            </button>
          </div>
        </div>

        {form.rules.map((rule, i) => (
          <RuleEditor
            key={rule.id}
            rule={rule}
            index={i}
            onChange={(updates) => updateRule(rule.id, updates)}
            onRemove={() => removeRule(rule.id)}
            onDuplicate={() => duplicateRule(rule.id)}
          />
        ))}

        {form.rules.length === 0 && (
          <div className="rounded-lg border border-dashed border-border p-6 text-center">
            <p className="text-sm text-muted-foreground">No rules defined yet.</p>
            <button
              type="button"
              onClick={addRule}
              className="mt-2 text-xs font-medium text-primary hover:underline"
            >
              Add your first rule
            </button>
          </div>
        )}
      </div>

      {/* JSON Preview */}
      <div className="space-y-2">
        <button
          type="button"
          onClick={() => setShowPreview(!showPreview)}
          className="flex items-center gap-2 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          {showPreview ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          {showPreview ? "Hide" : "Show"} JSON Preview
        </button>

        {showPreview && (
          <div className="rounded-lg border border-border bg-background p-4 animate-ninja-appear">
            <pre className="text-xs text-muted-foreground overflow-x-auto max-h-80 overflow-y-auto">
              {JSON.stringify(previewPayload, null, 2)}
            </pre>
          </div>
        )}
      </div>

      {/* Submit */}
      <button
        type="submit"
        disabled={!isValid || isSubmitting}
        className={cn(
          "flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-medium transition-all",
          isValid && !isSubmitting
            ? "bg-primary text-primary-foreground hover:opacity-90 ninja-glow-subtle"
            : "bg-muted text-muted-foreground cursor-not-allowed"
        )}
      >
        <Send className="h-4 w-4" />
        {isSubmitting ? "Submitting..." : submitLabel}
      </button>
    </form>
  )
}
