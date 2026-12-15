"use client"

import { useState } from "react"
import type { ContractFormData, ContractEventDef, ViolationAction } from "@/types"
import { createEmptyEvent, createDefaultFormData, createEmptyProperty, formDataToPayload } from "@/lib/hightouch/contracts"
import { EventEditor } from "./event-editor"
import { ContractCsvHandler } from "./contract-csv-handler"
import { RecommendButton } from "@/components/lifecycle/recommend-button"
import { snapshotFromContract } from "@/lib/lifecycle/plan"
import { cn } from "@/lib/utils"
import { Plus, Eye, EyeOff, Send } from "lucide-react"

interface ContractFormProps {
  initialData?: ContractFormData
  onSubmit: (form: ContractFormData) => void
  isSubmitting: boolean
  submitLabel: string
}

const VIOLATION_ACTIONS: { value: ViolationAction; label: string }[] = [
  { value: "ALLOW_EVENT", label: "Allow Event" },
  { value: "BLOCK_EVENT", label: "Block Event" },
  { value: "SAMPLE_EVENT", label: "Sample Event" },
]

export function ContractForm({ initialData, onSubmit, isSubmitting, submitLabel }: ContractFormProps) {
  const [form, setForm] = useState<ContractFormData>(initialData ?? createDefaultFormData())
  const [showPreview, setShowPreview] = useState(false)

  const updateForm = (updates: Partial<ContractFormData>) => {
    setForm((prev) => ({ ...prev, ...updates }))
  }

  const updateEvent = (eventId: string, updates: Partial<ContractEventDef>) => {
    setForm((prev) => ({
      ...prev,
      events: prev.events.map((e) => (e.id === eventId ? { ...e, ...updates } : e)),
    }))
  }

  const addEvent = () => {
    setForm((prev) => ({
      ...prev,
      events: [...prev.events, createEmptyEvent()],
    }))
  }

  const removeEvent = (eventId: string) => {
    setForm((prev) => ({
      ...prev,
      events: prev.events.filter((e) => e.id !== eventId),
    }))
  }

  const duplicateEvent = (eventId: string) => {
    setForm((prev) => {
      const source = prev.events.find((e) => e.id === eventId)
      if (!source) return prev
      const duplicate: ContractEventDef = {
        ...source,
        id: `event-${Date.now()}`,
        name: `${source.name} (copy)`,
        properties: source.properties.map((p, i) => ({
          ...p,
          id: `prop-${Date.now()}-${i}`,
        })),
      }
      const idx = prev.events.findIndex((e) => e.id === eventId)
      const newEvents = [...prev.events]
      newEvents.splice(idx + 1, 0, duplicate)
      return { ...prev, events: newEvents }
    })
  }

  const handleCsvImport = (events: ContractEventDef[]) => {
    setForm((prev) => ({
      ...prev,
      events: [...prev.events, ...events],
    }))
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    onSubmit(form)
  }

  const isValid = (form.name ?? "").trim() && form.events.some((ev) => (ev.name ?? "").trim())

  // Build preview JSON
  const previewPayload = formDataToPayload(form)

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Contract basics */}
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">
            Contract Name <span className="text-destructive">*</span>
          </label>
          <input
            type="text"
            value={form.name}
            onChange={(e) => updateForm({ name: e.target.value })}
            placeholder="e.g. E-commerce Events"
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">On Undeclared Schema</label>
          <select
            value={form.onUndeclaredSchema}
            onChange={(e) => updateForm({ onUndeclaredSchema: e.target.value as ViolationAction })}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          >
            {VIOLATION_ACTIONS.map((va) => (
              <option key={va.value} value={va.value}>{va.label}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Event source IDs */}
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-muted-foreground">
          Event Source IDs <span className="text-muted-foreground font-normal">(comma-separated)</span>
        </label>
        <input
          type="text"
          value={form.eventSourceIds}
          onChange={(e) => updateForm({ eventSourceIds: e.target.value })}
          placeholder="e.g. src_abc123, src_def456"
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
        />
        <p className="text-[11px] text-muted-foreground">
          Associate this contract with one or more event sources
        </p>
      </div>

      {/* Events */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold">Contract Events</h3>
            <p className="text-xs text-muted-foreground">
              Define the events and their schemas. Each event starts with 5 empty property slots.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <RecommendButton
              getPlan={() => snapshotFromContract(form)}
              disabled={snapshotFromContract(form).events.length === 0}
            />
            <ContractCsvHandler events={form.events} onImport={handleCsvImport} />
            <button
              type="button"
              onClick={addEvent}
              className="flex items-center gap-1.5 rounded-md bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary hover:bg-primary/20 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Event
            </button>
          </div>
        </div>

        {form.events.map((event, i) => (
          <EventEditor
            key={event.id}
            event={event}
            index={i}
            onChange={(updates) => updateEvent(event.id, updates)}
            onRemove={() => removeEvent(event.id)}
            onDuplicate={() => duplicateEvent(event.id)}
          />
        ))}

        {form.events.length === 0 && (
          <div className="rounded-lg border border-dashed border-border p-6 text-center">
            <p className="text-sm text-muted-foreground">No events defined yet.</p>
            <button
              type="button"
              onClick={addEvent}
              className="mt-2 text-xs font-medium text-primary hover:underline"
            >
              Add your first event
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
