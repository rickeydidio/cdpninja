"use client"

import { useState } from "react"
import { useAppStore } from "@/store/app-store"
import { HelpCircle, X } from "lucide-react"
import type { AppMode, NavSection } from "@/types"

interface HelpContent {
  title: string
  why: string
  steps: string[]
}

function getHelpContent(mode: AppMode, section: NavSection): HelpContent {
  if (mode === "hightouch" && section === "event-forwarding") {
    return {
      title: "Hightouch — Event Forwarding Syncs",
      why:
        "Event Forwarding lets you replicate Segment-style event routing inside Hightouch. " +
        "Instead of hand-building syncs one at a time in the Hightouch UI — clicking through sources, " +
        "destinations, filters, and mappings — CDP Ninja lets you define everything in a single form " +
        "(or bulk-upload via CSV) and ships it straight to the Hightouch API. " +
        "This is how you stand up dozens of syncs in minutes instead of hours.",
      steps: [
        "Open the Settings panel (gear icon) and enter your Hightouch credentials: Workspace ID, ht_x cookie, and htjs_user_id cookie.",
        "To get your Workspace ID: log into Hightouch, look at the URL — it's the number after /workspaces/.",
        "To get your cookies: open Hightouch in Chrome, press F12 → Application → Cookies → look for \"ht_x\" and \"htjs_user_id\". Copy their values.",
        "Once connected (green shield shows \"Connected\"), fill out the sync form: give it a name, pick a sync type (Page or Track/Identify), and enter your Event Source ID and Destination ID.",
        "Event Source ID and Destination ID are found in the Hightouch UI under Sources and Destinations respectively — they're the numeric IDs in the URL.",
        "Configure your filter values and field mappings. The defaults cover standard Segment fields, but you can add/remove rows as needed.",
        "Click \"Create Sync\" to push the sync to Hightouch. The status card will show success or error details.",
        "For bulk operations: use \"Export CSV Template\" to get a blank template, fill in rows for each sync, then \"Import CSV\" to load them all at once.",
      ],
    }
  }

  if (mode === "hightouch" && section === "contracts") {
    return {
      title: "Hightouch — Contracts",
      why:
        "Contracts are Hightouch's version of a data contract — they define the exact shape of events " +
        "your sources are allowed to send. Without contracts, bad data silently flows downstream and " +
        "breaks dashboards, ML models, and audience syncs. CDP Ninja lets you author contracts with a " +
        "visual schema builder (including enum types, regex patterns, and nullability), " +
        "bulk-import/export via CSV, and push them to the Hightouch REST API in one shot.",
      steps: [
        "Open the Settings panel (gear icon) and enter your Hightouch API key.",
        "To create an API key: log into Hightouch → Settings → API Keys → \"Create API Key\". Give it a descriptive name and copy the generated key.",
        "Once connected (green shield shows \"Connected\"), click \"New Contract\" to start from scratch, or use \"Import CSV\" to load a pre-built contract definition.",
        "Give the contract a name and set the \"On Undeclared Schema\" action (Allow, Block, or Sample) — this controls what happens when an event arrives that isn't defined in the contract.",
        "Add events: pick the event type (track, page, identify, screen, group), give it a name, and set its violation actions.",
        "For each event, define properties: name, data type, required/optional, nullable, and optional constraints like regex patterns, enum values, or min/max bounds.",
        "The \"enum\" data type exposes a comma-separated values field — use this for fields with a known set of allowed values.",
        "Add the Event Source IDs the contract should apply to (comma-separated).",
        "Click \"Create Contract\" to push it to Hightouch. The result card shows success with the new contract ID, or error details.",
        "To export: click \"Export CSV\" to download the current form as a CSV file. This is useful for version-controlling contracts or sharing with teammates.",
      ],
    }
  }

  if (mode === "segment" && section === "protocols") {
    return {
      title: "Segment — Protocols (Tracking Plans)",
      why:
        "Tracking Plans are Segment's governance layer — they define which events and properties " +
        "are valid for a given source. When a tracking plan is connected, Segment can block or flag " +
        "events that don't conform, keeping your warehouse and downstream tools clean. " +
        "CDP Ninja gives you a full tracking plan builder with JSON Schema property editing, " +
        "CSV import/export for bulk rule management, and direct push to the Segment Config API.",
      steps: [
        "Open the Settings panel (gear icon) and enter your Segment credentials: Workspace Slug and API Token.",
        "To find your Workspace Slug: log into Segment → Settings → General → it's the slug shown under your workspace name (e.g. \"my-company\").",
        "To create an API Token: Segment → Settings → Access Management → Tokens → \"Create Token\". Give it Workspace Owner scope so it can manage tracking plans.",
        "Once connected, you can either create a new tracking plan from scratch or load existing ones by clicking \"Load Tracking Plans\" to fetch them from Segment.",
        "To create: click \"New Tracking Plan\", give it a name and description.",
        "Add rules: pick a rule type (Track, Identify, Group, Page, Screen), give it a key (event name for Track events), and define its properties.",
        "Each property supports: name, data type, required/optional, nullable, description, and type-specific constraints (regex, enum, min/max, etc.).",
        "Click \"Create Tracking Plan\" to push it to Segment via the Config API.",
        "For bulk operations: use \"Export CSV\" to download rules as a spreadsheet, edit offline, then \"Import CSV\" to reload. This is great for migrating plans between workspaces.",
        "To update an existing plan: load it, make edits in the form, and click \"Update\" to push changes back to Segment.",
      ],
    }
  }

  // Fallback for any unexpected combination
  return {
    title: "CDP Ninja Help",
    why:
      "CDP Ninja accelerates Customer Data Platform operations by providing bulk tooling " +
      "for features that are tedious to manage one-by-one in the Hightouch or Segment UI.",
    steps: [
      "Select a platform using the toggle in the top-right corner (Hightouch or Segment).",
      "Choose a feature from the sidebar on the left.",
      "Open the Settings panel (gear icon) to enter your credentials for the selected platform.",
    ],
  }
}

export function HelpModal() {
  const [isOpen, setIsOpen] = useState(false)
  const mode = useAppStore((s) => s.mode)
  const activeSection = useAppStore((s) => s.activeSection)

  const help = getHelpContent(mode, activeSection)

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="rounded-md p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        title="Help"
      >
        <HelpCircle className="h-4 w-4" />
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-end">
          <div className="fixed inset-0 bg-black/50" onClick={() => setIsOpen(false)} />
          <div className="relative z-50 mt-14 mr-4 w-[28rem] max-h-[calc(100vh-5rem)] overflow-y-auto animate-ninja-appear rounded-lg border border-border bg-card p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold">{help.title}</h2>
              <button
                onClick={() => setIsOpen(false)}
                className="rounded-md p-1 text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Why paragraph */}
            <p className="text-sm text-muted-foreground leading-relaxed mb-5">
              {help.why}
            </p>

            {/* Step-by-step */}
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">
              Step-by-step
            </h3>
            <ol className="space-y-3">
              {help.steps.map((step, i) => (
                <li key={i} className="flex gap-3 text-sm leading-relaxed">
                  <span className="flex-none flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">
                    {i + 1}
                  </span>
                  <span className="text-foreground/90">{step}</span>
                </li>
              ))}
            </ol>

            <p className="mt-5 text-[11px] text-muted-foreground">
              Tip: credentials are never persisted — they stay in this browser tab only (surviving a reload) and clear when the tab closes or after 30 min of inactivity. Schema metadata (tracking plans, rules, contracts) is cached server-side for up to 10 minutes, keyed to a one-way fingerprint of your credential, and cleared on any save or disconnect.
            </p>
          </div>
        </div>
      )}
    </>
  )
}
