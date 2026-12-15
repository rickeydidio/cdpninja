"use client"

import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { useAppStore } from "@/store/app-store"
import { useCredentialStore } from "@/store/credential-store"
import { useTrackingPlanStore } from "@/store/tracking-plan-store"
import { useContractStore } from "@/store/contract-store"
import { listTrackingPlans } from "@/lib/segment/tracking-plans"
import { listContracts } from "@/lib/hightouch/contracts"
import { cn } from "@/lib/utils"
import { Settings, X, Eye, EyeOff, Loader2 } from "lucide-react"

/** Wait this long after the last keystroke before checking the credentials. */
const AUTO_CONNECT_DEBOUNCE_MS = 700

type CheckState = { status: "idle" | "checking" } | { status: "error"; message: string }

const panelTitles: Record<string, string> = {
  "hightouch:event-forwarding": "Hightouch — Event Forwarding Credentials",
  "hightouch:contracts": "Hightouch — Contracts API Key",
  "segment:protocols": "Segment Credentials",
}

export function CredentialPanel() {
  const [isOpen, setIsOpen] = useState(false)
  const mode = useAppStore((s) => s.mode)
  const activeSection = useAppStore((s) => s.activeSection)

  const panelKey = `${mode}:${activeSection}`
  const title = panelTitles[panelKey] ?? `${mode === "hightouch" ? "Hightouch" : "Segment"} Credentials`

  const htCreds = useCredentialStore((s) => s.hightouchCredentials)
  const segCreds = useCredentialStore((s) => s.segmentCredentials)
  const isComplete = useCredentialStore((s) =>
    mode === "segment"
      ? s.hasSegmentCredentials()
      : activeSection === "contracts"
        ? s.hasHightouchApiKeyCredentials()
        : s.hasHightouchCookieCredentials()
  )
  const setTrackingPlans = useTrackingPlanStore((s) => s.setTrackingPlans)
  const setPlanListStatus = useTrackingPlanStore((s) => s.setListStatus)
  const setPlanListMeta = useTrackingPlanStore((s) => s.setListMeta)
  const setContracts = useContractStore((s) => s.setContracts)
  const setContractListStatus = useContractStore((s) => s.setListStatus)
  const setContractListMeta = useContractStore((s) => s.setListMeta)

  // The credential values this panel edits, as one string to detect changes
  const fingerprint =
    mode === "segment"
      ? `${segCreds?.workspaceSlug ?? ""}|${segCreds?.apiToken ?? ""}`
      : activeSection === "contracts"
        ? htCreds?.apiKey ?? ""
        : `${htCreds?.workspaceId ?? ""}|${htCreds?.htCookie ?? ""}|${htCreds?.htjsUserId ?? ""}`

  const [check, setCheck] = useState<CheckState>({ status: "idle" })
  const openedWith = useRef<string | null>(null)

  const openPanel = () => {
    openedWith.current = fingerprint
    setCheck({ status: "idle" })
    setIsOpen(true)
  }

  // Once the user has entered a complete set of credentials, verify them and
  // close the panel automatically. Opening the panel alone never closes it.
  useEffect(() => {
    if (!isOpen || !isComplete || fingerprint === openedWith.current) return

    let cancelled = false
    const timer = setTimeout(async () => {
      setCheck({ status: "checking" })
      let error: string | undefined

      if (mode === "segment" && segCreds) {
        const res = await listTrackingPlans(segCreds)
        if (res.success && res.trackingPlans) {
          setTrackingPlans(res.trackingPlans)
          setPlanListStatus("success")
          setPlanListMeta({ cachedAt: res.cachedAt ?? Date.now(), fromCache: !!res.cached })
        } else error = res.error
      } else if (mode === "hightouch" && activeSection === "contracts" && htCreds) {
        const res = await listContracts(htCreds.apiKey)
        if (res.success && res.contracts) {
          setContracts(res.contracts)
          setContractListStatus("success")
          setContractListMeta({ cachedAt: res.cachedAt ?? Date.now(), fromCache: !!res.cached })
        } else error = res.error
      }
      // Event forwarding cookies have no cheap check endpoint: close once complete.

      if (cancelled) return
      if (error) {
        setCheck({ status: "error", message: error })
        return
      }
      setCheck({ status: "idle" })
      setIsOpen(false)
      toast.success("Connected")
    }, AUTO_CONNECT_DEBOUNCE_MS)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
    // Re-run only when the entered values change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fingerprint, isOpen, isComplete])

  return (
    <>
      <button
        onClick={openPanel}
        className="rounded-md p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        title="Settings"
      >
        <Settings className="h-4 w-4" />
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-end">
          <div className="fixed inset-0 bg-black/50" onClick={() => setIsOpen(false)} />
          <div className="relative z-50 mt-14 mr-4 w-96 animate-ninja-appear rounded-lg border border-border bg-card p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold">{title}</h2>
              <button
                onClick={() => setIsOpen(false)}
                className="rounded-md p-1 text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {mode === "hightouch" && activeSection === "event-forwarding" && <HightouchCookieForm />}
            {mode === "hightouch" && activeSection === "contracts" && <HightouchApiKeyForm />}
            {mode === "segment" && <SegmentForm />}
            {check.status === "checking" && (
              <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking connection…
              </p>
            )}
            {check.status === "error" && (
              <p className="mt-4 text-xs text-destructive break-words">
                Couldn&apos;t connect: {check.message.slice(0, 200)}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  )
}

/** Cookie-based form for Event Forwarding (GraphQL) */
function HightouchCookieForm() {
  const creds = useCredentialStore((s) => s.hightouchCredentials)
  const setCreds = useCredentialStore((s) => s.setHightouchCredentials)
  const [showCookie, setShowCookie] = useState(false)
  const [showUserId, setShowUserId] = useState(false)

  const update = (field: string, value: string) => {
    setCreds({
      htCookie: creds?.htCookie ?? "",
      htjsUserId: creds?.htjsUserId ?? "",
      workspaceId: creds?.workspaceId ?? "",
      apiKey: creds?.apiKey ?? "",
      [field]: value,
    })
  }

  return (
    <div className="space-y-4">
      <CredField
        label="Workspace ID"
        value={creds?.workspaceId ?? ""}
        onChange={(v) => update("workspaceId", v)}
        placeholder="e.g. 12345"
      />
      <CredField
        label="ht_x Cookie"
        value={creds?.htCookie ?? ""}
        onChange={(v) => update("htCookie", v)}
        placeholder="Paste ht_x cookie value"
        secret
        show={showCookie}
        onToggleShow={() => setShowCookie(!showCookie)}
      />
      <CredField
        label="htjs_user_id Cookie"
        value={creds?.htjsUserId ?? ""}
        onChange={(v) => update("htjsUserId", v)}
        placeholder="Paste htjs_user_id cookie value"
        secret
        show={showUserId}
        onToggleShow={() => setShowUserId(!showUserId)}
      />
      <p className="text-[11px] text-muted-foreground">
        Credentials stay in this browser tab only (they survive a reload) and clear when the tab closes or after 30 min inactivity. Schema metadata (never tokens or customer data) is cached server-side for up to 10 min.
      </p>
    </div>
  )
}

/** API-key form for Contracts (REST API) */
function HightouchApiKeyForm() {
  const creds = useCredentialStore((s) => s.hightouchCredentials)
  const setCreds = useCredentialStore((s) => s.setHightouchCredentials)
  const [showKey, setShowKey] = useState(false)

  const update = (field: string, value: string) => {
    setCreds({
      htCookie: creds?.htCookie ?? "",
      htjsUserId: creds?.htjsUserId ?? "",
      workspaceId: creds?.workspaceId ?? "",
      apiKey: creds?.apiKey ?? "",
      [field]: value,
    })
  }

  return (
    <div className="space-y-4">
      <CredField
        label="API Key"
        value={creds?.apiKey ?? ""}
        onChange={(v) => update("apiKey", v)}
        placeholder="Paste Hightouch API key"
        secret
        show={showKey}
        onToggleShow={() => setShowKey(!showKey)}
      />
      <p className="text-[11px] text-muted-foreground">
        Credentials stay in this browser tab only (they survive a reload) and clear when the tab closes or after 30 min inactivity. Schema metadata (never tokens or customer data) is cached server-side for up to 10 min.
      </p>
    </div>
  )
}

function SegmentForm() {
  const creds = useCredentialStore((s) => s.segmentCredentials)
  const setCreds = useCredentialStore((s) => s.setSegmentCredentials)
  const [showToken, setShowToken] = useState(false)

  const update = (field: string, value: string) => {
    setCreds({
      apiToken: creds?.apiToken ?? "",
      workspaceSlug: creds?.workspaceSlug ?? "",
      [field]: value,
    })
  }

  return (
    <div className="space-y-4">
      <CredField
        label="Workspace Slug"
        value={creds?.workspaceSlug ?? ""}
        onChange={(v) => update("workspaceSlug", v)}
        placeholder="e.g. my-workspace"
      />
      <CredField
        label="API Token"
        value={creds?.apiToken ?? ""}
        onChange={(v) => update("apiToken", v)}
        placeholder="Paste Segment API token"
        secret
        show={showToken}
        onToggleShow={() => setShowToken(!showToken)}
      />
      <p className="text-[11px] text-muted-foreground">
        Credentials stay in this browser tab only (they survive a reload) and clear when the tab closes or after 30 min inactivity. Schema metadata (never tokens or customer data) is cached server-side for up to 10 min.
      </p>
    </div>
  )
}

function CredField({
  label,
  value,
  onChange,
  placeholder,
  secret,
  show,
  onToggleShow,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  secret?: boolean
  show?: boolean
  onToggleShow?: () => void
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-muted-foreground">{label}</label>
      <div className="relative">
        <input
          type={secret && !show ? "password" : "text"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={cn(
            "w-full rounded-md border border-input bg-background px-3 py-2 text-sm",
            "placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring",
            secret && "pr-10"
          )}
        />
        {secret && onToggleShow && (
          <button
            type="button"
            onClick={onToggleShow}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          >
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        )}
      </div>
    </div>
  )
}
