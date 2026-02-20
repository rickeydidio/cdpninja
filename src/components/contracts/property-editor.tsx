"use client"

import { useState } from "react"
import type { ContractPropertyDef, SchemaPropertyType } from "@/types"
import { createEmptyProperty } from "@/lib/hightouch/contracts"
import { cn } from "@/lib/utils"
import { Plus, Trash2, ChevronDown, Settings2 } from "lucide-react"

interface PropertyEditorProps {
  properties: ContractPropertyDef[]
  onChange: (properties: ContractPropertyDef[]) => void
}

const DATA_TYPES: { value: SchemaPropertyType; label: string }[] = [
  { value: "string", label: "String" },
  { value: "number", label: "Number" },
  { value: "integer", label: "Integer" },
  { value: "boolean", label: "Boolean" },
  { value: "array", label: "Array" },
  { value: "object", label: "Object" },
  { value: "enum", label: "Enum" },
]

export function PropertyEditor({ properties, onChange }: PropertyEditorProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null)

  const addProperty = () => {
    onChange([...properties, createEmptyProperty(properties.length)])
  }

  const removeProperty = (id: string) => {
    onChange(properties.filter((p) => p.id !== id))
    if (expandedId === id) setExpandedId(null)
  }

  const updateProperty = (id: string, updates: Partial<ContractPropertyDef>) => {
    onChange(properties.map((p) => (p.id === id ? { ...p, ...updates } : p)))
    // Auto-expand when switching to enum so user sees the values field
    if (updates.type === "enum") setExpandedId(id)
  }

  return (
    <div className="space-y-2">
      {/* Column headers */}
      <div className="grid grid-cols-[1fr_110px_50px_auto_auto] gap-2 text-xs text-muted-foreground px-1">
        <div>Property Name</div>
        <div>Data Type</div>
        <div className="text-center">Req</div>
        <div className="w-8" />
        <div className="w-8" />
      </div>

      {/* Property rows */}
      {properties.map((prop) => (
        <div key={prop.id} className="rounded-md border border-border bg-background">
          {/* Main row */}
          <div className="grid grid-cols-[1fr_110px_50px_auto_auto] gap-2 items-center px-2 py-1.5">
            <input
              type="text"
              value={prop.name}
              onChange={(e) => updateProperty(prop.id, { name: e.target.value })}
              placeholder="e.g. userId"
              className="rounded-md border border-input bg-background px-2 py-1.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
            />
            <select
              value={prop.type}
              onChange={(e) => updateProperty(prop.id, { type: e.target.value as SchemaPropertyType })}
              className="rounded-md border border-input bg-background px-1 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-ring"
            >
              {DATA_TYPES.map((dt) => (
                <option key={dt.value} value={dt.value}>{dt.label}</option>
              ))}
            </select>
            <div className="flex items-center justify-center">
              <input
                type="checkbox"
                checked={prop.required}
                onChange={(e) => updateProperty(prop.id, { required: e.target.checked })}
                className="h-4 w-4 rounded border-input accent-primary cursor-pointer"
              />
            </div>
            <button
              type="button"
              onClick={() => setExpandedId(expandedId === prop.id ? null : prop.id)}
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-md transition-colors",
                expandedId === prop.id
                  ? "bg-primary/10 text-primary"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
              title="Advanced options"
            >
              <Settings2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => removeProperty(prop.id)}
              className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Expanded details */}
          {expandedId === prop.id && (
            <div className="border-t border-border px-3 py-3 space-y-3 animate-ninja-appear">
              {/* Description */}
              <div className="space-y-1">
                <label className="text-[11px] font-medium text-muted-foreground">Description</label>
                <input
                  type="text"
                  value={prop.description}
                  onChange={(e) => updateProperty(prop.id, { description: e.target.value })}
                  placeholder="Describe this property..."
                  className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              {/* Enum values – only shown when data type is "enum" */}
              {prop.type === "enum" && (
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-muted-foreground">
                    Enum Values <span className="text-destructive">*</span>{" "}
                    <span className="text-muted-foreground font-normal">(comma-separated)</span>
                  </label>
                  <input
                    type="text"
                    value={prop.enumValues}
                    onChange={(e) => updateProperty(prop.id, { enumValues: e.target.value })}
                    placeholder="e.g. active, inactive, pending"
                    className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                </div>
              )}

              {/* Type-specific fields */}
              {prop.type === "string" && (
                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-muted-foreground">Pattern (regex)</label>
                    <input
                      type="text"
                      value={prop.pattern}
                      onChange={(e) => updateProperty(prop.id, { pattern: e.target.value })}
                      placeholder="e.g. ^[a-z]+$"
                      className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-muted-foreground">Min Length</label>
                    <input
                      type="number"
                      value={prop.minLength ?? ""}
                      onChange={(e) => updateProperty(prop.id, { minLength: e.target.value ? Number(e.target.value) : undefined })}
                      placeholder="0"
                      min={0}
                      className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-muted-foreground">Max Length</label>
                    <input
                      type="number"
                      value={prop.maxLength ?? ""}
                      onChange={(e) => updateProperty(prop.id, { maxLength: e.target.value ? Number(e.target.value) : undefined })}
                      placeholder="No limit"
                      min={0}
                      className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                    />
                  </div>
                </div>
              )}

              {(prop.type === "number" || prop.type === "integer") && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-muted-foreground">Minimum</label>
                    <input
                      type="number"
                      value={prop.minimum ?? ""}
                      onChange={(e) => updateProperty(prop.id, { minimum: e.target.value ? Number(e.target.value) : undefined })}
                      placeholder="No minimum"
                      className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-muted-foreground">Maximum</label>
                    <input
                      type="number"
                      value={prop.maximum ?? ""}
                      onChange={(e) => updateProperty(prop.id, { maximum: e.target.value ? Number(e.target.value) : undefined })}
                      placeholder="No maximum"
                      className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ))}

      {/* Add property button */}
      <button
        type="button"
        onClick={addProperty}
        className="flex w-full items-center justify-center gap-1.5 rounded-md border border-dashed border-border py-2 text-xs text-muted-foreground hover:border-primary hover:text-primary transition-colors"
      >
        <Plus className="h-3.5 w-3.5" />
        Add Property
      </button>
    </div>
  )
}
