import type { Contract, TrackingPlan, TrackingPlanRule } from "@/types"

/**
 * Detect changes someone else made between the version a user started editing
 * and the live version, so a save can't silently overwrite their work.
 * Each function returns plain-English change lines; an empty array means no drift.
 */

/** JSON.stringify with sorted keys, so key order never counts as a change. */
function stable(value: unknown): string {
  return JSON.stringify(value, (_k, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)))
      : v
  )
}

/** Compare two keyed collections and describe added, removed, and changed items. */
function diffByKey<T>(
  before: T[],
  after: T[],
  keyOf: (item: T) => string,
  label: (item: T) => string,
  noun: string
): string[] {
  const a = new Map(before.map((i) => [keyOf(i), i]))
  const b = new Map(after.map((i) => [keyOf(i), i]))
  const out: string[] = []
  for (const [k, item] of b) if (!a.has(k)) out.push(`${noun} added: ${label(item)}`)
  for (const [k, item] of a) if (!b.has(k)) out.push(`${noun} removed: ${label(item)}`)
  for (const [k, item] of a) {
    const live = b.get(k)
    if (live && stable(item) !== stable(live)) out.push(`${noun} changed: ${label(item)}`)
  }
  return out
}

export function diffTrackingPlan(
  baseline: { plan: TrackingPlan; rules: TrackingPlanRule[] },
  live: { plan: TrackingPlan; rules: TrackingPlanRule[] }
): string[] {
  const out: string[] = []
  if (baseline.plan.name !== live.plan.name) out.push(`Name changed to "${live.plan.name}"`)
  if ((baseline.plan.description ?? "") !== (live.plan.description ?? "")) out.push("Description changed")
  const ruleKey = (r: TrackingPlanRule) => `${r.type}:${r.key ?? ""}`
  const ruleLabel = (r: TrackingPlanRule) => `${r.type}${r.key ? ` · ${r.key}` : ""}`
  const pick = (r: TrackingPlanRule) => ({ type: r.type, key: r.key, version: r.version, jsonSchema: r.jsonSchema })
  return out.concat(
    diffByKey(baseline.rules.map(pick), live.rules.map(pick), ruleKey, ruleLabel, "Rule")
  )
}

export function diffContract(baseline: Contract, live: Contract): string[] {
  const out: string[] = []
  if (baseline.name !== live.name) out.push(`Name changed to "${live.name}"`)
  if (baseline.onUndeclaredSchema !== live.onUndeclaredSchema) out.push("Undeclared-event setting changed")
  const sources = (c: Contract) => (c.eventSources ?? []).map((s) => s.id).sort().join(",")
  if (sources(baseline) !== sources(live)) out.push("Event sources changed")
  return out.concat(
    diffByKey(
      baseline.events ?? [],
      live.events ?? [],
      (e) => `${e.type}:${e.name}:${e.version}`,
      (e) => `${e.type} · ${e.name}${e.version ? ` (v${e.version})` : ""}`,
      "Event"
    )
  )
}
