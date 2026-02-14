// ── App-level types ──

export type AppMode = "segment" | "hightouch"

export type NavSection =
  | "event-forwarding"
  | "contracts"    // future: Hightouch contracts
  | "protocols"    // future: Segment protocols

// ── Credential types ──

export interface HightouchCredentials {
  htCookie: string        // ht_x cookie value
  htjsUserId: string      // htjs_user_id cookie value
  workspaceId: string     // dynamic per client
}

export interface SegmentCredentials {
  apiToken: string
  workspaceSlug: string
}

// ── Event Forwarding Sync types ──

export type SyncType = "page" | "track_identify"

export interface MappingField {
  id: string
  from: string    // source field path
  to: string      // destination field name
  type: "standard" | "context" | "trait"
}

export interface EventMapping {
  fields: MappingField[]
}

export interface IdentifyMapping {
  traits: MappingField[]
}

export interface SyncConfig {
  id: string
  syncName: string
  syncType: SyncType
  eventSourceId: string
  destinationId: string
  // Page sync fields
  pageFilterValue?: string
  // Track/Identify sync fields
  amplitudeEventName?: string
  trackFilterValue?: string
  identifyFilterValue?: string
  // Customizable mappings
  eventMappings: MappingField[]
  identifyMappings: MappingField[]
}

export interface SyncResult {
  syncId: string
  syncName: string
  status: "pending" | "creating" | "success" | "error"
  error?: string
  hightouchSyncId?: string
}

// ── CSV types ──

export interface CsvSyncRow {
  sync_name: string
  sync_type: SyncType
  event_source_id: string
  destination_id: string
  page_filter_value?: string
  amplitude_event_name?: string
  track_filter_value?: string
  identify_filter_value?: string
  event_mappings_json?: string    // JSON string of MappingField[]
  identify_mappings_json?: string // JSON string of MappingField[]
}

// ── GraphQL types ──

export interface GraphQLSyncPayload {
  name: string
  slug: string
  configuration: Record<string, unknown>
}
