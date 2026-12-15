import { z } from "zod"
import type { ContractFormData, TrackingPlanFormData } from "@/types"

/**
 * A vendor-neutral, read-only snapshot of a tracking plan that the
 * lifecycle agent reasons over. Built in the browser from whatever plan the
 * editor currently holds (loaded from Segment/Hightouch through the schema
 * cache, or imported from CSV). Credentials are never part of it.
 */

export const LIMITS = {
  events: 300,
  propertiesPerEvent: 150,
  description: 280,
} as const

export const planPropertySchema = z.object({
  name: z.string().min(1).max(200),
  type: z.string().max(40),
  required: z.boolean(),
  description: z.string().max(LIMITS.description).optional(),
})

export const planEventSchema = z.object({
  name: z.string().min(1).max(200),
  type: z.string().max(20),
  description: z.string().max(LIMITS.description).optional(),
  properties: z.array(planPropertySchema).max(LIMITS.propertiesPerEvent),
})

export const planSnapshotSchema = z.object({
  source: z.enum(["segment", "hightouch"]),
  name: z.string().max(200),
  events: z.array(planEventSchema).min(1).max(LIMITS.events),
})

export type PlanProperty = z.infer<typeof planPropertySchema>
export type PlanEvent = z.infer<typeof planEventSchema>
export type PlanSnapshot = z.infer<typeof planSnapshotSchema>

const clip = (s: string | undefined) => {
  const t = (s ?? "").trim()
  return t ? t.slice(0, LIMITS.description) : undefined
}

function dedupe(events: PlanEvent[]): PlanEvent[] {
  const seen = new Set<string>()
  return events.filter((e) => {
    const k = `${e.type}:${normalizeName(e.name)}`
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

/** Segment Protocols form → snapshot */
export function snapshotFromTrackingPlan(form: TrackingPlanFormData): PlanSnapshot {
  const events = form.rules
    .map((r) => ({
      name: (r.key ?? "").trim() || (r.type === "TRACK" ? "" : r.type.toLowerCase()),
      type: r.type.toLowerCase(),
      description: clip(r.description),
      properties: r.properties
        .filter((p) => (p.name ?? "").trim())
        .slice(0, LIMITS.propertiesPerEvent)
        .map((p) => ({ name: p.name.trim(), type: p.type, required: p.required, description: clip(p.description) })),
    }))
    .filter((e) => e.name)
  return { source: "segment", name: form.name || "Untitled tracking plan", events: dedupe(events).slice(0, LIMITS.events) }
}

/** Hightouch Contracts form → snapshot */
export function snapshotFromContract(form: ContractFormData): PlanSnapshot {
  const events = form.events
    .map((e) => ({
      name: (e.name ?? "").trim() || (e.type === "track" ? "" : e.type),
      type: e.type,
      description: clip(e.description),
      properties: e.properties
        .filter((p) => (p.name ?? "").trim())
        .slice(0, LIMITS.propertiesPerEvent)
        .map((p) => ({ name: p.name.trim(), type: p.type, required: p.required, description: clip(p.description) })),
    }))
    .filter((e) => e.name)
  return { source: "hightouch", name: form.name || "Untitled contract", events: dedupe(events).slice(0, LIMITS.events) }
}

/** "Order Completed", "order_completed", "orderCompleted" → "ordercompleted" */
export function normalizeName(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
}
