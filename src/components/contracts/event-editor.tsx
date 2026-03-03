"use client"

import { useState } from "react"
import type { ContractEventDef, ContractEventType, ViolationAction } from "@/types"
import { PropertyEditor } from "./property-editor"
import { cn } from "@/lib/utils"
import { ChevronDown, Trash2, Copy } from "lucide-react"

interface EventEditorProps {
  event: ContractEventDef
  index: number
  onChange: (updates: Partial<ContractEventDef>) => void
  onRemove: () => void
  onDuplicate: () => void
}

const EVENT_TYPES: { value: ContractEventType; label: string }[] = [
  { value: "track", label: "Track" },
  { value: "page", label: "Page" },
  { value: "identify", label: "Identify" },
  { value: "screen", label: "Screen" },
  { value: "group", label: "Group" },
]

const VIOLATION_ACTIONS: { value: ViolationAction; label: string }[] = [
  { value: "ALLOW_EVENT", label: "Allow Event" },
  { value: "BLOCK_EVENT", label: "Block Event" },
  { value: "SAMPLE_EVENT", label: "Sample Event" },
]

export function EventEditor({ event, index, onChange, onRemove, onDuplicate }: EventEditorProps) {
  const [isExpanded, setIsExpanded] = useState(true)

  const propertyCount = event.properties.filter((p) => (p.name ?? "").trim()).length
  const requiredCount = event.properties.filter((p) => p.required && (p.name ?? "").trim()).length

  // Use "traits" terminology for identify events, "properties" otherwise
  const isIdentify = event.type === "identify"
  const fieldLabel = isIdentify ? "Traits" : "Properties"
  const fieldLabelSingular = isIdentify ? "trait" : "prop"

  return (
    <div className="rounded-lg border border-border bg-card overflow-hidden">
      {/* Header (always visible) */}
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
            <div>{event.name || "Untitled Event"}</div>
            <div className="text-xs text-muted-foreground font-normal">
              {event.type} {event.version !== "default" ? `v${event.version}` : ""}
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
              event.type === "track" && "bg-blue-500/10 text-blue-400",
              event.type === "page" && "bg-purple-500/10 text-purple-400",
              event.type === "identify" && "bg-amber-500/10 text-amber-400",
              event.type === "screen" && "bg-cyan-500/10 text-cyan-400",
              event.type === "group" && "bg-rose-500/10 text-rose-400"
            )}
          >
            {event.type}
          </span>
          <ChevronDown
            className={cn("h-4 w-4 transition-transform", isExpanded && "rotate-180")}
          />
        </div>
      </button>

      {/* Expanded content */}
      {isExpanded && (
        <div className="border-t border-border p-4 space-y-4 animate-ninja-appear">
          {/* Event basics */}
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">
                Event Name <span className="text-destructive">*</span>
              </label>
              <input
                type="text"
                value={event.name}
                onChange={(e) => onChange({ name: e.target.value })}
                placeholder="e.g. Checked Out"
                className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">Event Type</label>
              <select
                value={event.type}
                onChange={(e) => onChange({ type: e.target.value as ContractEventType })}
                className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
              >
                {EVENT_TYPES.map((et) => (
                  <option key={et.value} value={et.value}>{et.label}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">Version</label>
              <input
                type="text"
                value={event.version}
                onChange={(e) => onChange({ version: e.target.value })}
                placeholder="default"
                className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              />
            </div>
          </div>

          {/* Description */}
          <div className="space-y-1">
            <label className="text-xs font-medium text-muted-foreground">Description</label>
            <input
              type="text"
              value={event.description}
              onChange={(e) => onChange({ description: e.target.value })}
              placeholder="Describe this event..."
              className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </div>

          {/* Violation settings */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">On Schema Violation</label>
              <select
                value={event.onSchemaViolation}
                onChange={(e) => onChange({ onSchemaViolation: e.target.value as ViolationAction })}
                className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
              >
                {VIOLATION_ACTIONS.map((va) => (
                  <option key={va.value} value={va.value}>{va.label}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">On Undeclared Fields</label>
              <select
                value={event.onUndeclaredFields}
                onChange={(e) => onChange({ onUndeclaredFields: e.target.value as ViolationAction })}
                className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-ring"
              >
                {VIOLATION_ACTIONS.map((va) => (
                  <option key={va.value} value={va.value}>{va.label}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Additional Properties toggle */}
          <div className="flex items-center justify-between rounded-md border border-border bg-muted/30 px-3 py-2">
            <div>
              <label className="text-xs font-medium text-foreground">
                Allow Additional {fieldLabel}
              </label>
              <p className="text-[11px] text-muted-foreground">
                {event.additionalProperties
                  ? `Accept ${fieldLabel.toLowerCase()} not defined in the schema`
                  : `Only allow ${fieldLabel.toLowerCase()} explicitly defined below`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onChange({ additionalProperties: !event.additionalProperties })}
              className={cn(
                "relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors",
                event.additionalProperties ? "bg-primary" : "bg-muted-foreground/30"
              )}
            >
              <span
                className={cn(
                  "pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform mt-0.5",
                  event.additionalProperties ? "translate-x-4.5 ml-0.5" : "translate-x-0.5"
                )}
              />
            </button>
          </div>

          {/* Properties / Traits */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-muted-foreground">
                Event {fieldLabel}
              </label>
              <span className="text-[11px] text-muted-foreground">
                {propertyCount} defined, {requiredCount} required
              </span>
            </div>
            <PropertyEditor
              properties={event.properties}
              onChange={(properties) => onChange({ properties })}
              eventType={event.type}
            />
          </div>

          {/* Event actions */}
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
              Remove Event
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
