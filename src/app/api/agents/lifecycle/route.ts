import { createAgentUIStreamResponse, createUIMessageStream, createUIMessageStreamResponse, type UIMessage } from "ai"
import { NextRequest, NextResponse } from "next/server"
import { createLifecycleAgent, LIFECYCLE_MODEL, LIFECYCLE_PROVIDER, modelConfigured } from "@/lib/lifecycle/agent"
import { planSnapshotSchema } from "@/lib/lifecycle/plan"
import type { RunMetadata } from "@/lib/lifecycle/types"
import { accessAllowed, getCachedRun, resultKey, setCachedRun, takeRun } from "@/lib/server/agent-limits"

/**
 * POST /api/agents/lifecycle
 *
 * Runs the lifecycle recommendations agent over a tracking plan snapshot and
 * streams the result as a UI message stream. Read-only: the agent's tools
 * only read the snapshot in the request body. It never calls Segment or
 * Hightouch and never receives vendor credentials.
 *
 * Body: { plan: PlanSnapshot, fresh?: boolean, accessCode?: string }
 *
 * Spend guards (src/lib/server/agent-limits.ts): identical plans are served
 * from a 24h result cache; fresh runs need the access code (if configured)
 * and are rate limited per visitor and per day.
 */

export const maxDuration = 300

const RUN_PROMPT =
  "Review this tracking plan and give me lifecycle marketing recommendations: the top 5 events, " +
  "2 next-best properties for each, 2 next-best new events, and the use cases ready now vs unlocked."

/** Replay a stored result as a UI message stream, so the client code path is identical */
function replay(message: UIMessage, metadata: RunMetadata) {
  const stream = createUIMessageStream({
    execute: ({ writer }) => {
      writer.write({ type: "start", messageMetadata: metadata })
      for (const part of message.parts) {
        if (part.type === "text") {
          const id = crypto.randomUUID()
          writer.write({ type: "text-start", id })
          writer.write({ type: "text-delta", id, delta: part.text })
          writer.write({ type: "text-end", id })
        } else if (part.type.startsWith("tool-") && "state" in part && part.state === "output-available") {
          const toolName = part.type.slice(5)
          writer.write({ type: "tool-input-available", toolCallId: part.toolCallId, toolName, input: part.input })
          writer.write({ type: "tool-output-available", toolCallId: part.toolCallId, output: part.output })
        }
      }
      writer.write({ type: "finish" })
    },
  })
  return createUIMessageStreamResponse({ stream, headers: { "x-cdpninja-cache": "HIT" } })
}

export async function POST(request: NextRequest) {
  let body: { plan?: unknown; fresh?: unknown; accessCode?: unknown } | null
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  const parsed = planSnapshotSchema.safeParse(body?.plan)
  if (!parsed.success) {
    return NextResponse.json(
      { error: "The tracking plan is empty or too large to analyze.", issues: parsed.error.issues.slice(0, 5) },
      { status: 400 }
    )
  }
  const plan = parsed.data
  const key = resultKey(plan, `${LIFECYCLE_PROVIDER}:${LIFECYCLE_MODEL}`)

  // 1. Same plan analyzed recently: serve it free, no model call, no rate limit
  if (body?.fresh !== true) {
    const hit = await getCachedRun(key)
    if (hit) return replay(hit.message, { cachedAt: hit.cachedAt, fromCache: true })
  }

  // Everything below spends Anthropic tokens
  if (!accessAllowed(body?.accessCode)) {
    return NextResponse.json({ error: "Enter the access code to run new recommendations.", code: "access_code" }, { status: 401 })
  }
  if (!modelConfigured()) {
    return NextResponse.json(
      { error: "No model credential. Set ANTHROPIC_API_KEY (or AI_GATEWAY_API_KEY for local dev), then restart." },
      { status: 503 }
    )
  }
  const rate = await takeRun(request)
  if (!rate.ok) {
    return NextResponse.json(
      { error: rate.error, code: "rate_limited" },
      { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
    )
  }

  const startedAt = Date.now()
  // The prompt is fixed server-side: the client can't turn this endpoint
  // into a general-purpose chat on our Anthropic key.
  return createAgentUIStreamResponse({
    agent: createLifecycleAgent(plan),
    uiMessages: [{ id: "run", role: "user", parts: [{ type: "text", text: RUN_PROMPT }] }],
    abortSignal: request.signal,
    timeout: { totalMs: 240_000 },
    headers: { "x-cdpninja-cache": "MISS" },
    messageMetadata: ({ part }) =>
      part.type === "start"
        ? ({ cachedAt: startedAt, fromCache: false, runsLeftThisHour: rate.runsLeftThisHour } satisfies RunMetadata)
        : undefined,
    onFinish: async ({ responseMessage, isAborted, finishReason }) => {
      // Cache only runs that reached finish (which requires at least one use
      // case), so a stopped, failed or incomplete run can be retried
      const completed = responseMessage.parts.some(
        (p) => p.type === "tool-finish" && "state" in p && p.state === "output-available" && (p.output as { ok?: boolean })?.ok
      )
      if (!isAborted && completed) await setCachedRun(key, responseMessage)
      // A run that ended in an error doesn't count toward the limits
      else if (!isAborted && finishReason === "error") await rate.refund()
    },
    onError: (error) => {
      console.error("[lifecycle-agent]", error)
      void rate.refund()
      const msg = error instanceof Error ? error.message : String(error)
      if (/free tier|restricted|customer_verification/i.test(msg))
        return "AI Gateway's free credits don't cover this Claude model. Add ANTHROPIC_API_KEY in Vercel or buy AI Gateway credits."
      if (/api key|authentication|401|oidc/i.test(msg))
        return LIFECYCLE_PROVIDER === "anthropic"
          ? "Anthropic rejected the API key. Check ANTHROPIC_API_KEY in Vercel."
          : "AI Gateway couldn't authenticate. Check that AI Gateway is enabled for this Vercel team."
      if (/rate|429|overloaded|529/i.test(msg)) return "The model provider is rate-limiting or overloaded. Try again in a minute."
      if (/credit|billing|spend|402|quota/i.test(msg)) return "The model account is out of credit or hit its spend limit."
      return "The recommendations agent hit an error. Try again."
    },
  })
}
