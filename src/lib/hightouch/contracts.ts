import type {
  Contract,
  ContractEventDef,
  ContractPropertyDef,
  ContractFormData,
} from "@/types"

// ── Schema conversion: UI form → Hightouch API payload ──

/**
 * Convert a UI-friendly property definition to a JSON Schema property object.
 */
function propertyDefToSchema(prop: ContractPropertyDef): Record<string, unknown> {
  const desc = (prop.description ?? "").trim()
  // Enum type: output { enum: [...] } without a type field
  if (prop.type === "enum") {
    const schema: Record<string, unknown> = {}
    if (desc) schema.description = desc
    const values = (prop.enumValues ?? "")
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean)
    // If nullable, include null as an enum value
    if (prop.nullable) {
      schema.enum = values.length > 0 ? [...values, null] : [null]
    } else {
      schema.enum = values.length > 0 ? values : []
    }
    return schema
  }

  // Nullable: output type as an array e.g. ["string", "null"]
  const schema: Record<string, unknown> = {
    type: prop.nullable ? [prop.type, "null"] : prop.type,
  }

  if (desc) {
    schema.description = desc
  }

  // String-specific validations
  if (prop.type === "string") {
    const pat = (prop.pattern ?? "").trim()
    if (pat) schema.pattern = pat
    if (prop.minLength != null && prop.minLength > 0) schema.minLength = prop.minLength
    if (prop.maxLength != null && prop.maxLength > 0) schema.maxLength = prop.maxLength
  }

  // Number/integer-specific validations
  if (prop.type === "number" || prop.type === "integer") {
    if (prop.minimum != null) schema.minimum = prop.minimum
    if (prop.maximum != null) schema.maximum = prop.maximum
  }

  return schema
}

/**
 * Convert a UI-friendly event definition to the API event payload format.
 */
function eventDefToPayload(event: ContractEventDef) {
  const requiredFields = event.properties
    .filter((p) => p.required && (p.name ?? "").trim())
    .map((p) => (p.name ?? "").trim())

  const properties: Record<string, Record<string, unknown>> = {}
  for (const prop of event.properties) {
    const pName = (prop.name ?? "").trim()
    if (!pName) continue
    properties[pName] = propertyDefToSchema(prop)
  }

  return {
    type: event.type,
    name: event.name,
    version: event.version || "default",
    schema: {
      type: "object" as const,
      ...(requiredFields.length > 0 ? { required: requiredFields } : {}),
      properties,
      additionalProperties: event.additionalProperties,
      description: event.description || "",
    },
    onSchemaViolation: event.onSchemaViolation,
    onUndeclaredFields: event.onUndeclaredFields,
  }
}

/**
 * Convert the full form data to the Hightouch API create/update payload.
 */
export function formDataToPayload(form: ContractFormData) {
  const events = form.events
    .filter((e) => (e.name ?? "").trim())
    .map(eventDefToPayload)

  const eventSourceIds = (form.eventSourceIds ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)

  return {
    name: form.name,
    events,
    onUndeclaredSchema: form.onUndeclaredSchema,
    ...(eventSourceIds.length > 0 ? { eventSourceIds } : {}),
  }
}

// ── Schema conversion: Hightouch API response → UI form ──

/**
 * Convert a JSON Schema property back to a UI-friendly property definition.
 */
function schemaToPropertyDef(
  name: string,
  schema: Record<string, unknown>,
  isRequired: boolean,
  index: number
): ContractPropertyDef {
  // Detect enum: if schema has enum but no type, treat as "enum" data type
  const isEnum = Array.isArray(schema.enum) && !schema.type

  // Detect nullable: type could be an array like ["string", "null"], or enum could include null
  let nullable = false
  let resolvedType: ContractPropertyDef["type"] = "string"

  if (isEnum) {
    resolvedType = "enum"
    // Check if null is in the enum values
    nullable = Array.isArray(schema.enum) && schema.enum.includes(null)
  } else if (Array.isArray(schema.type)) {
    // Type array like ["string", "null"]
    nullable = schema.type.includes("null")
    resolvedType = (schema.type.find((t: string) => t !== "null") as ContractPropertyDef["type"]) || "string"
  } else {
    resolvedType = (schema.type as ContractPropertyDef["type"]) || "string"
  }

  // For enum values, filter out null from the displayed list
  const enumValues = Array.isArray(schema.enum)
    ? schema.enum.filter((v: unknown) => v !== null).join(", ")
    : ""

  return {
    id: `prop-${Date.now()}-${index}`,
    name,
    type: resolvedType,
    required: isRequired,
    nullable,
    description: (schema.description as string) || "",
    enumValues,
    pattern: (schema.pattern as string) || "",
    minLength: schema.minLength as number | undefined,
    maxLength: schema.maxLength as number | undefined,
    minimum: schema.minimum as number | undefined,
    maximum: schema.maximum as number | undefined,
  }
}

/**
 * Convert a Hightouch API contract event to a UI-friendly event definition.
 */
export function contractEventToFormDef(
  event: Contract["events"][number],
  index: number
): ContractEventDef {
  const requiredSet = new Set(event.schema.required || [])
  const properties = Object.entries(event.schema.properties || {}).map(
    ([name, schema], i) =>
      schemaToPropertyDef(name, schema as Record<string, unknown>, requiredSet.has(name), i)
  )

  // Read additionalProperties from schema, default to true if not specified
  const additionalProperties = event.schema.additionalProperties !== false

  return {
    id: `event-${Date.now()}-${index}`,
    type: event.type || "track",
    name: event.name || "",
    version: event.version || "default",
    description: event.schema?.description || "",
    onSchemaViolation: event.onSchemaViolation || "ALLOW_EVENT",
    onUndeclaredFields: event.onUndeclaredFields || "ALLOW_EVENT",
    additionalProperties,
    properties,
  }
}

// ── API client functions ──

/** List all event contracts in the workspace. */
export async function listContracts(
  apiKey: string,
  opts: { fresh?: boolean } = {}
): Promise<{
  success: boolean
  contracts?: Contract[]
  cached?: boolean
  cachedAt?: number
  error?: string
}> {
  try {
    const response = await fetch(`/api/hightouch/contracts${opts.fresh ? "?fresh=1" : ""}`, {
      method: "GET",
      headers: { "x-ht-api-key": apiKey },
    })

    if (!response.ok) {
      const text = await response.text()
      return { success: false, error: `HTTP ${response.status}: ${text}` }
    }

    const data = await response.json()
    // The API may return { data: [...] } or an array directly
    const contracts = Array.isArray(data) ? data : data.data ?? []
    const cached = response.headers.get("x-cdpninja-cache") === "HIT"
    const cachedAt = Number(response.headers.get("x-cdpninja-cached-at")) || Date.now()
    return { success: true, contracts, cached, cachedAt }
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : "Unknown error" }
  }
}

/** Get a single contract by ID. */
export async function getContract(
  contractId: string,
  apiKey: string,
  opts: { fresh?: boolean } = {}
): Promise<{ success: boolean; contract?: Contract; error?: string }> {
  try {
    const qs = opts.fresh ? "?fresh=1" : ""
    const response = await fetch(`/api/hightouch/contracts/${contractId}${qs}`, {
      method: "GET",
      headers: { "x-ht-api-key": apiKey },
    })

    if (!response.ok) {
      const text = await response.text()
      return { success: false, error: `HTTP ${response.status}: ${text}` }
    }

    const body = await response.json()
    // The API may wrap the contract in { data: {...} }
    const contract = body?.data && !Array.isArray(body.data) && body.data.id ? body.data : body
    return { success: true, contract }
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : "Unknown error" }
  }
}

/** Create a new event contract. */
export async function createContract(
  form: ContractFormData,
  apiKey: string
): Promise<{ success: boolean; contract?: Contract; error?: string }> {
  try {
    const payload = formDataToPayload(form)

    const response = await fetch("/api/hightouch/contracts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ payload, apiKey }),
    })

    if (!response.ok) {
      const text = await response.text()
      return { success: false, error: `HTTP ${response.status}: ${text}` }
    }

    const contract = await response.json()
    return { success: true, contract }
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : "Unknown error" }
  }
}

/** Update an existing event contract. */
export async function updateContract(
  contractId: string,
  form: ContractFormData,
  apiKey: string
): Promise<{ success: boolean; contract?: Contract; error?: string }> {
  try {
    const payload = formDataToPayload(form)

    const response = await fetch(`/api/hightouch/contracts/${contractId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ payload, apiKey }),
    })

    if (!response.ok) {
      const text = await response.text()
      return { success: false, error: `HTTP ${response.status}: ${text}` }
    }

    const contract = await response.json()
    return { success: true, contract }
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : "Unknown error" }
  }
}

// ── Helpers ──

/** Create an empty property definition for the form. */
export function createEmptyProperty(index: number): ContractPropertyDef {
  return {
    id: `prop-${Date.now()}-${index}`,
    name: "",
    type: "string",
    required: false,
    nullable: false,
    description: "",
    enumValues: "",
    pattern: "",
  }
}

/** Create an empty event definition for the form. */
export function createEmptyEvent(): ContractEventDef {
  return {
    id: `event-${Date.now()}`,
    type: "track",
    name: "",
    version: "default",
    description: "",
    onSchemaViolation: "ALLOW_EVENT",
    onUndeclaredFields: "ALLOW_EVENT",
    additionalProperties: true,
    properties: Array.from({ length: 5 }, (_, i) => createEmptyProperty(i)),
  }
}

/** Create default form data for a new contract. */
export function createDefaultFormData(): ContractFormData {
  return {
    name: "",
    onUndeclaredSchema: "ALLOW_EVENT",
    eventSourceIds: "",
    events: [createEmptyEvent()],
  }
}
