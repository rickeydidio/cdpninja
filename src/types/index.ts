// ── App-level types ──

export type AppMode = "segment" | "hightouch"

export type NavSection =
  | "event-forwarding"
  | "contracts"    // future: Hightouch contracts
  | "protocols"    // future: Segment protocols

// ── Credential types ──

/** Cookie-based credentials for Hightouch GraphQL (Event Forwarding) */
export interface HightouchCookieCredentials {
  htCookie: string        // ht_x cookie value
  htjsUserId: string      // htjs_user_id cookie value
  workspaceId: string     // dynamic per client
}

/** API-key credential for Hightouch REST API (Contracts) */
export interface HightouchApiKeyCredentials {
  apiKey: string          // Hightouch REST API key (Bearer token)
}

/** Combined Hightouch credentials — GraphQL uses cookies, REST uses API key */
export interface HightouchCredentials {
  htCookie: string        // ht_x cookie value
  htjsUserId: string      // htjs_user_id cookie value
  workspaceId: string     // dynamic per client
  apiKey: string          // Hightouch REST API key (Bearer token)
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

// ── Contract types ──

export type ContractEventType = "track" | "page" | "identify" | "screen" | "group"

export type ViolationAction = "ALLOW_EVENT" | "BLOCK_EVENT" | "SAMPLE_EVENT"

export type SchemaPropertyType = "string" | "number" | "integer" | "boolean" | "array" | "object" | "enum"

/** A single property in the event schema (UI-friendly representation) */
export interface ContractPropertyDef {
  id: string
  name: string
  type: SchemaPropertyType
  required: boolean
  nullable: boolean         // whether to allow null values (JSON Schema type array)
  description: string
  enumValues: string        // comma-separated enum values
  pattern: string           // regex pattern (string type)
  minLength?: number        // string min length
  maxLength?: number        // string max length
  minimum?: number          // number/integer min
  maximum?: number          // number/integer max
}

/** A contract event as returned by the Hightouch API */
export interface ContractEvent {
  type: ContractEventType
  name: string
  slug: string
  version: string
  schema: {
    type: "object"
    required?: string[]
    properties: Record<string, Record<string, unknown>>
    additionalProperties?: boolean
    description?: string
  }
  onSchemaViolation: ViolationAction
  onUndeclaredFields: ViolationAction
}

/** An event source reference within a contract */
export interface ContractEventSource {
  id: string
  name: string
}

/** The full contract object from the Hightouch API */
export interface Contract {
  id: string
  name: string
  slug: string
  workspaceId: number
  events: ContractEvent[]
  onUndeclaredSchema: ViolationAction
  eventSources: ContractEventSource[]
  createdAt: string
  updatedAt: string
}

/** UI-friendly event definition for the form */
export interface ContractEventDef {
  id: string
  type: ContractEventType
  name: string
  version: string
  description: string
  onSchemaViolation: ViolationAction
  onUndeclaredFields: ViolationAction
  additionalProperties: boolean  // JSON Schema additionalProperties
  properties: ContractPropertyDef[]
}

/** Form data for creating/updating a contract */
export interface ContractFormData {
  name: string
  onUndeclaredSchema: ViolationAction
  eventSourceIds: string
  events: ContractEventDef[]
}

/** Result tracking for contract API operations */
export interface ContractResult {
  contractId?: string
  status: "idle" | "loading" | "success" | "error"
  error?: string
}

// ── Segment Tracking Plan types ──

export type TrackingPlanRuleType = "TRACK" | "IDENTIFY" | "GROUP" | "PAGE" | "SCREEN"

/** A tracking plan rule as returned by the Segment API */
export interface TrackingPlanRule {
  key: string
  type: TrackingPlanRuleType
  version: number
  jsonSchema: Record<string, unknown>
}

/** The full tracking plan object from the Segment API */
export interface TrackingPlan {
  id: string
  name: string
  slug: string
  description: string
  type: string
  createdAt: string
  updatedAt: string
}

/** UI-friendly rule definition for the form */
export interface TrackingPlanRuleDef {
  id: string
  key: string             // event name (for TRACK) or label (for IDENTIFY etc.)
  type: TrackingPlanRuleType
  version: number
  description: string
  properties: ContractPropertyDef[]  // reuse same property shape
}

/** Form data for creating/updating a tracking plan */
export interface TrackingPlanFormData {
  name: string
  description: string
  rules: TrackingPlanRuleDef[]
}

/** Result tracking for tracking plan API operations */
export interface TrackingPlanResult {
  trackingPlanId?: string
  status: "idle" | "loading" | "success" | "error"
  error?: string
}
