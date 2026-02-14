"use client"

import { useState, useCallback } from "react"
import type { SyncConfig, SyncType, MappingField } from "@/types"
import { useSyncStore } from "@/store/sync-store"
import { MappingEditor } from "./mapping-editor"
import {
  defaultPageEventMappings,
  defaultTrackEventMappings,
  defaultIdentifyMappings,
} from "@/lib/hightouch/templates"
import { cn } from "@/lib/utils"
import { Plus } from "lucide-react"

interface SyncFormProps {
  onAdded?: () => void
}

export function SyncForm({ onAdded }: SyncFormProps) {
  const addSync = useSyncStore((s) => s.addSync)

  const [syncName, setSyncName] = useState("")
  const [syncType, setSyncType] = useState<SyncType>("page")
  const [eventSourceId, setEventSourceId] = useState("")
  const [destinationId, setDestinationId] = useState("")
  const [pageFilterValue, setPageFilterValue] = useState("")
  const [amplitudeEventName, setAmplitudeEventName] = useState("")
  const [trackFilterValue, setTrackFilterValue] = useState("")
  const [identifyFilterValue, setIdentifyFilterValue] = useState("")
  const [eventMappings, setEventMappings] = useState<MappingField[]>([...defaultPageEventMappings])
  const [identifyMappings, setIdentifyMappings] = useState<MappingField[]>([...defaultIdentifyMappings])

  // Reset mappings when sync type changes
  const handleTypeChange = useCallback((type: SyncType) => {
    setSyncType(type)
    setEventMappings(
      type === "page" ? [...defaultPageEventMappings] : [...defaultTrackEventMappings]
    )
  }, [])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()

    const config: SyncConfig = {
      id: `manual-${Date.now()}`,
      syncName,
      syncType,
      eventSourceId,
      destinationId,
      pageFilterValue: syncType === "page" ? pageFilterValue : undefined,
      amplitudeEventName: syncType === "track_identify" ? amplitudeEventName : undefined,
      trackFilterValue: syncType === "track_identify" ? trackFilterValue : undefined,
      identifyFilterValue: syncType === "track_identify" ? identifyFilterValue : undefined,
      eventMappings,
      identifyMappings,
    }

    addSync(config)

    // Reset form
    setSyncName("")
    setPageFilterValue("")
    setAmplitudeEventName("")
    setTrackFilterValue("")
    setIdentifyFilterValue("")
    setEventMappings(
      syncType === "page" ? [...defaultPageEventMappings] : [...defaultTrackEventMappings]
    )
    setIdentifyMappings([...defaultIdentifyMappings])

    onAdded?.()
  }

  const isValid = syncName.trim() && eventSourceId.trim() && destinationId.trim()

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Basic Info */}
      <div className="grid grid-cols-2 gap-4">
        <FormField label="Sync Name" required>
          <input
            type="text"
            value={syncName}
            onChange={(e) => setSyncName(e.target.value)}
            placeholder="e.g. Homepage Page Views"
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </FormField>

        <FormField label="Sync Type" required>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => handleTypeChange("page")}
              className={cn(
                "flex-1 rounded-md border px-3 py-2 text-sm font-medium transition-all",
                syncType === "page"
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-input text-muted-foreground hover:border-foreground hover:text-foreground"
              )}
            >
              Page
            </button>
            <button
              type="button"
              onClick={() => handleTypeChange("track_identify")}
              className={cn(
                "flex-1 rounded-md border px-3 py-2 text-sm font-medium transition-all",
                syncType === "track_identify"
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-input text-muted-foreground hover:border-foreground hover:text-foreground"
              )}
            >
              Track + Identify
            </button>
          </div>
        </FormField>
      </div>

      {/* Source & Destination IDs */}
      <div className="grid grid-cols-2 gap-4">
        <FormField label="Event Source ID" required>
          <input
            type="text"
            value={eventSourceId}
            onChange={(e) => setEventSourceId(e.target.value)}
            placeholder="e.g. src_abc123"
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </FormField>
        <FormField label="Destination ID" required>
          <input
            type="text"
            value={destinationId}
            onChange={(e) => setDestinationId(e.target.value)}
            placeholder="e.g. dest_xyz789"
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </FormField>
      </div>

      {/* Type-specific fields */}
      {syncType === "page" ? (
        <FormField label="Page Filter Value" hint="Filter by page name (optional)">
          <input
            type="text"
            value={pageFilterValue}
            onChange={(e) => setPageFilterValue(e.target.value)}
            placeholder="e.g. /home or Homepage"
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </FormField>
      ) : (
        <div className="grid grid-cols-3 gap-4">
          <FormField label="Amplitude Event Name">
            <input
              type="text"
              value={amplitudeEventName}
              onChange={(e) => setAmplitudeEventName(e.target.value)}
              placeholder="e.g. Button Clicked"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </FormField>
          <FormField label="Track Filter Value">
            <input
              type="text"
              value={trackFilterValue}
              onChange={(e) => setTrackFilterValue(e.target.value)}
              placeholder="e.g. Button Clicked"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </FormField>
          <FormField label="Identify Filter Value">
            <input
              type="text"
              value={identifyFilterValue}
              onChange={(e) => setIdentifyFilterValue(e.target.value)}
              placeholder="Optional filter"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </FormField>
        </div>
      )}

      {/* Mapping Editors */}
      <div className="space-y-3">
        <MappingEditor
          label="Event Mappings"
          description="Map source event fields to destination properties"
          mappings={eventMappings}
          onChange={setEventMappings}
        />
        <MappingEditor
          label="Identify Trait Mappings"
          description="Map identify traits to user properties — fully customizable per sync"
          mappings={identifyMappings}
          onChange={setIdentifyMappings}
        />
      </div>

      {/* Submit */}
      <button
        type="submit"
        disabled={!isValid}
        className={cn(
          "flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-medium transition-all",
          isValid
            ? "bg-primary text-primary-foreground hover:opacity-90 ninja-glow-subtle"
            : "bg-muted text-muted-foreground cursor-not-allowed"
        )}
      >
        <Plus className="h-4 w-4" />
        Add to Queue
      </button>
    </form>
  )
}

function FormField({
  label,
  required,
  hint,
  children,
}: {
  label: string
  required?: boolean
  hint?: string
  children: React.ReactNode
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-muted-foreground">
        {label}
        {required && <span className="text-destructive ml-0.5">*</span>}
      </label>
      {children}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  )
}
