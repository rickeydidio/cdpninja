import { createHash, timingSafeEqual } from "crypto"
import { getCache, ipAddress } from "@vercel/functions"
import type { UIMessage } from "ai"

/**
 * Spend guards for the lifecycle recommendations agent, so the Anthropic key
 * isn't hit over and over:
 *
 * 1. Result cache: the same plan (by content hash) returns the stored result
 *    for RESULT_TTL_SECONDS without calling the model.
 * 2. Per-visitor limit: N fresh runs per hour per IP (IP is hashed, never stored raw).
 * 3. Global daily cap: M fresh runs per day across everyone. Hard stop for the key.
 * 4. Optional access code (LIFECYCLE_ACCESS_CODE) before any fresh run.
 *
 * Counters live in Vercel Runtime Cache, which isn't strictly atomic: two
 * requests landing in the same instant can both pass. That's fine for a soft
 * budget guard; the Anthropic Console spend limit is the hard backstop.
 */

const NS = "cdpninja-agent"
const RESULT_TTL_SECONDS = 24 * 60 * 60
/** Bump when the prompt or tools change, so old cached results aren't served */
const PROMPT_VERSION = "lifecycle-v1"

const num = (v: string | undefined, d: number) => {
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 ? n : d
}
export const LIMITS = {
  perHour: num(process.env.LIFECYCLE_RUNS_PER_HOUR, 5),
  perDay: num(process.env.LIFECYCLE_RUNS_PER_DAY, 50),
}

const sha = (s: string) => createHash("sha256").update(s).digest("hex")

function cache() {
  try {
    return getCache({ namespace: NS })
  } catch {
    return null
  }
}

// ── 1. Result cache ──

export interface CachedRun {
  cachedAt: number
  message: UIMessage
}

export function resultKey(plan: unknown, model: string): string {
  return `result:${sha(`${PROMPT_VERSION}:${model}:${JSON.stringify(plan)}`).slice(0, 40)}`
}

export async function getCachedRun(key: string): Promise<CachedRun | null> {
  try {
    return ((await cache()?.get(key)) as CachedRun | null) ?? null
  } catch {
    return null
  }
}

export async function setCachedRun(key: string, message: UIMessage): Promise<void> {
  try {
    await cache()?.set(key, { cachedAt: Date.now(), message } satisfies CachedRun, {
      ttl: RESULT_TTL_SECONDS,
      name: "lifecycle:result",
    })
  } catch (err) {
    console.warn("[agent-limits] result cache write failed:", err instanceof Error ? err.message : err)
  }
}

// ── 2 + 3. Rate limits ──

export type RateCheck =
  | { ok: true; runsLeftThisHour: number; refund: () => Promise<void> }
  | { ok: false; error: string; retryAfterSeconds: number }

async function read(key: string): Promise<number> {
  try {
    return Number((await cache()?.get(key)) ?? 0) || 0
  } catch {
    return 0
  }
}

async function write(key: string, value: number, ttl: number, name: string) {
  try {
    await cache()?.set(key, value, { ttl, name })
  } catch {
    /* a failed counter write must not block the user */
  }
}

/** Checks the limits and, if allowed, counts this run. Call only for fresh (uncached) runs. */
export async function takeRun(request: Request): Promise<RateCheck> {
  const now = new Date()
  const hour = Math.floor(now.getTime() / 3_600_000)
  const day = now.toISOString().slice(0, 10)
  const visitor = sha(`ip:${ipAddress(request) ?? request.headers.get("x-forwarded-for") ?? "unknown"}`).slice(0, 24)

  const dayKey = `rl:day:${day}`
  const hourKey = `rl:hour:${hour}:${visitor}`
  const [dayCount, hourCount] = await Promise.all([read(dayKey), read(hourKey)])

  if (dayCount >= LIMITS.perDay) {
    const tomorrow = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)
    return {
      ok: false,
      error: `The daily limit of ${LIMITS.perDay} recommendation runs is used up. It resets at midnight UTC. Plans you already analyzed still load from cache.`,
      retryAfterSeconds: Math.ceil((tomorrow - now.getTime()) / 1000),
    }
  }
  if (hourCount >= LIMITS.perHour) {
    const retry = Math.ceil(((hour + 1) * 3_600_000 - now.getTime()) / 1000)
    return {
      ok: false,
      error: `You've used ${LIMITS.perHour} fresh run${LIMITS.perHour === 1 ? "" : "s"} this hour. Try again in ${Math.ceil(retry / 60)} min. Plans you already analyzed still load from cache.`,
      retryAfterSeconds: retry,
    }
  }

  await Promise.all([
    write(dayKey, dayCount + 1, 26 * 3600, "lifecycle:rl-day"),
    write(hourKey, hourCount + 1, 3700, "lifecycle:rl-hour"),
  ])

  // Give the slot back when the run fails (bad key, no credit, provider error),
  // so errors never use up anyone's limit. Runs once at most.
  let refunded = false
  const refund = async () => {
    if (refunded) return
    refunded = true
    const [d, h] = await Promise.all([read(dayKey), read(hourKey)])
    await Promise.all([
      write(dayKey, Math.max(0, d - 1), 26 * 3600, "lifecycle:rl-day"),
      write(hourKey, Math.max(0, h - 1), 3700, "lifecycle:rl-hour"),
    ])
  }

  return { ok: true, runsLeftThisHour: Math.max(0, LIMITS.perHour - hourCount - 1), refund }
}

// ── 4. Access code ──

/** True when no code is configured, or the given code matches it. */
export function accessAllowed(given: unknown): boolean {
  const expected = process.env.LIFECYCLE_ACCESS_CODE
  if (!expected) return true
  if (typeof given !== "string") return false
  const a = Buffer.from(sha(given))
  const b = Buffer.from(sha(expected))
  return timingSafeEqual(a, b)
}

export const accessCodeRequired = () => !!process.env.LIFECYCLE_ACCESS_CODE
