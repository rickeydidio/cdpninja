"use client"

import { useState } from "react"
import type { MappingField } from "@/types"
import { cn } from "@/lib/utils"
import { Plus, Trash2, GripVertical } from "lucide-react"

interface MappingEditorProps {
  label: string
  description: string
  mappings: MappingField[]
  onChange: (mappings: MappingField[]) => void
}

export function MappingEditor({ label, description, mappings, onChange }: MappingEditorProps) {
  const [isExpanded, setIsExpanded] = useState(false)

  const addField = () => {
    const newField: MappingField = {
      id: `field-${Date.now()}`,
      from: "",
      to: "",
      type: "standard",
    }
    onChange([...mappings, newField])
  }

  const removeField = (id: string) => {
    onChange(mappings.filter((m) => m.id !== id))
  }

  const updateField = (id: string, updates: Partial<MappingField>) => {
    onChange(mappings.map((m) => (m.id === id ? { ...m, ...updates } : m)))
  }

  return (
    <div className="rounded-lg border border-border bg-card">
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        className="flex w-full items-center justify-between px-4 py-3 text-sm font-medium hover:bg-muted/50 transition-colors"
      >
        <div className="text-left">
          <div>{label}</div>
          <div className="text-xs text-muted-foreground font-normal">{description}</div>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
            {mappings.length} fields
          </span>
          <svg
            className={cn("h-4 w-4 transition-transform", isExpanded && "rotate-180")}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </div>
      </button>

      {isExpanded && (
        <div className="border-t border-border p-4 space-y-2 animate-ninja-appear">
          {/* Header */}
          <div className="grid grid-cols-[1fr_1fr_auto_auto] gap-2 text-xs text-muted-foreground px-1">
            <div>Source Field</div>
            <div>Destination Field</div>
            <div className="w-20">Type</div>
            <div className="w-8" />
          </div>

          {/* Fields */}
          {mappings.map((field) => (
            <div
              key={field.id}
              className="grid grid-cols-[1fr_1fr_auto_auto] gap-2 items-center"
            >
              <input
                type="text"
                value={field.from}
                onChange={(e) => updateField(field.id, { from: e.target.value })}
                placeholder="e.g. context.page.url"
                className="rounded-md border border-input bg-background px-2 py-1.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              />
              <input
                type="text"
                value={field.to}
                onChange={(e) => updateField(field.id, { to: e.target.value })}
                placeholder="e.g. page_url"
                className="rounded-md border border-input bg-background px-2 py-1.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              />
              <select
                value={field.type}
                onChange={(e) => updateField(field.id, { type: e.target.value as MappingField["type"] })}
                className="w-20 rounded-md border border-input bg-background px-1 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
              >
                <option value="standard">Standard</option>
                <option value="context">Context</option>
                <option value="trait">Trait</option>
              </select>
              <button
                type="button"
                onClick={() => removeField(field.id)}
                className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}

          {/* Add button */}
          <button
            type="button"
            onClick={addField}
            className="flex w-full items-center justify-center gap-1.5 rounded-md border border-dashed border-border py-2 text-xs text-muted-foreground hover:border-primary hover:text-primary transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Field
          </button>
        </div>
      )}
    </div>
  )
}
