"use client"

import { useEffect } from "react"
import { useAppStore } from "@/store/app-store"
import { useCredentialStore } from "@/store/credential-store"
import { Header } from "./header"
import { Sidebar } from "./sidebar"
import { Toaster } from "sonner"

const INACTIVITY_TIMEOUT =
  (parseInt(process.env.NEXT_PUBLIC_SESSION_TIMEOUT_MINUTES || "30", 10)) * 60 * 1000

export function AppShell({ children }: { children: React.ReactNode }) {
  const mode = useAppStore((s) => s.mode)
  const clearAll = useCredentialStore((s) => s.clearAll)
  const updateActivity = useCredentialStore((s) => s.updateActivity)

  // Apply theme to document
  useEffect(() => {
    document.documentElement.setAttribute(
      "data-theme",
      mode === "segment" ? "segment" : ""
    )
  }, [mode])

  // Track activity & auto-clear on inactivity
  useEffect(() => {
    const onActivity = () => updateActivity()
    window.addEventListener("mousemove", onActivity)
    window.addEventListener("keydown", onActivity)

    const interval = setInterval(() => {
      const lastActivity = useCredentialStore.getState().lastActivity
      if (lastActivity && Date.now() - lastActivity > INACTIVITY_TIMEOUT) {
        clearAll()
      }
    }, 60_000)

    return () => {
      window.removeEventListener("mousemove", onActivity)
      window.removeEventListener("keydown", onActivity)
      clearInterval(interval)
    }
  }, [clearAll, updateActivity])

  // Clear credentials on tab close
  useEffect(() => {
    const onBeforeUnload = () => clearAll()
    window.addEventListener("beforeunload", onBeforeUnload)
    return () => window.removeEventListener("beforeunload", onBeforeUnload)
  }, [clearAll])

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Header />
        <main className="flex-1 overflow-y-auto p-6">
          {children}
        </main>
      </div>
      <Toaster
        theme={mode === "segment" ? "light" : "dark"}
        position="bottom-right"
        richColors
      />
    </div>
  )
}
