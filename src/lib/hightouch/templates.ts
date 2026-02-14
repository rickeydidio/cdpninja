import type { MappingField } from "@/types"

/**
 * Default event mapping fields for a Page sync.
 * Users can customize these per sync.
 */
export const defaultPageEventMappings: MappingField[] = [
  { id: "1", from: "context.page.url", to: "page_url", type: "standard" },
  { id: "2", from: "context.page.path", to: "page_path", type: "standard" },
  { id: "3", from: "context.page.title", to: "page_title", type: "standard" },
  { id: "4", from: "context.page.referrer", to: "page_referrer", type: "standard" },
  { id: "5", from: "name", to: "page_name", type: "standard" },
]

/**
 * Default event mapping fields for a Track sync.
 */
export const defaultTrackEventMappings: MappingField[] = [
  { id: "1", from: "event", to: "event_name", type: "standard" },
  { id: "2", from: "context.page.url", to: "page_url", type: "context" },
  { id: "3", from: "context.page.path", to: "page_path", type: "context" },
]

/**
 * Default identify trait mappings.
 * These are fully customizable per sync.
 */
export const defaultIdentifyMappings: MappingField[] = [
  { id: "1", from: "traits.email", to: "email", type: "trait" },
  { id: "2", from: "traits.name", to: "name", type: "trait" },
  { id: "3", from: "traits.firstName", to: "first_name", type: "trait" },
  { id: "4", from: "traits.lastName", to: "last_name", type: "trait" },
]

/**
 * Convert mapping fields to Hightouch configuration format.
 */
export function mappingsToConfig(fields: MappingField[]): Record<string, string>[] {
  return fields.map((f) => ({
    from: f.from,
    to: f.to,
  }))
}
