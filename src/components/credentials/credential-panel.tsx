"use client"

import { useState } from "react"
import { useAppStore } from "@/store/app-store"
import { useCredentialStore } from "@/store/credential-store"
import { cn } from "@/lib/utils"
import { Settings, X, Eye, EyeOff } from "lucide-react"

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

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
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
        Credentials stay in browser memory only and clear on page close or 30 min inactivity. Schema metadata (never tokens or customer data) is cached server-side for up to 10 min.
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
        Credentials stay in browser memory only and clear on page close or 30 min inactivity. Schema metadata (never tokens or customer data) is cached server-side for up to 10 min.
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
        Credentials stay in browser memory only and clear on page close or 30 min inactivity. Schema metadata (never tokens or customer data) is cached server-side for up to 10 min.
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
