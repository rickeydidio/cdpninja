import Papa from "papaparse"
import type { ContractEventDef, ContractPropertyDef, ContractEventType, ViolationAction, SchemaPropertyType } from "@/types"
import { createEmptyProperty } from "@/lib/hightouch/contracts"

/**
 * CSV row for a single property within a contract event.
 * One row per property; event fields are repeated for grouping.
 */
interface ContractCsvRow {
  event_name: string
  event_type: string
  version: string
  event_description: string
  on_schema_violation: string
  on_undeclared_fields: string
  additional_properties: string
  property_name: string
  property_type: string
  required: string
  nullable: string
  property_description: string
  pattern: string
  min_length: string
  max_length: string
  minimum: string
  maximum: string
  enum_values: string
}

const VALID_EVENT_TYPES: ContractEventType[] = ["track", "page", "identify", "screen", "group"]
const VALID_VIOLATION_ACTIONS: ViolationAction[] = ["ALLOW_EVENT", "BLOCK_EVENT", "SAMPLE_EVENT"]
const VALID_PROPERTY_TYPES: SchemaPropertyType[] = ["string", "number", "integer", "boolean", "array", "object", "enum"]

/**
 * Parse a CSV file into ContractEventDef objects.
 */
export function parseContractCsv(file: File): Promise<ContractEventDef[]> {
  return new Promise((resolve, reject) => {
    Papa.parse<ContractCsvRow>(file, {
      header: true,
      skipEmptyLines: true,
      complete(results) {
        if (results.errors.length > 0) {
          reject(new Error(results.errors.map((e) => e.message).join(", ")))
          return
        }
        try {
          const events = rowsToEvents(results.data)
          resolve(events)
        } catch (err) {
          reject(err)
        }
      },
      error(err) {
        reject(err)
      },
    })
  })
}

/**
 * Group CSV rows into events. Rows sharing the same event_name + event_type form one event.
 */
function rowsToEvents(rows: ContractCsvRow[]): ContractEventDef[] {
  const eventMap = new Map<string, { event: Partial<ContractEventDef>; props: ContractPropertyDef[] }>()

  for (const row of rows) {
    const eventName = row.event_name?.trim() || ""
    if (!eventName) continue

    const eventType = VALID_EVENT_TYPES.includes(row.event_type?.trim().toLowerCase() as ContractEventType)
      ? (row.event_type.trim().toLowerCase() as ContractEventType)
      : "track"
    const key = `${eventName}::${eventType}`

    if (!eventMap.has(key)) {
      eventMap.set(key, {
        event: {
          type: eventType,
          name: eventName,
          version: row.version?.trim() || "default",
          description: row.event_description?.trim() || "",
          onSchemaViolation: VALID_VIOLATION_ACTIONS.includes(row.on_schema_violation?.trim() as ViolationAction)
            ? (row.on_schema_violation.trim() as ViolationAction)
            : "ALLOW_EVENT",
          onUndeclaredFields: VALID_VIOLATION_ACTIONS.includes(row.on_undeclared_fields?.trim() as ViolationAction)
            ? (row.on_undeclared_fields.trim() as ViolationAction)
            : "ALLOW_EVENT",
          additionalProperties: row.additional_properties?.trim().toLowerCase() !== "false",
        },
        props: [],
      })
    }

    // Add property if property_name is provided
    const propName = row.property_name?.trim() || ""
    if (propName) {
      const entry = eventMap.get(key)!
      const propType = VALID_PROPERTY_TYPES.includes(row.property_type?.trim().toLowerCase() as SchemaPropertyType)
        ? (row.property_type.trim().toLowerCase() as SchemaPropertyType)
        : "string"

      entry.props.push({
        id: `prop-${Date.now()}-${entry.props.length}`,
        name: propName,
        type: propType,
        required: row.required?.trim().toLowerCase() === "true",
        nullable: row.nullable?.trim().toLowerCase() === "true",
        description: row.property_description?.trim() || "",
        pattern: row.pattern?.trim() || "",
        enumValues: row.enum_values?.trim() || "",
        minLength: row.min_length?.trim() ? Number(row.min_length) : undefined,
        maxLength: row.max_length?.trim() ? Number(row.max_length) : undefined,
        minimum: row.minimum?.trim() ? Number(row.minimum) : undefined,
        maximum: row.maximum?.trim() ? Number(row.maximum) : undefined,
      })
    }
  }

  // Convert map to array of ContractEventDef
  const events: ContractEventDef[] = []
  let eventIndex = 0
  for (const { event, props } of eventMap.values()) {
    events.push({
      id: `event-${Date.now()}-${eventIndex}`,
      type: event.type!,
      name: event.name!,
      version: event.version!,
      description: event.description!,
      onSchemaViolation: event.onSchemaViolation!,
      onUndeclaredFields: event.onUndeclaredFields!,
      additionalProperties: event.additionalProperties!,
      properties: props.length > 0 ? props : [createEmptyProperty(0)],
    })
    eventIndex++
  }

  return events
}

/**
 * Generate a CSV template for contract events.
 */
export function generateContractCsvTemplate(): string {
  const headers = [
    "event_name",
    "event_type",
    "version",
    "event_description",
    "on_schema_violation",
    "on_undeclared_fields",
    "additional_properties",
    "property_name",
    "property_type",
    "required",
    "nullable",
    "property_description",
    "pattern",
    "min_length",
    "max_length",
    "minimum",
    "maximum",
    "enum_values",
  ]

  const exampleRows = [
    [
      "Order Completed",
      "track",
      "default",
      "Fires when a user completes checkout",
      "BLOCK_EVENT",
      "ALLOW_EVENT",
      "true",
      "order_id",
      "string",
      "true",
      "false",
      "Unique order identifier",
      "^[A-Z0-9]+$",
      "",
      "",
      "",
      "",
      "",
    ],
    [
      "Order Completed",
      "track",
      "",
      "",
      "",
      "",
      "",
      "total",
      "number",
      "true",
      "false",
      "Order total in cents",
      "",
      "",
      "",
      "0",
      "",
      "",
    ],
    [
      "Order Completed",
      "track",
      "",
      "",
      "",
      "",
      "",
      "status",
      "enum",
      "false",
      "true",
      "Order status",
      "",
      "",
      "",
      "",
      "",
      "completed, pending, refunded",
    ],
    [
      "User Identified",
      "identify",
      "default",
      "User identification event",
      "ALLOW_EVENT",
      "ALLOW_EVENT",
      "false",
      "email",
      "string",
      "true",
      "false",
      "User email address",
      "^[a-zA-Z0-9._%+\\-]+@[a-zA-Z0-9.\\-]+\\.[a-zA-Z]{2,}$",
      "",
      "",
      "",
      "",
      "",
    ],
  ]

  return Papa.unparse({
    fields: headers,
    data: exampleRows,
  })
}

/**
 * Export contract events to CSV.
 */
export function exportContractEventsToCsv(events: ContractEventDef[]): string {
  const rows: Record<string, string>[] = []

  for (const event of events) {
    if (!(event.name ?? "").trim()) continue

    const namedProps = event.properties.filter((p) => (p.name ?? "").trim())

    if (namedProps.length === 0) {
      // Event with no properties: one row with empty property fields
      rows.push({
        event_name: event.name,
        event_type: event.type,
        version: event.version,
        event_description: event.description,
        on_schema_violation: event.onSchemaViolation,
        on_undeclared_fields: event.onUndeclaredFields,
        additional_properties: String(event.additionalProperties),
        property_name: "",
        property_type: "",
        required: "",
        nullable: "",
        property_description: "",
        pattern: "",
        min_length: "",
        max_length: "",
        minimum: "",
        maximum: "",
        enum_values: "",
      })
    } else {
      for (let i = 0; i < namedProps.length; i++) {
        const prop = namedProps[i]
        rows.push({
          event_name: event.name,
          event_type: event.type,
          // Only include event-level fields on the first row for readability
          version: i === 0 ? event.version : "",
          event_description: i === 0 ? event.description : "",
          on_schema_violation: i === 0 ? event.onSchemaViolation : "",
          on_undeclared_fields: i === 0 ? event.onUndeclaredFields : "",
          additional_properties: i === 0 ? String(event.additionalProperties) : "",
          property_name: prop.name,
          property_type: prop.type,
          required: String(prop.required),
          nullable: String(prop.nullable),
          property_description: prop.description,
          pattern: prop.pattern,
          min_length: prop.minLength != null ? String(prop.minLength) : "",
          max_length: prop.maxLength != null ? String(prop.maxLength) : "",
          minimum: prop.minimum != null ? String(prop.minimum) : "",
          maximum: prop.maximum != null ? String(prop.maximum) : "",
          enum_values: prop.enumValues,
        })
      }
    }
  }

  return Papa.unparse(rows)
}
