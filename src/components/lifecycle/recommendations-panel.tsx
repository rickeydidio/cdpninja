"use client"

import { useEffect, useMemo, useState } from "react"
import { useChat } from "@ai-sdk/react"
import { DefaultChatTransport } from "ai"
import { Sparkles, X, RotateCcw, Square, Loader2, ArrowRight, Info, Plus, Lock, CheckCircle2 } from "lucide-react"
import type { LifecycleAgentUIMessage } from "@/lib/lifecycle/agent"
import type { PlanSnapshot } from "@/lib/lifecycle/plan"
import type { EventRecommendation, PropertyRecommendation, RunMetadata, SuggestedProperty, TopEvent, UseCase } from "@/lib/lifecycle/types"
import { cn } from "@/lib/utils"

type Tab = "use-cases" | "properties" | "events"

interface Results {
  topEvents: TopEvent[]
  propertyRecs: PropertyRecommendation[]
  eventRecs: EventRecommendation[]
  useCases: UseCase[]
  summary: string
  activity: string | null
  meta: RunMetadata | null
  /** Use cases the server rejected (latest reason per title), for explaining an empty result */
  rejectedUseCases: { title: string; error: string }[]
  /** The agent called finish successfully */
  finished: boolean
}

const ACTIVITY: Record<string, string> = {
  getPlanOverview: "Reading your tracking plan",
  getEventDetails: "Looking at event details",
  checkReadiness: "Checking requirements against the plan",
  selectTopEvents: "Picking the top 5 events",
  recommendProperties: "Recommending next-best properties",
  recommendEvents: "Recommending next-best new events",
  addUseCases: "Mapping use cases",
  finish: "Wrapping up",
}

/** Pull the accepted (server-validated) results out of the streamed message */
function collect(messages: LifecycleAgentUIMessage[]): Results {
  const r: Results = { topEvents: [], propertyRecs: [], eventRecs: [], useCases: [], summary: "", activity: null, meta: null, rejectedUseCases: [], finished: false }
  const last = [...messages].reverse().find((m) => m.role === "assistant")
  if (!last) return r
  r.meta = (last.metadata as RunMetadata | undefined) ?? null
  const texts: string[] = []
  const rejected: { title: string; error: string }[] = []
  for (const part of last.parts) {
    if (part.type === "text") {
      texts.push(part.text)
      continue
    }
    if (!part.type.startsWith("tool-") || !("state" in part)) continue
    const name = part.type.slice(5)
    r.activity = ACTIVITY[name] ?? "Working" // the latest tool call is what the agent is on now
    if (part.state !== "output-available") continue
    switch (part.type) {
      case "tool-selectTopEvents":
        if (part.output.ok) r.topEvents = part.output.topEvents
        break
      case "tool-recommendProperties":
        if (part.output.ok) r.propertyRecs.push(...part.output.accepted)
        break
      case "tool-recommendEvents":
        if (part.output.ok) r.eventRecs.push(...part.output.accepted)
        break
      case "tool-addUseCases":
        if (part.output.ok) {
          r.useCases.push(...part.output.accepted)
          rejected.push(...part.output.rejected)
        }
        break
      case "tool-finish":
        if (part.output.ok) {
          r.summary = part.output.summary
          r.finished = true
        }
        break
    }
  }
  // Older runs (and saved results) ended with a text summary instead of finish
  if (!r.summary) r.summary = texts.at(-1)?.trim() ?? ""
  const accepted = new Set(r.useCases.map((u) => u.title))
  const latest = new Map(rejected.filter((x) => !accepted.has(x.title)).map((x) => [x.title, x.error]))
  r.rejectedUseCases = [...latest].map(([title, error]) => ({ title, error }))
  return r
}

function parseError(error: Error | undefined): { text: string; code?: string } | null {
  if (!error) return null
  try {
    const parsed = JSON.parse(error.message)
    if (parsed?.error) return { text: parsed.error, code: parsed.code }
  } catch {
    /* not JSON */
  }
  return { text: error.message || "Something went wrong." }
}

const CODE_KEY = "cdpninja-lifecycle-access-code"

function ago(ms: number): string {
  const min = Math.round((Date.now() - ms) / 60000)
  if (min < 1) return "just now"
  if (min < 60) return `${min} min ago`
  return `${Math.round(min / 60)} h ago`
}

/** Runs the agent and exposes the validated results as they stream in */
export function useLifecycleRecommendations() {
  const [plan, setPlan] = useState<{ name: string; size: number } | null>(null)
  const { messages, sendMessage, status, stop, error, clearError } = useChat<LifecycleAgentUIMessage>({
    transport: new DefaultChatTransport({
      api: "/api/agents/lifecycle",
      // The server runs a fixed prompt; only send the plan and options, not the chat history
      prepareSendMessagesRequest: ({ body }) => ({ body: body ?? {} }),
    }),
  })
  const results = useMemo(() => collect(messages), [messages])

  const running = status === "submitted" || status === "streaming"

  /** fresh: skip the server's result cache (counts against the rate limit) */
  const run = (snapshot: PlanSnapshot, opts: { fresh?: boolean; accessCode?: string } = {}) => {
    if (running) return
    if (opts.accessCode) sessionStorage.setItem(CODE_KEY, opts.accessCode)
    const accessCode = opts.accessCode ?? sessionStorage.getItem(CODE_KEY) ?? undefined
    setPlan({ name: snapshot.name, size: snapshot.events.length })
    clearError()
    // Previous results stay visible until the new run starts streaming, and
    // stay put if it's refused (rate limit, access code)
    // The server ignores the message text; it runs a fixed prompt over `plan`
    sendMessage({ text: "Recommend" }, { body: { plan: snapshot, fresh: !!opts.fresh, accessCode } })
  }

  return { results, plan, running, error: parseError(error), run, stop }
}

export type LifecycleRecommendations = ReturnType<typeof useLifecycleRecommendations>

export function RecommendationsPanel({
  open,
  onClose,
  onRerun,
  state,
}: {
  open: boolean
  onClose: () => void
  onRerun: (opts?: { fresh?: boolean; accessCode?: string }) => void
  state: LifecycleRecommendations
}) {
  const [tab, setTab] = useState<Tab>("use-cases")
  const { results, running, stop, plan } = state
  const planName = plan?.name
  const planSize = plan?.size ?? 0
  const [code, setCode] = useState("")
  const run = (opts?: { fresh?: boolean; accessCode?: string }) => {
    setTab("use-cases")
    onRerun(opts)
  }

  // Close on Escape
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose()
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onClose])

  const ready = results.useCases.filter((u) => u.status === "ready")
  const unlocked = results.useCases.filter((u) => u.status === "unlocked")
  const err = state.error

  return (
    <aside
      aria-label="Lifecycle recommendations"
      aria-hidden={!open}
      className={cn(
        "fixed right-0 top-0 z-40 flex h-full w-full max-w-xl flex-col border-l border-border bg-card shadow-2xl transition-transform duration-300",
        open ? "translate-x-0" : "pointer-events-none translate-x-full"
      )}
    >
      {/* Header */}
      <div className="space-y-3 border-b border-border p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Sparkles className="h-4 w-4 text-primary" />
              Lifecycle recommendations
            </h2>
            {planName && (
              <p className="mt-0.5 text-xs text-muted-foreground">
                {planName} · {planSize} event{planSize === 1 ? "" : "s"} analyzed
                {results.meta && !running && (
                  <>
                    {" · "}
                    {results.meta.fromCache ? `saved result from ${ago(results.meta.cachedAt)}` : "fresh run"}
                    {results.meta.runsLeftThisHour !== undefined &&
                      ` · ${results.meta.runsLeftThisHour} fresh run${results.meta.runsLeftThisHour === 1 ? "" : "s"} left this hour`}
                  </>
                )}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1">
            {running ? (
              <button onClick={() => stop()} className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground">
                <Square className="h-3 w-3" /> Stop
              </button>
            ) : (
              <button
                onClick={() => run({ fresh: true })}
                title="Run the agent again instead of using the saved result (counts toward the hourly limit)"
                className="flex items-center whitespace-nowrap gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground">
                <RotateCcw className="h-3 w-3" /> Re-run
              </button>
            )}
            <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-md border border-dashed border-warning/50 bg-warning/5 px-3 py-2 text-xs text-warning">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            Suggestions only. Nothing here is in your plan or gets written to it. Items marked{" "}
            <SuggestedChip>suggested</SuggestedChip> don&apos;t exist yet.
          </span>
        </div>

        {running && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            {results.activity ?? "Starting the agent"}…
          </div>
        )}
        {err?.code === "access_code" ? (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (code.trim()) run({ accessCode: code.trim() })
            }}
            className="flex items-center gap-2 rounded-md border border-border bg-muted/40 p-2"
          >
            <input
              type="password"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Access code"
              aria-label="Access code"
              className="flex-1 rounded-md border border-input bg-background px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <button type="submit" className="rounded-md bg-primary px-3 py-1 text-xs font-medium text-primary-foreground">
              Run
            </button>
          </form>
        ) : (
          err && (
            <div className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">{err.text}</div>
          )
        )}

        {/* Tabs */}
        <div className="flex gap-1 rounded-lg bg-muted p-1">
          {(
            [
              ["use-cases", "Use cases", results.useCases.length],
              ["properties", "Properties", results.propertyRecs.length * 2],
              ["events", "New events", results.eventRecs.length],
            ] as const
          ).map(([id, label, count]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={cn(
                "flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-all",
                tab === id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {label}
              {count > 0 && <span className="ml-1.5 rounded bg-primary/15 px-1.5 text-[10px] text-primary">{count}</span>}
            </button>
          ))}
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {tab === "use-cases" && (
          <>
            {results.summary && !running && (
              <p className="rounded-md bg-muted/50 p-3 text-xs leading-relaxed text-muted-foreground">{results.summary}</p>
            )}
            {!running && !err && results.meta && results.useCases.length === 0 && (
              <EmptyUseCasesNotice rejected={results.rejectedUseCases} finished={results.finished} onRerun={() => run({ fresh: true })} />
            )}
            {!running && results.useCases.length > 0 && results.rejectedUseCases.length > 0 && (
              <p className="text-[11px] text-muted-foreground">
                {results.rejectedUseCases.length} more idea{results.rejectedUseCases.length === 1 ? "" : "s"} didn&apos;t pass the check
                against your plan and {results.rejectedUseCases.length === 1 ? "is" : "are"} hidden.
              </p>
            )}
            <Section
              icon={<CheckCircle2 className="h-4 w-4 text-success" />}
              title="Ready now"
              subtitle="Works with the events and properties you already track"
              empty={running ? "Mapping use cases…" : "No use cases yet."}
            >
              {ready.map((u) => (
                <UseCaseCard key={u.title} useCase={u} />
              ))}
            </Section>
            <Section
              icon={<Lock className="h-4 w-4 text-warning" />}
              title="Unlocked with small additions"
              subtitle="Possible once you add the suggested properties or events"
              empty={running ? "Mapping use cases…" : "No use cases yet."}
            >
              {unlocked.map((u) => (
                <UseCaseCard key={u.title} useCase={u} />
              ))}
            </Section>
          </>
        )}

        {tab === "properties" && (
          <Section
            title="Top 5 events by lifecycle value"
            subtitle="2 next-best properties for each"
            empty={running ? "Picking the top events…" : "No recommendations yet."}
          >
            {results.topEvents.map((t) => (
              <TopEventCard key={t.name} top={t} rec={results.propertyRecs.find((r) => r.event === t.name)} running={running} />
            ))}
          </Section>
        )}

        {tab === "events" && (
          <Section
            title="Next-best new events"
            subtitle="Events your plan doesn't have yet"
            empty={running ? "Looking for gaps…" : "No recommendations yet."}
          >
            {results.eventRecs.map((e) => (
              <div key={e.name} className="space-y-2 rounded-lg border border-dashed border-warning/50 p-3">
                <div className="flex items-center gap-2">
                  <SuggestedChip>
                    <Plus className="h-3 w-3" />
                    {e.name}
                  </SuggestedChip>
                </div>
                <p className="text-xs text-muted-foreground">{e.reason}</p>
                <PropertyList properties={e.properties} />
                <Unlocks text={e.unlocks} />
              </div>
            ))}
          </Section>
        )}
      </div>
    </aside>
  )
}

/** Explains an empty Use cases tab instead of showing nothing */
function EmptyUseCasesNotice({
  rejected,
  finished,
  onRerun,
}: {
  rejected: { title: string; error: string }[]
  finished: boolean
  onRerun: () => void
}) {
  return (
    <div className="space-y-2 rounded-md border border-warning/40 bg-warning/5 p-3 text-xs">
      <p className="font-medium">No use cases this run</p>
      {rejected.length > 0 ? (
        <>
          <p className="text-muted-foreground">
            The agent proposed {rejected.length} use case{rejected.length === 1 ? "" : "s"}, but none passed the check against
            your plan:
          </p>
          <ul className="space-y-1">
            {rejected.slice(0, 5).map((r) => (
              <li key={r.title}>
                <span className="font-medium">{r.title}:</span> <span className="text-muted-foreground">{r.error}</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-muted-foreground">
          {finished
            ? "The agent finished without proposing any use cases."
            : "The agent stopped before it got to use cases (it ran out of steps, or the run was interrupted)."}
        </p>
      )}
      <button type="button" onClick={onRerun} className="font-medium text-primary hover:underline">
        Re-run
      </button>
    </div>
  )
}

function Section({
  icon,
  title,
  subtitle,
  empty,
  children,
}: {
  icon?: React.ReactNode
  title: string
  subtitle: string
  empty: string
  children: React.ReactNode[]
}) {
  return (
    <section className="space-y-2">
      <div>
        <h3 className="flex items-center gap-1.5 text-sm font-semibold">
          {icon}
          {title}
        </h3>
        <p className="text-xs text-muted-foreground">{subtitle}</p>
      </div>
      {children.length ? children : <p className="py-3 text-center text-xs text-muted-foreground">{empty}</p>}
    </section>
  )
}

function SuggestedChip({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded border border-dashed border-warning/60 bg-warning/10 px-1.5 py-0.5 font-mono text-[11px] text-warning">
      {children}
    </span>
  )
}

function RealChip({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[11px]">{children}</span>
  )
}

function Unlocks({ text }: { text: string }) {
  return (
    <p className="flex items-start gap-1 text-xs">
      <ArrowRight className="mt-0.5 h-3 w-3 shrink-0 text-primary" />
      <span>
        <span className="font-medium">Unlocks:</span> {text}
      </span>
    </p>
  )
}

function PropertyList({ properties }: { properties: SuggestedProperty[] }) {
  return (
    <ul className="space-y-1.5">
      {properties.map((p) => (
        <li key={p.name} className="text-xs">
          <SuggestedChip>
            <Plus className="h-3 w-3" />
            {p.name}
          </SuggestedChip>{" "}
          <span className="text-muted-foreground">
            {p.type}
            {p.example && <> · e.g. {p.example}</>}
          </span>
          <p className="mt-0.5 pl-1 text-muted-foreground">{p.reason}</p>
        </li>
      ))}
    </ul>
  )
}

function TopEventCard({ top, rec, running }: { top: TopEvent; rec?: PropertyRecommendation; running: boolean }) {
  return (
    <div className="space-y-2 rounded-lg border border-border p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/15 text-[10px] font-semibold text-primary">
            {top.rank}
          </span>
          <RealChip>{top.name}</RealChip>
        </div>
        <span className="text-[10px] uppercase tracking-wide text-muted-foreground">{top.stages.join(" · ")}</span>
      </div>
      <p className="text-xs text-muted-foreground">{top.reason}</p>
      {rec ? (
        <div className="space-y-2 border-t border-dashed border-border pt-2">
          <PropertyList properties={rec.properties} />
          <Unlocks text={rec.unlocks} />
        </div>
      ) : (
        running && <p className="text-xs text-muted-foreground">Finding the next-best properties…</p>
      )}
    </div>
  )
}

function UseCaseCard({ useCase: u }: { useCase: UseCase }) {
  const added = new Set(u.unlockedBy)
  const isNewEvent = (e: string) => added.has(`New event: ${e}`)
  const isNewProp = (e: string, p: string) => added.has(`${e}.${p}`)
  return (
    <div className={cn("space-y-2 rounded-lg border p-3", u.status === "unlocked" ? "border-dashed border-warning/50" : "border-border")}>
      <div className="flex items-start justify-between gap-2">
        <h4 className="text-sm font-medium">{u.title}</h4>
        <span className="shrink-0 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-primary">
          {u.stage}
        </span>
      </div>
      <p className="text-[11px] text-muted-foreground">{u.channels.map((c) => c.replace("_", "-")).join(" · ")}</p>

      <dl className="grid grid-cols-[72px_1fr] gap-x-2 gap-y-1 text-xs">
        <dt className="text-muted-foreground">Audience</dt>
        <dd>{u.audience}</dd>
        <dt className="text-muted-foreground">Entry</dt>
        <dd>{u.entry}</dd>
        <dt className="text-muted-foreground">Exit</dt>
        <dd>{u.exit}</dd>
        <dt className="text-muted-foreground">KPI</dt>
        <dd>{u.kpi}</dd>
        <dt className="text-muted-foreground">Needs</dt>
        <dd className="flex flex-wrap gap-1">
          {u.requiredEvents.map((e) =>
            isNewEvent(e) ? <SuggestedChip key={e}>+ {e}</SuggestedChip> : <RealChip key={e}>{e}</RealChip>
          )}
          {u.requiredProperties.map((p) =>
            isNewProp(p.event, p.property) ? (
              <SuggestedChip key={`${p.event}.${p.property}`}>+ {p.event}.{p.property}</SuggestedChip>
            ) : (
              <RealChip key={`${p.event}.${p.property}`}>
                {p.event}.{p.property}
              </RealChip>
            )
          )}
        </dd>
      </dl>

      {u.personalization.length > 0 && (
        <div className="space-y-1 rounded-md bg-muted/50 p-2">
          <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Personalization</p>
          {u.personalization.map((t) => (
            <p key={t.token} className="font-mono text-[11px]">
              {`{{${t.token}}}`} <span className="text-muted-foreground">← {t.source} · fallback &quot;{t.fallback}&quot;</span>
            </p>
          ))}
        </div>
      )}
    </div>
  )
}
