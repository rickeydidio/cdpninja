"use client"

import { useState } from "react"
import type { Contract, ContractEvent } from "@/types"
import { useContractStore } from "@/store/contract-store"
import { cn } from "@/lib/utils"
import { CacheAge } from "@/components/shared/cache-age"
import { ChevronDown, RefreshCw, FileText, AlertCircle, Shield, ShieldAlert, ShieldCheck } from "lucide-react"

interface ContractListProps {
  onEdit: (contract: Contract) => void
  onRefresh: (fresh?: boolean) => void
}

export function ContractList({ onEdit, onRefresh }: ContractListProps) {
  const contracts = useContractStore((s) => s.contracts)
  const listStatus = useContractStore((s) => s.listStatus)
  const listError = useContractStore((s) => s.listError)
  const listMeta = useContractStore((s) => s.listMeta)

  if (listStatus === "loading") {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <RefreshCw className="h-6 w-6 animate-spin text-primary mb-3" />
        <p className="text-sm text-muted-foreground">Loading contracts...</p>
      </div>
    )
  }

  if (listStatus === "error") {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <AlertCircle className="h-6 w-6 text-destructive mb-3" />
        <p className="text-sm text-destructive font-medium">Failed to load contracts</p>
        <p className="text-xs text-muted-foreground mt-1">{listError}</p>
        <button
          onClick={() => onRefresh(true)}
          className="mt-3 text-xs font-medium text-primary hover:underline"
        >
          Try again
        </button>
      </div>
    )
  }

  if (contracts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <FileText className="h-6 w-6 text-muted-foreground mb-3" />
        <p className="text-sm text-muted-foreground">No contracts found</p>
        <p className="text-xs text-muted-foreground mt-1">
          {listStatus === "idle"
            ? "Click Refresh to load contracts from Hightouch"
            : "Create your first contract using the Create tab"}
        </p>
        {listStatus === "idle" && (
          <button
            onClick={() => onRefresh()}
            className="mt-3 flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
          >
            <RefreshCw className="h-3 w-3" />
            Fetch Contracts
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <p className="text-xs text-muted-foreground">
            {contracts.length} contract{contracts.length !== 1 ? "s" : ""} found
          </p>
          <CacheAge meta={listMeta} />
        </div>
        <button
          onClick={() => onRefresh(true)}
          className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
        >
          <RefreshCw className="h-3 w-3" />
          Refresh (live)
        </button>
      </div>

      {contracts.map((contract) => (
        <ContractCard key={contract.id} contract={contract} onEdit={() => onEdit(contract)} />
      ))}
    </div>
  )
}

function ContractCard({ contract, onEdit }: { contract: Contract; onEdit: () => void }) {
  const [isExpanded, setIsExpanded] = useState(false)

  return (
    <div className="rounded-lg border border-border bg-background">
      {/* Header */}
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        className="flex w-full items-center justify-between px-4 py-3 text-sm hover:bg-muted/30 transition-colors"
      >
        <div className="text-left">
          <div className="font-medium">{contract.name}</div>
          <div className="text-xs text-muted-foreground">
            {contract.events.length} event{contract.events.length !== 1 ? "s" : ""}
            {contract.eventSources.length > 0 && (
              <span> &middot; {contract.eventSources.map((s) => s.name).join(", ")}</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <ViolationBadge action={contract.onUndeclaredSchema} label="undeclared" />
          <ChevronDown className={cn("h-4 w-4 transition-transform", isExpanded && "rotate-180")} />
        </div>
      </button>

      {/* Expanded details */}
      {isExpanded && (
        <div className="border-t border-border p-4 space-y-3 animate-ninja-appear">
          {/* Metadata */}
          <div className="grid grid-cols-3 gap-3 text-xs">
            <div>
              <span className="text-muted-foreground">ID:</span>{" "}
              <span className="font-mono">{contract.id}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Slug:</span>{" "}
              <span className="font-mono">{contract.slug}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Updated:</span>{" "}
              {new Date(contract.updatedAt).toLocaleDateString()}
            </div>
          </div>

          {/* Events */}
          {contract.events.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-medium text-muted-foreground">Events</h4>
              {contract.events.map((event, i) => (
                <ContractEventRow key={`${event.slug}-${i}`} event={event} />
              ))}
            </div>
          )}

          {/* Event sources */}
          {contract.eventSources.length > 0 && (
            <div className="space-y-1">
              <h4 className="text-xs font-medium text-muted-foreground">Event Sources</h4>
              <div className="flex flex-wrap gap-1.5">
                {contract.eventSources.map((source) => (
                  <span
                    key={source.id}
                    className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground"
                  >
                    {source.name} ({source.id})
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Edit action */}
          <div className="pt-2 border-t border-border">
            <button
              onClick={onEdit}
              className="text-xs font-medium text-primary hover:underline"
            >
              Edit this contract
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function ContractEventRow({ event }: { event: ContractEvent }) {
  const [showSchema, setShowSchema] = useState(false)
  const propCount = Object.keys(event.schema.properties || {}).length
  const reqCount = (event.schema.required || []).length
  const isIdentify = event.type === "identify"
  const fieldLabel = isIdentify ? "trait" : "prop"
  const additionalProps = event.schema.additionalProperties

  return (
    <div className="rounded-md border border-border bg-card px-3 py-2 text-xs">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "rounded-full px-1.5 py-0.5 text-[10px] font-medium",
              event.type === "track" && "bg-blue-500/10 text-blue-400",
              event.type === "page" && "bg-purple-500/10 text-purple-400",
              event.type === "identify" && "bg-amber-500/10 text-amber-400",
              event.type === "screen" && "bg-cyan-500/10 text-cyan-400",
              event.type === "group" && "bg-rose-500/10 text-rose-400"
            )}
          >
            {event.type}
          </span>
          <span className="font-medium">{event.name}</span>
          <span className="text-muted-foreground">v{event.version}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground">
            {propCount} {fieldLabel}{propCount !== 1 ? "s" : ""}
            {reqCount > 0 && `, ${reqCount} req`}
          </span>
          {additionalProps === false && (
            <span className="rounded-full bg-orange-500/10 text-orange-400 px-1.5 py-0.5 text-[10px] font-medium">
              strict
            </span>
          )}
          <ViolationBadge action={event.onSchemaViolation} label="violation" />
          <button
            onClick={() => setShowSchema(!showSchema)}
            className="text-primary hover:underline"
          >
            {showSchema ? "Hide" : "Schema"}
          </button>
        </div>
      </div>

      {showSchema && (
        <pre className="mt-2 p-2 rounded bg-background text-[11px] text-muted-foreground overflow-x-auto max-h-40 overflow-y-auto border border-border">
          {JSON.stringify(event.schema, null, 2)}
        </pre>
      )}
    </div>
  )
}

function ViolationBadge({ action, label }: { action: string; label: string }) {
  return (
    <span
      className={cn(
        "flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium",
        action === "ALLOW_EVENT" && "bg-emerald-500/10 text-emerald-400",
        action === "BLOCK_EVENT" && "bg-red-500/10 text-red-400",
        action === "SAMPLE_EVENT" && "bg-amber-500/10 text-amber-400"
      )}
    >
      {action === "ALLOW_EVENT" && <ShieldCheck className="h-2.5 w-2.5" />}
      {action === "BLOCK_EVENT" && <ShieldAlert className="h-2.5 w-2.5" />}
      {action === "SAMPLE_EVENT" && <Shield className="h-2.5 w-2.5" />}
      {action.replace("_", " ").toLowerCase()}
    </span>
  )
}
