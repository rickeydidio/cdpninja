import type {
  SegmentCredentials,
  TrackingPlan,
  TrackingPlanRule,
  TrackingPlanRuleDef,
  TrackingPlanRuleType,
  TrackingPlanFormData,
  ContractPropertyDef,
  SchemaPropertyType,
} from "@/types"

// ── Schema conversion: UI form → Segment API payload ──

/**
 * Convert a UI property definition to a JSON Schema property object.
 * Identical logic to the contracts version.
 */
function propertyDefToSchema(prop: ContractPropertyDef): Record<string, unknown> {
  const desc = (prop.description ?? "").trim()
  if (prop.type === "enum") {
    const values = (prop.enumValues ?? "")
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean)
    const schema: Record<string, unknown> = {
      type: prop.nullable ? ["string", "null"] : "string",
      enum: prop.nullable
        ? (values.length > 0 ? [...values, null] : [null])
        : (values.length > 0 ? values : []),
    }
    if (desc) schema.description = desc
    return schema
  }

  const schema: Record<string, unknown> = {
    type: prop.nullable ? [prop.type, "null"] : prop.type,
  }

  if (desc) schema.description = desc

  if (prop.type === "string") {
    const pat = (prop.pattern ?? "").trim()
    if (pat) schema.pattern = pat
    if (prop.minLength != null && prop.minLength > 0) schema.minLength = prop.minLength
    if (prop.maxLength != null && prop.maxLength > 0) schema.maxLength = prop.maxLength
  }

  if (prop.type === "number" || prop.type === "integer") {
    if (prop.minimum != null) schema.minimum = prop.minimum
    if (prop.maximum != null) schema.maximum = prop.maximum
  }

  return schema
}

/**
 * Convert a UI rule definition to a Segment API rule payload.
 * TRACK/PAGE/SCREEN: properties go under jsonSchema.properties.properties
 * IDENTIFY/GROUP: properties go under jsonSchema.properties.traits
 */
function ruleDefToPayload(rule: TrackingPlanRuleDef): TrackingPlanRule {
  const requiredFields = rule.properties
    .filter((p) => p.required && (p.name ?? "").trim())
    .map((p) => (p.name ?? "").trim())

  const schemaProperties: Record<string, Record<string, unknown>> = {}
  for (const prop of rule.properties) {
    const pName = (prop.name ?? "").trim()
    if (!pName) continue
    schemaProperties[pName] = propertyDefToSchema(prop)
  }

  // Determine which wrapper key to use based on rule type
  const isTraitBased = rule.type === "IDENTIFY" || rule.type === "GROUP"
  const wrapperKey = isTraitBased ? "traits" : "properties"

  const innerSchema: Record<string, unknown> = {
    type: "object",
    properties: schemaProperties,
  }
  if (requiredFields.length > 0) {
    innerSchema.required = requiredFields
  }

  return {
    key: rule.key,
    type: rule.type,
    version: rule.version,
    jsonSchema: {
      $schema: "http://json-schema.org/draft-07/schema#",
      type: "object",
      properties: {
        [wrapperKey]: innerSchema,
      },
      ...(rule.description ? { description: rule.description } : {}),
    },
  }
}

/**
 * Convert form data to a Segment API create payload.
 */
export function formDataToCreatePayload(form: TrackingPlanFormData) {
  return {
    name: form.name,
    type: "LIVE",
    ...(form.description ? { description: form.description } : {}),
  }
}

/**
 * Convert form rules to a Segment API rules payload.
 */
export function rulesToPayload(rules: TrackingPlanRuleDef[]) {
  return {
    rules: rules
      .filter((r) => (r.key ?? "").trim())
      .map(ruleDefToPayload),
  }
}

// ── Schema conversion: Segment API → UI form ──

function schemaToPropertyDef(
  name: string,
  schema: Record<string, unknown>,
  isRequired: boolean,
  index: number
): ContractPropertyDef {
  const isEnum = Array.isArray(schema.enum)

  let nullable = false
  let resolvedType: SchemaPropertyType = "string"

  if (isEnum) {
    resolvedType = "enum"
    nullable = Array.isArray(schema.enum) && schema.enum.includes(null)
  } else if (Array.isArray(schema.type)) {
    nullable = schema.type.includes("null")
    resolvedType = (schema.type.find((t: string) => t !== "null") as SchemaPropertyType) || "string"
  } else {
    resolvedType = (schema.type as SchemaPropertyType) || "string"
  }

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
 * Convert a Segment API rule to a UI-friendly rule definition.
 * Extracts properties from the correct wrapper (properties or traits).
 */
export function ruleToFormDef(rule: TrackingPlanRule, index: number): TrackingPlanRuleDef {
  const jsonSchema = rule.jsonSchema as Record<string, unknown>
  const topProperties = (jsonSchema.properties || {}) as Record<string, Record<string, unknown>>

  // Determine the wrapper based on rule type
  const isTraitBased = rule.type === "IDENTIFY" || rule.type === "GROUP"
  const wrapperKey = isTraitBased ? "traits" : "properties"
  const wrapper = topProperties[wrapperKey] || {}

  const innerProperties = (wrapper.properties || {}) as Record<string, Record<string, unknown>>
  const requiredSet = new Set(
    Array.isArray(wrapper.required) ? (wrapper.required as string[]) : []
  )

  const properties = Object.entries(innerProperties).map(([name, schema], i) =>
    schemaToPropertyDef(name, schema, requiredSet.has(name), i)
  )

  return {
    id: `rule-${Date.now()}-${index}`,
    key: rule.key,
    type: rule.type,
    version: rule.version,
    description: (jsonSchema.description as string) || "",
    properties: properties.length > 0 ? properties : [createEmptyProperty(0)],
  }
}

// ── API client functions ──

/** Read the cache diagnostics headers set by the proxy. */
function cacheInfo(response: Response): { cached: boolean; cachedAt: number } {
  const cachedAt = Number(response.headers.get("x-cdpninja-cached-at")) || Date.now()
  return { cached: response.headers.get("x-cdpninja-cache") === "HIT", cachedAt }
}

/** Get one tracking plan. Pass fresh to bypass the server cache. */
export async function getTrackingPlan(
  trackingPlanId: string,
  credentials: SegmentCredentials,
  opts: { fresh?: boolean } = {}
): Promise<{ success: boolean; trackingPlan?: TrackingPlan; error?: string }> {
  try {
    const qs = opts.fresh ? "?fresh=1" : ""
    const response = await fetch(`/api/segment/tracking-plans/${trackingPlanId}${qs}`, {
      cache: "no-store",
      method: "GET",
      headers: { "x-segment-token": credentials.apiToken },
    })
    if (!response.ok) {
      const text = await response.text()
      return { success: false, error: `HTTP ${response.status}: ${text}` }
    }
    const data = await response.json()
    const trackingPlan = data.data?.trackingPlan ?? data.trackingPlan ?? data.data ?? data
    return { success: true, trackingPlan }
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : "Unknown error" }
  }
}

/** List all tracking plans in the workspace. */
export async function listTrackingPlans(
  credentials: SegmentCredentials,
  opts: { fresh?: boolean } = {}
): Promise<{
  success: boolean
  trackingPlans?: TrackingPlan[]
  cached?: boolean
  cachedAt?: number
  error?: string
}> {
  try {
    const response = await fetch(`/api/segment/tracking-plans${opts.fresh ? "?fresh=1" : ""}`, {
      cache: "no-store",
      method: "GET",
      headers: { "x-segment-token": credentials.apiToken },
    })

    if (!response.ok) {
      const text = await response.text()
      return { success: false, error: `HTTP ${response.status}: ${text}` }
    }

    const data = await response.json()
    const trackingPlans = data.data?.trackingPlans || data.trackingPlans || []
    return { success: true, trackingPlans, ...cacheInfo(response) }
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : "Unknown error" }
  }
}

/** Get rules for a tracking plan. */
export async function listRules(
  trackingPlanId: string,
  credentials: SegmentCredentials,
  opts: { fresh?: boolean } = {}
): Promise<{
  success: boolean
  rules?: TrackingPlanRule[]
  cached?: boolean
  cachedAt?: number
  error?: string
}> {
  try {
    const qs = opts.fresh ? "?fresh=1" : ""
    const response = await fetch(`/api/segment/tracking-plans/${trackingPlanId}/rules${qs}`, {
      cache: "no-store",
      method: "GET",
      headers: { "x-segment-token": credentials.apiToken },
    })

    if (!response.ok) {
      const text = await response.text()
      return { success: false, error: `HTTP ${response.status}: ${text}` }
    }

    const data = await response.json()
    const rules = data.data?.rules || data.rules || []
    return { success: true, rules, ...cacheInfo(response) }
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : "Unknown error" }
  }
}

/** Create a new tracking plan. */
export async function createTrackingPlan(
  form: TrackingPlanFormData,
  credentials: SegmentCredentials
): Promise<{ success: boolean; trackingPlan?: TrackingPlan; error?: string }> {
  try {
    const createPayload = formDataToCreatePayload(form)

    const response = await fetch("/api/segment/tracking-plans", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ payload: createPayload, apiToken: credentials.apiToken }),
    })

    if (!response.ok) {
      let errorDetail: string
      try {
        const errData = await response.json()
        // Segment API returns errors in various shapes
        const errors = errData.errors ?? errData.error
        errorDetail = typeof errors === "string"
          ? errors
          : JSON.stringify(errors ?? errData, null, 2)
      } catch {
        errorDetail = await response.text().catch(() => "Unknown error")
      }
      return { success: false, error: `HTTP ${response.status}: ${errorDetail}` }
    }

    const data = await response.json()
    const trackingPlan = data.data?.trackingPlan || data.trackingPlan || data

    // Now add rules if there are any
    if (trackingPlan?.id && form.rules.some((r) => (r.key ?? "").trim())) {
      const rulesPayload = rulesToPayload(form.rules)
      const rulesRes = await fetch(`/api/segment/tracking-plans/${trackingPlan.id}/rules`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payload: rulesPayload, apiToken: credentials.apiToken }),
      })

      if (!rulesRes.ok) {
        const text = await rulesRes.text()
        return { success: false, error: `Created plan but failed to add rules: ${text}` }
      }
    }

    return { success: true, trackingPlan }
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : "Unknown error" }
  }
}

/** Update a tracking plan's metadata and replace its rules. */
export async function updateTrackingPlan(
  trackingPlanId: string,
  form: TrackingPlanFormData,
  credentials: SegmentCredentials
): Promise<{ success: boolean; error?: string }> {
  try {
    // Update metadata
    const metaPayload = {
      name: form.name,
      ...(form.description ? { description: form.description } : {}),
    }

    const metaRes = await fetch(`/api/segment/tracking-plans/${trackingPlanId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ payload: metaPayload, apiToken: credentials.apiToken }),
    })

    if (!metaRes.ok) {
      const text = await metaRes.text()
      return { success: false, error: `HTTP ${metaRes.status}: ${text}` }
    }

    // Replace rules
    if (form.rules.some((r) => (r.key ?? "").trim())) {
      const rulesPayload = rulesToPayload(form.rules)
      const rulesRes = await fetch(`/api/segment/tracking-plans/${trackingPlanId}/rules`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ payload: rulesPayload, apiToken: credentials.apiToken }),
      })

      if (!rulesRes.ok) {
        const text = await rulesRes.text()
        return { success: false, error: `Updated plan but failed to update rules: ${text}` }
      }
    }

    return { success: true }
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : "Unknown error" }
  }
}

// ── Helpers ──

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

export function createEmptyRule(): TrackingPlanRuleDef {
  return {
    id: `rule-${Date.now()}`,
    key: "",
    type: "TRACK",
    version: 1,
    description: "",
    properties: Array.from({ length: 5 }, (_, i) => createEmptyProperty(i)),
  }
}

export function createDefaultFormData(): TrackingPlanFormData {
  return {
    name: "",
    description: "",
    rules: [createEmptyRule()],
  }
}
