import { createHash } from "crypto"
import { NextResponse } from "next/server"
import { getCache } from "@vercel/functions"

/**
 * Server-side schema cache backed by Vercel Runtime Cache.
 *
 * What is cached: schema metadata only (tracking plans, rules, event contracts).
 * What is never cached: API tokens, cookies, or any event payload / customer data.
 *
 * Isolation: every key and tag is scoped to a tenant id, which is a SHA-256
 * fingerprint of the credential. The raw credential never appears in a key,
 * a tag, or a log line, and only a request carrying the same credential can
 * read the entry.
 *
 * Lifetime: entries expire after SCHEMA_CACHE_TTL_SECONDS, and are expired
 * early on any write to that workspace and when the user disconnects.
 */

export const SCHEMA_CACHE_TTL_SECONDS = 600 // 10 minutes

export type CacheProvider = "seg" | "ht"
export type CacheStatus = "HIT" | "MISS" | "BYPASS"

export interface VendorResult {
  ok: boolean
  status: number
  data: unknown
}

/** One-way fingerprint of a credential. Never reversible to the token. */
export function tenantId(provider: CacheProvider, credential: string): string {
  return createHash("sha256").update(`${provider}:${credential}`).digest("hex").slice(0, 32)
}

/** Tag that groups every cache entry for one workspace. */
export function tenantTag(provider: CacheProvider, credential: string): string {
  return `${provider}:${tenantId(provider, credential)}`
}

/**
 * Read-through cache. On a hit, returns the cached vendor response. On a miss,
 * calls `load` and caches the result only if the vendor call succeeded.
 * Cache failures never break the request; they fall back to the vendor.
 */
export async function readThrough(opts: {
  provider: CacheProvider
  credential: string
  /** Resource path within the tenant, e.g. "tracking-plans" or "plan:abc:rules" */
  resource: string
  /** Human-readable name for the Observability dashboard, e.g. "segment:rules" */
  name: string
  load: () => Promise<VendorResult>
}): Promise<{ result: VendorResult; cache: CacheStatus; vendorMs: number }> {
  const tag = tenantTag(opts.provider, opts.credential)
  const key = `${tag}:${opts.resource}`

  let cache: ReturnType<typeof getCache> | null = null
  try {
    cache = getCache({ namespace: "cdpninja-schema" })
    const hit = await cache.get(key)
    if (hit) {
      return { result: hit as VendorResult, cache: "HIT", vendorMs: 0 }
    }
  } catch (err) {
    console.warn("[schema-cache] read failed, bypassing:", err instanceof Error ? err.message : err)
    cache = null
  }

  const started = Date.now()
  const result = await opts.load()
  const vendorMs = Date.now() - started

  if (cache && result.ok) {
    try {
      await cache.set(key, result, {
        ttl: SCHEMA_CACHE_TTL_SECONDS,
        tags: [tag],
        // Friendly name for the Observability dashboard (no tenant id in it)
        name: opts.name,
      })
    } catch (err) {
      console.warn("[schema-cache] write failed:", err instanceof Error ? err.message : err)
    }
  }

  return { result, cache: cache ? "MISS" : "BYPASS", vendorMs }
}

/** Expire every cached entry for this workspace. Safe to call on any write. */
export async function expireTenant(provider: CacheProvider, credential: string): Promise<void> {
  if (!credential) return
  try {
    await getCache({ namespace: "cdpninja-schema" }).expireTag(tenantTag(provider, credential))
  } catch (err) {
    console.warn("[schema-cache] expire failed:", err instanceof Error ? err.message : err)
  }
}

/** JSON response with cache diagnostics headers for DevTools and demos. */
export function cachedJson(result: VendorResult, cache: CacheStatus, vendorMs: number) {
  return NextResponse.json(result.data, {
    status: result.ok ? 200 : result.status,
    headers: {
      "x-cdpninja-cache": cache,
      "Server-Timing": `vendor;dur=${vendorMs};desc="${cache}"`,
      // Per-tenant authenticated data: never let a shared CDN or browser cache it
      "Cache-Control": "private, no-store",
    },
  })
}

/** Fetch a vendor URL and parse JSON, mapping non-JSON bodies to a 502. */
export async function fetchVendorJson(url: string, init: RequestInit): Promise<VendorResult> {
  const response = await fetch(url, init)
  const text = await response.text()
  try {
    return { ok: response.ok, status: response.status, data: text ? JSON.parse(text) : {} }
  } catch {
    return {
      ok: false,
      status: 502,
      data: { error: `Vendor returned non-JSON (HTTP ${response.status}): ${text.slice(0, 500)}` },
    }
  }
}

/**
 * Follow Segment's cursor pagination until every page is loaded, so cached
 * lists are complete (fixes the old 200-item truncation).
 */
export async function fetchAllSegmentPages(
  baseUrl: string,
  listKey: string,
  headers: HeadersInit,
  maxPages = 50
): Promise<VendorResult> {
  const items: unknown[] = []
  let cursor: string | null = null

  for (let page = 0; page < maxPages; page++) {
    const sep = baseUrl.includes("?") ? "&" : "?"
    const url = cursor
      ? `${baseUrl}${sep}pagination.count=200&pagination.cursor=${encodeURIComponent(cursor)}`
      : `${baseUrl}${sep}pagination.count=200`

    const res = await fetchVendorJson(url, { method: "GET", headers })
    if (!res.ok) return res

    const body = res.data as { data?: Record<string, unknown> }
    const pageItems = body.data?.[listKey]
    if (Array.isArray(pageItems)) items.push(...pageItems)

    const pagination = body.data?.pagination as { next?: string | null } | undefined
    cursor = pagination?.next ?? null
    if (!cursor) break
  }

  return {
    ok: true,
    status: 200,
    data: { data: { [listKey]: items, pagination: { totalEntries: items.length } } },
  }
}
