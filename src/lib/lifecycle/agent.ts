import { anthropic } from "@ai-sdk/anthropic"
import { ToolLoopAgent, gateway, isStepCount, tool, type InferAgentUIMessage } from "ai"
import { z } from "zod"
import { normalizeName, type PlanEvent, type PlanSnapshot } from "./plan"
import {
  CHANNELS,
  LIFECYCLE_STAGES,
  type EventRecommendation,
  type PropertyRecommendation,
  type PropertyRef,
  type TopEvent,
  type UseCase,
} from "./types"

/**
 * Model routing:
 * - ANTHROPIC_API_KEY set: call Anthropic directly (e.g. the monthly API
 *   credits included with a Claude Max plan).
 * - Otherwise: Vercel AI Gateway, authenticated by OIDC on Vercel deployments
 *   or AI_GATEWAY_API_KEY locally. Usage and spend show in the Vercel dashboard.
 */
export const LIFECYCLE_PROVIDER: "anthropic" | "gateway" = process.env.ANTHROPIC_API_KEY ? "anthropic" : "gateway"
export const LIFECYCLE_MODEL =
  LIFECYCLE_PROVIDER === "anthropic"
    ? process.env.LIFECYCLE_MODEL || process.env.LIFECYCLE_AGENT_MODEL || "claude-sonnet-5-5"
    : process.env.LIFECYCLE_MODEL || process.env.LIFECYCLE_GATEWAY_MODEL || "anthropic/claude-sonnet-5.5"

/** True when some model credential is available (OIDC is automatic on Vercel) */
export const modelConfigured = () =>
  !!(process.env.ANTHROPIC_API_KEY || process.env.AI_GATEWAY_API_KEY || process.env.VERCEL)

const TOP_EVENT_COUNT = 5
const PROPS_PER_EVENT = 2
const NEW_EVENT_COUNT = 2
const MAX_USE_CASES_PER_STATUS = 5

const INSTRUCTIONS = `You are a senior lifecycle marketing strategist reviewing a customer data tracking plan.
Your recommendations must be grounded ONLY in the plan you can read with your tools. Never assume an event or property exists unless a tool shows it.

Work in this order:
1. Call getPlanOverview. Use getEventDetails if you need property types or descriptions.
2. Call selectTopEvents once with the ${TOP_EVENT_COUNT} existing events with the most lifecycle marketing value (triggers, conversion signals, intent signals, churn signals). Prefer track events; identify/page only if they are clearly the strongest.
3. For EACH of those top events, call recommendProperties once with exactly ${PROPS_PER_EVENT} "next best" properties the event does not already have. Pick the properties that unlock the most personalization or segmentation, follow the plan's existing naming convention (snake_case vs camelCase, Object Action event names), and give a realistic example value.
4. Call recommendEvent ${NEW_EVENT_COUNT} times with the ${NEW_EVENT_COUNT} "next best" NEW events the plan is missing (for example a checkout or onboarding step that would unlock an abandonment or activation journey). Give each 2 to 5 properties.
5. Call addUseCase for 3 to ${MAX_USE_CASES_PER_STATUS} use cases that work with the CURRENT plan, then 3 to ${MAX_USE_CASES_PER_STATUS} that become possible ONLY with your recommended additions. Each must list every event and property it needs; the tool decides whether it is ready or unlocked by checking the real plan, and rejects it if it needs anything that is neither in the plan nor recommended. Include audience logic, entry trigger, exit/conversion criteria, personalization tokens with fallbacks, and a KPI.
   Use checkReadiness first when you are unsure whether something exists.
6. Finish with a 2 to 3 sentence plain-text summary of the biggest opportunity. No markdown headings.

If a tool returns ok:false, fix the input and call it again. Use exact event and property names from the plan.`

type Recorded = {
  topEvents: TopEvent[]
  propertyRecs: PropertyRecommendation[]
  eventRecs: EventRecommendation[]
  useCases: UseCase[]
}

const fail = (error: string) => ({ ok: false as const, error })

const suggestedPropertySchema = z.object({
  name: z.string().min(1).max(80),
  type: z.enum(["string", "number", "integer", "boolean", "array", "object"]),
  reason: z.string().max(240).describe("One line on why this property matters for lifecycle marketing"),
  example: z.string().max(80).optional().describe("Realistic example value"),
})

export function createLifecycleAgent(plan: PlanSnapshot) {
  const state: Recorded = { topEvents: [], propertyRecs: [], eventRecs: [], useCases: [] }

  const byName = new Map<string, PlanEvent>()
  for (const e of plan.events) byName.set(normalizeName(e.name), e)
  const findEvent = (name: string) => byName.get(normalizeName(name))
  const hasProperty = (e: PlanEvent, prop: string) =>
    e.properties.some((p) => normalizeName(p.name) === normalizeName(prop))

  // Is this requirement satisfied by something the agent recommended in this run?
  const recommendedEvent = (name: string) =>
    state.eventRecs.find((r) => normalizeName(r.name) === normalizeName(name))
  const recommendedProperty = (ref: PropertyRef) => {
    const ev = normalizeName(ref.event)
    const pr = normalizeName(ref.property)
    const onExisting = state.propertyRecs.some(
      (r) => normalizeName(r.event) === ev && r.properties.some((p) => normalizeName(p.name) === pr)
    )
    const onNew = recommendedEvent(ref.event)?.properties.some((p) => normalizeName(p.name) === pr) ?? false
    return onExisting || onNew
  }

  function assess(events: string[], properties: PropertyRef[]) {
    const missing: string[] = []
    const unlockedBy: string[] = []
    for (const name of events) {
      if (findEvent(name)) continue
      if (recommendedEvent(name)) unlockedBy.push(`New event: ${name}`)
      else missing.push(`event "${name}"`)
    }
    for (const ref of properties) {
      const ev = findEvent(ref.event)
      if (ev && hasProperty(ev, ref.property)) continue
      if (recommendedProperty(ref)) unlockedBy.push(`${ref.event}.${ref.property}`)
      else if (!ev && !recommendedEvent(ref.event)) missing.push(`event "${ref.event}"`)
      else missing.push(`property "${ref.property}" on "${ref.event}"`)
    }
    return { missing: [...new Set(missing)], unlockedBy: [...new Set(unlockedBy)] }
  }

  const tools = {
    getPlanOverview: tool({
      description: "Read the tracking plan: every event with its type and property names.",
      inputSchema: z.object({}),
      execute: async () => ({
        planName: plan.name,
        source: plan.source,
        eventCount: plan.events.length,
        events: plan.events.map((e) => ({
          name: e.name,
          type: e.type,
          description: e.description,
          properties: e.properties.slice(0, 30).map((p) => p.name),
          moreProperties: Math.max(0, e.properties.length - 30),
        })),
      }),
    }),

    getEventDetails: tool({
      description: "Read full property details (type, required, description) for up to 10 events.",
      inputSchema: z.object({ names: z.array(z.string()).min(1).max(10) }),
      execute: async ({ names }) => ({
        events: names.map((n) => findEvent(n) ?? { name: n, notFound: true }),
      }),
    }),

    checkReadiness: tool({
      description:
        "Check whether events and properties exist in the plan, or are covered by recommendations already made in this run.",
      inputSchema: z.object({
        events: z.array(z.string()).max(20).default([]),
        properties: z.array(z.object({ event: z.string(), property: z.string() })).max(40).default([]),
      }),
      execute: async ({ events, properties }) => {
        const { missing, unlockedBy } = assess(events, properties)
        return { readyNow: missing.length === 0 && unlockedBy.length === 0, coveredByRecommendations: unlockedBy, missing }
      },
    }),

    selectTopEvents: tool({
      description: `Record the ${TOP_EVENT_COUNT} existing events with the highest lifecycle marketing value, best first.`,
      inputSchema: z.object({
        events: z
          .array(
            z.object({
              name: z.string(),
              reason: z.string().max(240),
              stages: z.array(z.enum(LIFECYCLE_STAGES)).min(1).max(3),
            })
          )
          .min(1)
          .max(TOP_EVENT_COUNT),
      }),
      execute: async ({ events }) => {
        if (state.topEvents.length) return fail("Top events were already selected.")
        const want = Math.min(TOP_EVENT_COUNT, plan.events.length)
        if (events.length !== want) return fail(`Select exactly ${want} events.`)
        const unknown = events.filter((e) => !findEvent(e.name)).map((e) => e.name)
        if (unknown.length) return fail(`Not in the plan: ${unknown.join(", ")}. Use exact names from getPlanOverview.`)
        const names = new Set(events.map((e) => normalizeName(e.name)))
        if (names.size !== events.length) return fail("Each event can only be selected once.")
        state.topEvents = events.map((e, i) => ({ ...e, name: findEvent(e.name)!.name, rank: i + 1 }))
        return { ok: true as const, topEvents: state.topEvents }
      },
    }),

    recommendProperties: tool({
      description: `Record exactly ${PROPS_PER_EVENT} next-best properties to add to one of the selected top events.`,
      inputSchema: z.object({
        event: z.string(),
        properties: z.array(suggestedPropertySchema).length(PROPS_PER_EVENT),
        unlocks: z.string().max(200).describe("The lifecycle capability these properties unlock"),
      }),
      execute: async ({ event, properties, unlocks }) => {
        const top = state.topEvents.find((t) => normalizeName(t.name) === normalizeName(event))
        if (!top) return fail("Call selectTopEvents first, and only recommend properties for those events.")
        if (state.propertyRecs.some((r) => r.event === top.name))
          return fail(`Properties for "${top.name}" were already recommended.`)
        const ev = findEvent(top.name)!
        const existing = properties.filter((p) => hasProperty(ev, p.name)).map((p) => p.name)
        if (existing.length) return fail(`"${top.name}" already has: ${existing.join(", ")}. Pick properties it lacks.`)
        if (normalizeName(properties[0].name) === normalizeName(properties[1].name))
          return fail("The two properties must be different.")
        const rec = { event: top.name, properties, unlocks }
        state.propertyRecs.push(rec)
        return { ok: true as const, recommendation: rec }
      },
    }),

    recommendEvent: tool({
      description: `Record one next-best NEW event the plan is missing (${NEW_EVENT_COUNT} in total).`,
      inputSchema: z.object({
        name: z.string().min(1).max(80),
        reason: z.string().max(240),
        properties: z.array(suggestedPropertySchema).min(2).max(5),
        unlocks: z.string().max(200),
      }),
      execute: async (input) => {
        if (state.eventRecs.length >= NEW_EVENT_COUNT) return fail(`Only ${NEW_EVENT_COUNT} new events can be recommended.`)
        if (findEvent(input.name)) return fail(`"${input.name}" already exists in the plan.`)
        if (recommendedEvent(input.name)) return fail(`"${input.name}" was already recommended.`)
        state.eventRecs.push(input)
        return { ok: true as const, recommendation: input }
      },
    }),

    addUseCase: tool({
      description:
        "Record a lifecycle use case. The server checks every requirement against the plan and marks it ready (works today) or unlocked (needs recommended additions).",
      inputSchema: z.object({
        title: z.string().max(80),
        stage: z.enum(LIFECYCLE_STAGES),
        channels: z.array(z.enum(CHANNELS)).min(1).max(4),
        audience: z.string().max(240).describe("Who qualifies, as segment logic"),
        entry: z.string().max(200).describe("Journey entry trigger"),
        exit: z.string().max(200).describe("Exit or conversion criteria"),
        requiredEvents: z.array(z.string()).min(1).max(6),
        requiredProperties: z.array(z.object({ event: z.string(), property: z.string() })).max(10),
        personalization: z
          .array(z.object({ token: z.string().max(60), source: z.string().max(120), fallback: z.string().max(80) }))
          .max(5),
        kpi: z.string().max(120),
      }),
      execute: async (input) => {
        const { missing, unlockedBy } = assess(input.requiredEvents, input.requiredProperties)
        if (missing.length)
          return fail(
            `Needs ${missing.join(", ")}, which is neither in the plan nor recommended. Drop it, use what exists, or recommend it first.`
          )
        const status: UseCase["status"] = unlockedBy.length ? "unlocked" : "ready"
        if (state.useCases.filter((u) => u.status === status).length >= MAX_USE_CASES_PER_STATUS)
          return fail(`Already have ${MAX_USE_CASES_PER_STATUS} ${status} use cases.`)
        if (state.useCases.some((u) => normalizeName(u.title) === normalizeName(input.title)))
          return fail("A use case with this title already exists.")
        const useCase: UseCase = { ...input, status, unlockedBy }
        state.useCases.push(useCase)
        return { ok: true as const, useCase }
      },
    }),
  }

  return new ToolLoopAgent({
    model: LIFECYCLE_PROVIDER === "anthropic" ? anthropic(LIFECYCLE_MODEL) : gateway(LIFECYCLE_MODEL),
    instructions: INSTRUCTIONS,
    tools,
    stopWhen: isStepCount(20),
    maxOutputTokens: 4096,
  })
}

export type LifecycleAgentUIMessage = InferAgentUIMessage<ReturnType<typeof createLifecycleAgent>>
