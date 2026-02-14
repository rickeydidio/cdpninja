import type { SyncConfig, HightouchCredentials } from "@/types"
import { generateUniqueSlug } from "./slug"
import { mappingsToConfig } from "./templates"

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
