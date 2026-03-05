"use client"

import { useState, useCallback } from "react"
import { useCredentialStore } from "@/store/credential-store"
import { queryGraphQL, INTROSPECTION_QUERY } from "@/lib/hightouch/event-forwarding"
import { cn } from "@/lib/utils"
import { toast } from "sonner"
import { Play, Search, Copy, Check } from "lucide-react"

const DEFAULT_QUERY = `query GetEventForwardingSyncs {
  __schema {
    queryType {
      fields {
        name
        description
      }
    }
  }
}`

export function SyncViewer() {
  const credentials = useCredentialStore((s) => s.hightouchCredentials)
  const hasCredentials = useCredentialStore((s) => s.hasHightouchCredentials())

  const [query, setQuery] = useState(DEFAULT_QUERY)
  const [variables, setVariables] = useState("{}")
  const [isLoading, setIsLoading] = useState(false)
  const [response, setResponse] = useState<unknown>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const handleExecute = useCallback(async () => {
    if (!credentials || !hasCredentials) {
      toast.error("Enter Hightouch credentials first (click the gear icon)")
      return
    }
    if (!query.trim()) {
      toast.error("Enter a GraphQL query")
      return
    }

    let parsedVars: Record<string, unknown> = {}
    try {
      parsedVars = JSON.parse(variables)
    } catch {
      toast.error("Invalid JSON in variables field")
      return
    }

    setIsLoading(true)
    setError(null)
    setResponse(null)

    const res = await queryGraphQL(query.trim(), parsedVars, credentials)

    if (res.success) {
      setResponse(res.data)
      toast.success("Query executed")
    } else {
      setError(res.error || "Query failed")
      toast.error("Query failed")
    }

    setIsLoading(false)
  }, [query, variables, credentials, hasCredentials])

  const handleIntrospect = useCallback(() => {
    setQuery(INTROSPECTION_QUERY)
    setVariables("{}")
  }, [])

  const handleCopy = useCallback(() => {
    if (!response) return
    navigator.clipboard.writeText(JSON.stringify(response, null, 2))
    setCopied(true)
    toast.success("Copied to clipboard")
    setTimeout(() => setCopied(false), 2000)
  }, [response])

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault()
      handleExecute()
    }
  }

  return (
    <div className="space-y-4">
      {/* Quick actions */}
      <div className="flex gap-2 text-xs">
        <button
          type="button"
          onClick={handleIntrospect}
          className="rounded-md border border-border px-3 py-1.5 text-muted-foreground hover:text-foreground hover:border-foreground transition-colors"
        >
          <Search className="inline h-3 w-3 mr-1" />
          Introspect Schema
        </button>
      </div>

      {/* Query editor */}
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-muted-foreground">
          GraphQL Query
          <span className="ml-2 text-[11px] font-normal">(Cmd+Enter to execute)</span>
        </label>
        <textarea
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          rows={10}
          spellCheck={false}
          className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs leading-relaxed placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring resize-y"
          placeholder="Enter your GraphQL query here..."
        />
      </div>

      {/* Variables editor */}
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-muted-foreground">Variables (JSON)</label>
        <textarea
          value={variables}
          onChange={(e) => setVariables(e.target.value)}
          rows={3}
          spellCheck={false}
          className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-xs leading-relaxed placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring resize-y"
          placeholder='{ "id": "..." }'
        />
      </div>

      {/* Execute button */}
      <button
        type="button"
        onClick={handleExecute}
        disabled={isLoading || !query.trim() || !hasCredentials}
        className={cn(
          "flex w-full items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-medium transition-all",
          !isLoading && query.trim() && hasCredentials
            ? "bg-primary text-primary-foreground hover:opacity-90 ninja-glow-subtle"
            : "bg-muted text-muted-foreground cursor-not-allowed"
        )}
      >
        <Play className="h-4 w-4" />
        {isLoading ? "Executing..." : "Execute Query"}
      </button>

      {/* Error */}
      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive break-all">
          {error}
        </div>
      )}

      {/* Response */}
      {response !== null && (
        <div className="space-y-2 animate-ninja-appear">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-muted-foreground">Response</label>
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <div className="rounded-lg border border-border bg-background p-4">
            <pre className="text-xs text-foreground overflow-x-auto max-h-[500px] overflow-y-auto whitespace-pre-wrap break-all">
              {JSON.stringify(response, null, 2)}
            </pre>
          </div>
        </div>
      )}

      {/* Empty state */}
      {response === null && !error && !isLoading && (
        <div className="rounded-lg border border-dashed border-border p-8 text-center">
          <p className="text-sm text-muted-foreground">
            Use the query editor above to explore the Hightouch GraphQL API.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Click &quot;Introspect Schema&quot; to discover available queries and types.
          </p>
        </div>
      )}
    </div>
  )
}
