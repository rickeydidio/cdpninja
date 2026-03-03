import Papa from "papaparse"
import type { TrackingPlanRuleDef, TrackingPlanRuleType, ContractPropertyDef, SchemaPropertyType } from "@/types"
import { createEmptyProperty } from "@/lib/segment/tracking-plans"

interface TrackingPlanCsvRow {
  rule_key: string
  rule_type: string
  version: string
  rule_description: string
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

const VALID_RULE_TYPES: TrackingPlanRuleType[] = ["TRACK", "IDENTIFY", "GROUP", "PAGE", "SCREEN"]
const VALID_PROPERTY_TYPES: SchemaPropertyType[] = ["string", "number", "integer", "boolean", "array", "object", "enum"]

export function parseTrackingPlanCsv(file: File): Promise<TrackingPlanRuleDef[]> {
  return new Promise((resolve, reject) => {
    Papa.parse<TrackingPlanCsvRow>(file, {
      header: true,
      skipEmptyLines: true,
      complete(results) {
        if (results.errors.length > 0) {
          reject(new Error(results.errors.map((e) => e.message).join(", ")))
          return
        }
        try {
          const rules = rowsToRules(results.data)
          resolve(rules)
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

function rowsToRules(rows: TrackingPlanCsvRow[]): TrackingPlanRuleDef[] {
  const ruleMap = new Map<string, { rule: Partial<TrackingPlanRuleDef>; props: ContractPropertyDef[] }>()

  for (const row of rows) {
    const ruleKey = row.rule_key?.trim() || ""
    if (!ruleKey) continue

    const ruleType = VALID_RULE_TYPES.includes(row.rule_type?.trim().toUpperCase() as TrackingPlanRuleType)
      ? (row.rule_type.trim().toUpperCase() as TrackingPlanRuleType)
      : "TRACK"
    const key = `${ruleKey}::${ruleType}`

    if (!ruleMap.has(key)) {
      ruleMap.set(key, {
        rule: {
          key: ruleKey,
          type: ruleType,
          version: row.version?.trim() ? Number(row.version) : 1,
          description: row.rule_description?.trim() || "",
        },
        props: [],
      })
    }

    const propName = row.property_name?.trim() || ""
    if (propName) {
      const entry = ruleMap.get(key)!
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

  const rules: TrackingPlanRuleDef[] = []
  let ruleIndex = 0
  for (const { rule, props } of ruleMap.values()) {
    rules.push({
      id: `rule-${Date.now()}-${ruleIndex}`,
      key: rule.key!,
      type: rule.type!,
      version: rule.version!,
      description: rule.description!,
      properties: props.length > 0 ? props : [createEmptyProperty(0)],
    })
    ruleIndex++
  }

  return rules
}

export function generateTrackingPlanCsvTemplate(): string {
  const headers = [
    "rule_key",
    "rule_type",
    "version",
    "rule_description",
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
      "TRACK",
      "1",
      "Fires when checkout is completed",
      "order_id",
      "string",
      "true",
      "false",
      "Unique order identifier",
      "",
      "",
      "",
      "",
      "",
      "",
    ],
    [
      "Order Completed",
      "TRACK",
      "",
      "",
      "revenue",
      "number",
      "true",
      "false",
      "Total revenue",
      "",
      "",
      "",
      "0",
      "",
      "",
    ],
    [
      "User Traits",
      "IDENTIFY",
      "1",
      "Core user traits",
      "email",
      "string",
      "true",
      "false",
      "User email",
      "^[a-zA-Z0-9._%+\\-]+@[a-zA-Z0-9.\\-]+\\.[a-zA-Z]{2,}$",
      "",
      "",
      "",
      "",
      "",
    ],
    [
      "User Traits",
      "IDENTIFY",
      "",
      "",
      "plan",
      "enum",
      "false",
      "false",
      "Subscription plan",
      "",
      "",
      "",
      "",
      "",
      "free, pro, enterprise",
    ],
  ]

  return Papa.unparse({
    fields: headers,
    data: exampleRows,
  })
}

export function exportTrackingPlanRulesToCsv(rules: TrackingPlanRuleDef[]): string {
  const rows: Record<string, string>[] = []

  for (const rule of rules) {
    if (!(rule.key ?? "").trim()) continue

    const namedProps = rule.properties.filter((p) => (p.name ?? "").trim())

    if (namedProps.length === 0) {
      rows.push({
        rule_key: rule.key,
        rule_type: rule.type,
        version: String(rule.version),
        rule_description: rule.description,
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
          rule_key: rule.key,
          rule_type: rule.type,
          version: i === 0 ? String(rule.version) : "",
          rule_description: i === 0 ? rule.description : "",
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
