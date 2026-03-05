import type { SyncConfig, HightouchCredentials, MappingField } from "@/types"
import { generateUniqueSlug } from "./slug"
import { mappingsToConfig } from "./templates"

// ── Fetch an existing sync ──

const GET_SYNC_QUERY = `
  query GetEventForwardingSync($id: ID!) {
    node(id: $id) {
      ... on EventForwardingSync {
        id
        name
        slug
        enabled
        eventSource { id name }
        destination { id name }
        configuration
      }
    }
  }
`

/** Shape of a fetched sync from the GraphQL API */
export interface FetchedSync {
  id: string
  name: string
  slug: string
  enabled: boolean
  eventSource: { id: string; name: string }
  destination: { id: string; name: string }
  configuration: {
    type: string
    filters?: Array<{ field: string; operator: string; value: string }>
    trackFilters?: Array<{ field: string; operator: string; value: string }>
    identifyFilters?: Array<{ field: string; operator: string; value: string }>
    amplitudeEventName?: string
    eventMappings?: Array<{ from: string; to: string }>
    identifyMappings?: Array<{ from: string; to: string }>
  }
}

export async function getSync(
  syncId: string,
  credentials: HightouchCredentials
): Promise<{ success: boolean; sync?: FetchedSync; error?: string }> {
  try {
    const response = await fetch("/api/hightouch/graphql", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query: GET_SYNC_QUERY,
        variables: { id: syncId },
        credentials,
      }),
    })

    if (!response.ok) {
      const text = await response.text()
      return { success: false, error: `HTTP ${response.status}: ${text}` }
    }

    const data = await response.json()

    if (data.errors?.length) {
      return { success: false, error: data.errors.map((e: { message: string }) => e.message).join(", ") }
    }

    const node = data.data?.node
    if (!node) {
      return { success: false, error: "Sync not found" }
    }

    return { success: true, sync: node as FetchedSync }
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : "Unknown error" }
  }
}

/** Convert a fetched sync to a SyncConfig (for the form and CSV export). */
export function fetchedSyncToConfig(sync: FetchedSync): SyncConfig {
  const config = sync.configuration
  const syncType = config.type === "page" ? "page" : "track_identify"

  // Extract filter values — multiple filters are joined with " | " (OR)
  let pageFilterValue = ""
  let trackFilterValue = ""
  let identifyFilterValue = ""

  if (syncType === "page" && config.filters?.length) {
    pageFilterValue = config.filters.map((f) => f.value).join(" | ")
  }
  if (syncType === "track_identify") {
    if (config.trackFilters?.length) {
      trackFilterValue = config.trackFilters.map((f) => f.value).join(" | ")
    }
    if (config.identifyFilters?.length) {
      identifyFilterValue = config.identifyFilters.map((f) => f.value).join(" | ")
    }
  }

  const eventMappings: MappingField[] = (config.eventMappings ?? []).map((m, i) => ({
    id: `em-${i}`,
    from: m.from,
    to: m.to,
    type: m.from.startsWith("context.") ? "context" as const : "standard" as const,
  }))

  const identifyMappings: MappingField[] = (config.identifyMappings ?? []).map((m, i) => ({
    id: `im-${i}`,
    from: m.from,
    to: m.to,
    type: m.from.startsWith("traits.") ? "trait" as const : "standard" as const,
  }))

  return {
    id: sync.id,
    syncName: sync.name,
    syncType: syncType as "page" | "track_identify",
    eventSourceId: sync.eventSource.id,
    destinationId: sync.destination.id,
    pageFilterValue: syncType === "page" ? pageFilterValue : undefined,
    amplitudeEventName: syncType === "track_identify" ? config.amplitudeEventName : undefined,
    trackFilterValue: syncType === "track_identify" ? trackFilterValue : undefined,
    identifyFilterValue: syncType === "track_identify" ? identifyFilterValue : undefined,
    eventMappings,
    identifyMappings,
  }
}

// ── Update an existing sync ──

const UPDATE_SYNC_MUTATION = `
  mutation UpdateEventForwardingSync($input: UpdateEventForwardingSyncInput!) {
    updateEventForwardingSync(input: $input) {
      sync {
        id
        name
        slug
        enabled
      }
      userErrors {
        field
        message
      }
    }
  }
`

/** Parse filter values that may contain " | " (OR) back into filter objects. */
function parseFilterValues(
  value: string | undefined,
  field: string,
  operator = "equals"
): Array<{ field: string; operator: string; value: string }> {
  if (!value?.trim()) return []
  return value
    .split("|")
    .map((v) => v.trim())
    .filter(Boolean)
    .map((v) => ({ field, operator, value: v }))
}

export async function updateSync(
  syncId: string,
  config: SyncConfig,
  credentials: HightouchCredentials
): Promise<{ success: boolean; error?: string }> {
  const eventMappings = mappingsToConfig(config.eventMappings)
  const identifyMappings = mappingsToConfig(config.identifyMappings)

  let configuration: Record<string, unknown>
  if (config.syncType === "page") {
    configuration = {
      type: "page",
      filters: parseFilterValues(config.pageFilterValue, "name"),
      eventMappings,
      identifyMappings,
    }
  } else {
    configuration = {
      type: "track_identify",
      trackFilters: parseFilterValues(config.trackFilterValue, "event"),
      identifyFilters: parseFilterValues(config.identifyFilterValue, "type"),
      amplitudeEventName: config.amplitudeEventName || config.syncName,
      eventMappings,
      identifyMappings,
    }
  }

  const variables = {
    input: {
      id: syncId,
      name: config.syncName,
      configuration,
    },
  }

  try {
    const response = await fetch("/api/hightouch/graphql", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query: UPDATE_SYNC_MUTATION,
        variables,
        credentials,
      }),
    })

    if (!response.ok) {
      const text = await response.text()
      return { success: false, error: `HTTP ${response.status}: ${text}` }
    }

    const data = await response.json()

    if (data.errors?.length) {
      return { success: false, error: data.errors.map((e: { message: string }) => e.message).join(", ") }
    }

    const result = data.data?.updateEventForwardingSync
    if (result?.userErrors?.length) {
      return {
        success: false,
        error: result.userErrors.map((e: { message: string }) => e.message).join(", "),
      }
    }

    return { success: true }
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : "Unknown error" }
  }
}

/**
 * Build the GraphQL mutation payload for creating an event forwarding sync.
 */
export function buildCreateSyncMutation(config: SyncConfig) {
  const slug = generateUniqueSlug(config.syncName)

  // Build the configuration based on sync type
  const syncConfiguration = buildSyncConfiguration(config)

  const mutation = `
    mutation CreateEventForwardingSync($input: CreateEventForwardingSyncInput!) {
      createEventForwardingSync(input: $input) {
        sync {
          id
          name
          slug
          enabled
        }
        userErrors {
          field
          message
        }
      }
    }
  `

  const variables = {
    input: {
      name: config.syncName,
      slug,
      eventSourceId: config.eventSourceId,
      destinationId: config.destinationId,
      configuration: syncConfiguration,
      enabled: true,
    },
  }

  return { mutation, variables }
}

/**
 * Build the configuration object for the sync based on type.
 */
function buildSyncConfiguration(config: SyncConfig) {
  const eventMappings = mappingsToConfig(config.eventMappings)
  const identifyMappings = mappingsToConfig(config.identifyMappings)

  if (config.syncType === "page") {
    return {
      type: "page",
      filters: config.pageFilterValue
        ? [{ field: "name", operator: "equals", value: config.pageFilterValue }]
        : [],
      eventMappings,
      identifyMappings,
    }
  }

  // track_identify type
  return {
    type: "track_identify",
    trackFilters: config.trackFilterValue
      ? [{ field: "event", operator: "equals", value: config.trackFilterValue }]
      : [],
    identifyFilters: config.identifyFilterValue
      ? [{ field: "type", operator: "equals", value: config.identifyFilterValue }]
      : [],
    amplitudeEventName: config.amplitudeEventName || config.syncName,
    eventMappings,
    identifyMappings,
  }
}

/**
 * Execute the sync creation via the API proxy.
 */
export async function createSync(
  config: SyncConfig,
  credentials: HightouchCredentials
): Promise<{ success: boolean; syncId?: string; error?: string }> {
  const { mutation, variables } = buildCreateSyncMutation(config)

  try {
    const response = await fetch("/api/hightouch/graphql", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query: mutation,
        variables,
        credentials,
      }),
    })

    if (!response.ok) {
      const text = await response.text()
      return { success: false, error: `HTTP ${response.status}: ${text}` }
    }

    const data = await response.json()

    if (data.errors?.length) {
      return { success: false, error: data.errors.map((e: { message: string }) => e.message).join(", ") }
    }

    const result = data.data?.createEventForwardingSync
    if (result?.userErrors?.length) {
      return {
        success: false,
        error: result.userErrors.map((e: { message: string }) => e.message).join(", "),
      }
    }

    return {
      success: true,
      syncId: result?.sync?.id,
    }
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unknown error",
    }
  }
}

/**
 * Create multiple syncs with rate limiting.
 * Calls onProgress for each completed sync.
 */
export async function createSyncsBulk(
  configs: SyncConfig[],
  credentials: HightouchCredentials,
  onProgress: (syncId: string, result: { success: boolean; syncId?: string; error?: string }) => void,
  delayMs = 1200
): Promise<void> {
  for (let i = 0; i < configs.length; i++) {
    const config = configs[i]
    const result = await createSync(config, credentials)
    onProgress(config.id, result)

    // Rate limit: wait between requests (skip after last)
    if (i < configs.length - 1) {
      await new Promise((resolve) => setTimeout(resolve, delayMs))
    }
  }
}
