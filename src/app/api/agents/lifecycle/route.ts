import { createAgentUIStreamResponse } from "ai"
import { NextRequest, NextResponse } from "next/server"
import { createLifecycleAgent } from "@/lib/lifecycle/agent"
import { planSnapshotSchema } from "@/lib/lifecycle/plan"

/**
 * POST /api/agents/lifecycle
 *
 * Runs the lifecycle recommendations agent over a tracking plan snapshot and
 * streams the result as a UI message stream. Read-only: the agent's tools
 * only read the snapshot in the request body. It never calls Segment or
 * Hightouch and never receives vendor credentials.
 *
 * Body: { plan: PlanSnapshot }
 */

export const maxDuration = 300

const RUN_PROMPT =
  "Review this tracking plan and give me lifecycle marketing recommendations: the top 5 events, " +
  "2 next-best properties for each, 2 next-best new events, and the use cases ready now vs unlocked."

export async function POST(request: NextRequest) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json(
      { error: "ANTHROPIC_API_KEY is not set. Add it in Vercel → Project → Settings → Environment Variables, then redeploy." },
      { status: 503 }
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  const parsed = planSnapshotSchema.safeParse((body as { plan?: unknown } | null)?.plan)
  if (!parsed.success) {
    return NextResponse.json(
      { error: "The tracking plan is empty or too large to analyze.", issues: parsed.error.issues.slice(0, 5) },
      { status: 400 }
    )
  }

  // The prompt is fixed server-side: the client can't turn this endpoint
  // into a general-purpose chat on our Anthropic key.
  return createAgentUIStreamResponse({
    agent: createLifecycleAgent(parsed.data),
    uiMessages: [{ id: "run", role: "user", parts: [{ type: "text", text: RUN_PROMPT }] }],
    abortSignal: request.signal,
    onError: (error) => {
      console.error("[lifecycle-agent]", error)
      const msg = error instanceof Error ? error.message : String(error)
      if (/api key|authentication|401/i.test(msg)) return "Anthropic rejected the API key. Check ANTHROPIC_API_KEY in Vercel."
      if (/rate|429|overloaded|529/i.test(msg)) return "Anthropic is rate-limiting or overloaded. Try again in a minute."
      return "The recommendations agent hit an error. Try again."
    },
  })
}
