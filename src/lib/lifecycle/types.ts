/** Shapes the lifecycle agent produces. Client-safe (no server imports). */

export const LIFECYCLE_STAGES = [
  "acquisition",
  "onboarding",
  "activation",
  "engagement",
  "conversion",
  "retention",
  "winback",
  "loyalty",
] as const
export type LifecycleStage = (typeof LIFECYCLE_STAGES)[number]

export const CHANNELS = ["email", "push", "sms", "in_app", "web", "paid_media"] as const
export type Channel = (typeof CHANNELS)[number]

export interface TopEvent {
  rank: number
  name: string
  reason: string
  stages: LifecycleStage[]
}

export interface SuggestedProperty {
  name: string
  type: string
  reason: string
  example?: string
}

export interface PropertyRecommendation {
  event: string
  properties: SuggestedProperty[]
  unlocks: string
}

export interface EventRecommendation {
  name: string
  reason: string
  properties: SuggestedProperty[]
  unlocks: string
}

export interface PropertyRef {
  event: string
  property: string
}

export interface PersonalizationToken {
  token: string
  source: string
  fallback: string
}

export interface UseCase {
  title: string
  stage: LifecycleStage
  channels: Channel[]
  audience: string
  entry: string
  exit: string
  requiredEvents: string[]
  requiredProperties: PropertyRef[]
  personalization: PersonalizationToken[]
  kpi: string
  /** Computed by the server against the real plan, never by the model */
  status: "ready" | "unlocked"
  /** The recommended additions this use case depends on (only when unlocked) */
  unlockedBy: string[]
}

/** Sent with each run's first chunk */
export interface RunMetadata {
  /** When this result was generated (epoch ms) */
  cachedAt: number
  /** True when served from the 24h result cache (no model call, no rate limit) */
  fromCache: boolean
  /** Fresh runs this visitor has left this hour (fresh runs only) */
  runsLeftThisHour?: number
}
