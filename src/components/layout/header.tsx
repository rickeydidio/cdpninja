"use client"

import { useAppStore } from "@/store/app-store"
import { useCredentialStore } from "@/store/credential-store"
import { ModeToggle } from "./mode-toggle"
import { CredentialPanel } from "../credentials/credential-panel"
import { HelpModal } from "./help-modal"
import { Shield, ShieldOff } from "lucide-react"

export function Header() {
  const mode = useAppStore((s) => s.mode)
  const activeSection = useAppStore((s) => s.activeSection)
  const hasHTCookie = useCredentialStore((s) => s.hasHightouchCookieCredentials())
  const hasHTApiKey = useCredentialStore((s) => s.hasHightouchApiKeyCredentials())
  const hasSeg = useCredentialStore((s) => s.hasSegmentCredentials())

  // Check the credential relevant to the current platform + mode
  let isConnected = false
  if (mode === "hightouch" && activeSection === "event-forwarding") isConnected = hasHTCookie
  else if (mode === "hightouch" && activeSection === "contracts") isConnected = hasHTApiKey
  else if (mode === "segment") isConnected = hasSeg

  return (
    <header className="flex h-14 items-center justify-between border-b border-border bg-card px-6">
      <div className="flex items-center gap-3">
        {/* Ninja star logo */}
        <div className="relative flex h-8 w-8 items-center justify-center">
          <svg viewBox="0 0 24 24" className="h-6 w-6 text-primary" fill="currentColor">
            <path d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z" />
          </svg>
        </div>
        <h1 className="text-lg font-bold tracking-tight">
          CDP <span className="text-primary">Ninja</span>
        </h1>
      </div>

      <div className="flex items-center gap-4">
        {/* Connection status */}
        <div className="flex items-center gap-2 text-sm">
          {isConnected ? (
            <>
              <Shield className="h-4 w-4 text-success" />
              <span className="text-success">Connected</span>
            </>
          ) : (
            <>
              <ShieldOff className="h-4 w-4 text-muted-foreground" />
              <span className="text-muted-foreground">Not connected</span>
            </>
          )}
        </div>

        <CredentialPanel />
        <HelpModal />

        <div className="h-6 w-px bg-border" />

        <ModeToggle />
      </div>
    </header>
  )
}
