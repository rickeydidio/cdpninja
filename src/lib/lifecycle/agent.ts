import { anthropic } from "@ai-sdk/anthropic"
import { ToolLoopAgent, gateway, isStepCount, tool, type InferAgentUIMessage, type StopCondition } from "ai"
import { z } from "zod"
import { normalizeName, type PlanEvent, type PlanSnapshot } from "./plan"
import {
  CHANNELS,
  LIFECYCLE_STAGES,
  type EventRecommendation,
  type PropertyRecommendation,
  type PropertyRef,
  type SuggestedProperty,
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
const MAX_STEPS = 16

const INSTRUCTIONS = `You are a senior lifecycle marketing strategist reviewing a customer data tracking plan.
Your recommendations must be grounded ONLY in the plan you can read with your tools. Never assume an event or property exists unless a tool shows it.

Every turn must be a tool call. Work in this order, batching as shown:
1. getPlanOverview. Use getEventDetails only if you need property types or descriptions.
2. selectTopEvents, once, with the ${TOP_EVENT_COUNT} existing events with the most lifecycle marketing value (triggers, conversion, intent and churn signals). Prefer track events.
3. recommendProperties, once, covering ALL ${TOP_EVENT_COUNT} top events, each with exactly ${PROPS_PER_EVENT} "next best" properties the event does not already have. Pick properties that unlock the most personalization or segmentation, follow the plan's naming convention, and give a realistic example value.
4. recommendEvents, once, with the ${NEW_EVENT_COUNT} "next best" NEW events the plan is missing (for example a checkout or onboarding step that unlocks an abandonment or activation journey), each with 2 to 5 properties.
5. addUseCases, once, with 6 to 10 use cases: about half that work with the CURRENT plan and half that need your recommended additions. List every event and property each one needs, using exact names. The tool checks each against the real plan, marks it ready or unlocked, and tells you which it rejected and why.
6. If any use cases were rejected, or either group has fewer than 3, call addUseCases again with fixed or new ones.
7. finish, with a 2 to 3 sentence plain-text summary of the biggest opportunity.

Keep text fields short: one or two sentences each.
If a tool rejects something, fix the input and call it again. Use exact event and property names from the plan.`

type Recorded = {
  topEvents: TopEvent[]
  propertyRecs: PropertyRecommendation[]
  eventRecs: EventRecommendation[]
  useCases: UseCase[]
  finished: boolean
}

const fail = (error: string) => ({ ok: false as const, error })

const suggestedPropertySchema = z.object({
  name: z.string().min(1).max(80),
  type: z.enum(["string", "number", "integer", "boolean", "array", "object"]),
  reason: z.string().describe("One line on why this property matters for lifecycle marketing"),
  example: z.string().optional().describe("Realistic example value"),
})

/**
 * Free text from the model. No max length in the schema: a schema rejection
 * costs a whole agent step, so long text is trimmed server-side instead.
 */
const text = z.string()
const clip = (s: string, n = 280) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)
const clipProp = (p: SuggestedProperty): SuggestedProperty => ({
  ...p,
  name: p.name.slice(0, 80),
  reason: clip(p.reason),
  example: p.example?.slice(0, 80),
})
const dedupeProps = (props: SuggestedProperty[]) =>
  props.filter((p, i) => props.findIndex((q) => normalizeName(q.name) === normalizeName(p.name)) === i)

export function createLifecycleAgent(plan: PlanSnapshot) {
  const state: Recorded = { topEvents: [], propertyRecs: [], eventRecs: [], useCases: [], finished: false }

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
              reason: text,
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
        state.topEvents = events.map((e, i) => ({ ...e, reason: clip(e.reason), name: findEvent(e.name)!.name, rank: i + 1 }))
        return { ok: true as const, topEvents: state.topEvents }
      },
    }),

    recommendProperties: tool({
      description: `Record ${PROPS_PER_EVENT} next-best properties for each selected top event, all in one call.`,
      inputSchema: z.object({
        recommendations: z
          .array(
            z.object({
              event: z.string(),
              properties: z.array(suggestedPropertySchema).min(1).max(PROPS_PER_EVENT + 1),
              unlocks: text.describe("The lifecycle capability these properties unlock"),
            })
          )
          .min(1)
          .max(TOP_EVENT_COUNT),
      }),
      execute: async ({ recommendations }) => {
        if (!state.topEvents.length) return fail("Call selectTopEvents first.")
        const accepted: PropertyRecommendation[] = []
        const rejected: { event: string; error: string }[] = []
        for (const r of recommendations) {
          const top = state.topEvents.find((t) => normalizeName(t.name) === normalizeName(r.event))
          if (!top) {
            rejected.push({ event: r.event, error: "Not one of the selected top events." })
            continue
          }
          if (state.propertyRecs.some((x) => x.event === top.name)) {
            rejected.push({ event: top.name, error: "Already recommended." })
            continue
          }
          const ev = findEvent(top.name)!
          const fresh = dedupeProps(r.properties).filter((p) => !hasProperty(ev, p.name))
          if (fresh.length < PROPS_PER_EVENT) {
            rejected.push({
              event: top.name,
              error: `Needs ${PROPS_PER_EVENT} different properties the event doesn't already have (it has: ${ev.properties.map((p) => p.name).join(", ") || "none"}).`,
            })
            continue
          }
          const rec = { event: top.name, properties: fresh.slice(0, PROPS_PER_EVENT).map(clipProp), unlocks: clip(r.unlocks) }
          state.propertyRecs.push(rec)
          accepted.push(rec)
        }
        const missing = state.topEvents.filter((t) => !state.propertyRecs.some((r) => r.event === t.name)).map((t) => t.name)
        return { ok: true as const, accepted, rejected, stillNeeded: missing }
      },
    }),

    recommendEvents: tool({
      description: `Record the ${NEW_EVENT_COUNT} next-best NEW events the plan is missing, in one call.`,
      inputSchema: z.object({
        events: z
          .array(
            z.object({
              name: z.string().min(1),
              reason: text,
              properties: z.array(suggestedPropertySchema).min(1).max(6),
              unlocks: text,
            })
          )
          .min(1)
          .max(NEW_EVENT_COUNT + 1),
      }),
      execute: async ({ events }) => {
        const accepted: EventRecommendation[] = []
        const rejected: { name: string; error: string }[] = []
        for (const e of events) {
          if (state.eventRecs.length >= NEW_EVENT_COUNT) {
            rejected.push({ name: e.name, error: `Only ${NEW_EVENT_COUNT} new events can be recommended.` })
          } else if (findEvent(e.name)) {
            rejected.push({ name: e.name, error: "Already exists in the plan." })
          } else if (recommendedEvent(e.name)) {
            rejected.push({ name: e.name, error: "Already recommended." })
          } else {
            const rec = {
              name: e.name.slice(0, 80),
              reason: clip(e.reason),
              properties: dedupeProps(e.properties).slice(0, 5).map(clipProp),
              unlocks: clip(e.unlocks),
            }
            state.eventRecs.push(rec)
            accepted.push(rec)
          }
        }
        return { ok: true as const, accepted, rejected }
      },
    }),

    addUseCases: tool({
      description:
        "Record lifecycle use cases in one call. The server checks every requirement against the plan and marks each ready (works today) or unlocked (needs recommended additions), or rejects it with the reason.",
      inputSchema: z.object({
        useCases: z
          .array(
            z.object({
              title: z.string(),
              stage: z.enum(LIFECYCLE_STAGES),
              channels: z.array(z.enum(CHANNELS)).min(1).max(4),
              audience: text.describe("Who qualifies, as segment logic"),
              entry: text.describe("Journey entry trigger"),
              exit: text.describe("Exit or conversion criteria"),
              requiredEvents: z.array(z.string()).min(1).max(6),
              requiredProperties: z.array(z.object({ event: z.string(), property: z.string() })).max(10).default([]),
              personalization: z
                .array(z.object({ token: z.string(), source: z.string(), fallback: z.string() }))
                .max(5)
                .default([]),
              kpi: text,
            })
          )
          .min(1)
          .max(12),
      }),
      execute: async ({ useCases }) => {
        const accepted: UseCase[] = []
        const rejected: { title: string; error: string }[] = []
        for (const input of useCases) {
          const { missing, unlockedBy } = assess(input.requiredEvents, input.requiredProperties)
          if (missing.length) {
            rejected.push({
              title: input.title,
              error: `Needs ${missing.join(", ")}, which is neither in the plan nor recommended. Use what exists, or drop it.`,
            })
            continue
          }
          const status: UseCase["status"] = unlockedBy.length ? "unlocked" : "ready"
          if (state.useCases.filter((u) => u.status === status).length >= MAX_USE_CASES_PER_STATUS) {
            rejected.push({ title: input.title, error: `Already have ${MAX_USE_CASES_PER_STATUS} ${status} use cases.` })
            continue
          }
          if (state.useCases.some((u) => normalizeName(u.title) === normalizeName(input.title))) {
            rejected.push({ title: input.title, error: "Duplicate title." })
            continue
          }
          const useCase: UseCase = {
            ...input,
            title: input.title.slice(0, 80),
            audience: clip(input.audience),
            entry: clip(input.entry),
            exit: clip(input.exit),
            kpi: clip(input.kpi),
            personalization: input.personalization.map((t) => ({
              token: t.token.slice(0, 60),
              source: t.source.slice(0, 120),
              fallback: t.fallback.slice(0, 80),
            })),
            status,
            unlockedBy,
          }
          state.useCases.push(useCase)
          accepted.push(useCase)
        }
        const ready = state.useCases.filter((u) => u.status === "ready").length
        return { ok: true as const, accepted, rejected, totals: { ready, unlocked: state.useCases.length - ready } }
      },
    }),

    finish: tool({
      description: "Call last, with a 2 to 3 sentence plain-text summary of the biggest opportunity.",
      inputSchema: z.object({ summary: z.string() }),
      execute: async ({ summary }) => {
        if (!state.useCases.length) return fail("No use cases recorded yet. Call addUseCases first.")
        state.finished = true
        return { ok: true as const, summary: summary.slice(0, 600) }
      },
    }),
  }

  // Stop as soon as finish succeeds; the step cap is only a safety net
  const finished: StopCondition<typeof tools> = () => state.finished

  return new ToolLoopAgent({
    model: LIFECYCLE_PROVIDER === "anthropic" ? anthropic(LIFECYCLE_MODEL) : gateway(LIFECYCLE_MODEL),
    instructions: INSTRUCTIONS,
    tools,
    // Every step must call a tool, so the model can't end the run with text
    // before it has mapped use cases (that's how use cases went missing)
    toolChoice: "required",
    stopWhen: [finished, isStepCount(MAX_STEPS)],
    maxOutputTokens: 8192,
    prepareStep: ({ stepNumber }) => {
      // Running low on steps with no use cases yet: only allow the tools that finish the job
      if (stepNumber >= MAX_STEPS - 4 && !state.useCases.length)
        return { activeTools: ["addUseCases", "checkReadiness"] }
      if (stepNumber >= MAX_STEPS - 2 && state.useCases.length) return { activeTools: ["finish"] }
      return {}
    },
  })
}

export type LifecycleAgentUIMessage = InferAgentUIMessage<ReturnType<typeof createLifecycleAgent>>
