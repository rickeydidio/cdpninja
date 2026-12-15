"use client"

import { useState, useCallback, useRef } from "react"
import { useContractStore } from "@/store/contract-store"
import { useCredentialStore } from "@/store/credential-store"
import {
  listContracts,
  getContract,
  createContract,
  updateContract,
  contractEventToFormDef,
  createDefaultFormData,
} from "@/lib/hightouch/contracts"
import type { Contract, ContractFormData } from "@/types"
import { ContractForm } from "./contract-form"
import { ContractList } from "./contract-list"
import { StaleWriteDialog } from "@/components/shared/stale-write-dialog"
import { diffContract } from "@/lib/drift"
import { cn } from "@/lib/utils"
import { toast } from "sonner"

export function ContractManager() {
  const credentials = useCredentialStore((s) => s.hightouchCredentials)
  const hasCredentials = useCredentialStore((s) => s.hasHightouchApiKeyCredentials())

  const setContracts = useContractStore((s) => s.setContracts)
  const setListStatus = useContractStore((s) => s.setListStatus)
  const setListMeta = useContractStore((s) => s.setListMeta)
  const result = useContractStore((s) => s.result)
  const setResult = useContractStore((s) => s.setResult)
  const resetResult = useContractStore((s) => s.resetResult)

  const [activeTab, setActiveTab] = useState<"create" | "existing">("create")
  const [editingContract, setEditingContract] = useState<Contract | null>(null)
  const [editFormData, setEditFormData] = useState<ContractFormData | null>(null)
  // Remounts the form when the editor is reloaded with the latest version
  const [formVersion, setFormVersion] = useState(0)
  // What the user started editing from, to detect someone else's changes on save
  const baseline = useRef<Contract | null>(null)
  const [drift, setDrift] = useState<{ changes: string[]; form: ContractFormData; live: Contract } | null>(null)

  // Fetch contracts from API
  const handleRefresh = useCallback(async (fresh = false) => {
    if (!credentials?.apiKey || !hasCredentials) {
      toast.error("Enter your Hightouch API key first (click the gear icon)")
      return
    }

    setListStatus("loading")
    const res = await listContracts(credentials.apiKey, { fresh })

    if (res.success && res.contracts) {
      setContracts(res.contracts)
      setListStatus("success")
      setListMeta({ cachedAt: res.cachedAt ?? Date.now(), fromCache: !!res.cached })
      toast.success(`Loaded ${res.contracts.length} contract(s)${res.cached ? " (from cache)" : ""}`)
    } else {
      setListStatus("error", res.error)
      toast.error(res.error || "Failed to fetch contracts")
    }
  }, [credentials, hasCredentials, setContracts, setListStatus, setListMeta])

  // Create a new contract
  const handleCreate = useCallback(
    async (form: ContractFormData) => {
      if (!credentials?.apiKey || !hasCredentials) {
        toast.error("Enter your Hightouch API key first (click the gear icon)")
        return
      }

      setResult({ status: "loading" })
      const res = await createContract(form, credentials.apiKey)

      if (res.success) {
        setResult({ status: "success", contractId: res.contract?.id })
        toast.success(`Contract "${form.name}" created successfully`)
        // Refresh list
        handleRefresh()
        setActiveTab("existing")
      } else {
        setResult({ status: "error", error: res.error })
        toast.error(res.error || "Failed to create contract")
      }
    },
    [credentials, hasCredentials, setResult, handleRefresh]
  )

  // Start editing a contract
  const handleStartEdit = useCallback((contract: Contract) => {
    const formData: ContractFormData = {
      name: contract.name,
      onUndeclaredSchema: contract.onUndeclaredSchema,
      eventSourceIds: contract.eventSources.map((s) => s.id).join(", "),
      events: contract.events.map((e, i) => contractEventToFormDef(e, i)),
    }
    baseline.current = contract
    setEditingContract(contract)
    setEditFormData(formData)
    setFormVersion((v) => v + 1)
    setActiveTab("create")
    resetResult()
  }, [resetResult])

  // Save an existing contract (no drift check)
  const performUpdate = useCallback(
    async (form: ContractFormData) => {
      if (!credentials?.apiKey || !hasCredentials || !editingContract) return

      setResult({ status: "loading" })
      const res = await updateContract(editingContract.id, form, credentials.apiKey)

      if (res.success) {
        setResult({ status: "success", contractId: editingContract.id })
        toast.success(`Contract "${form.name}" updated successfully`)
        setEditingContract(null)
        setEditFormData(null)
        baseline.current = null
        handleRefresh()
        setActiveTab("existing")
      } else {
        setResult({ status: "error", error: res.error })
        toast.error(res.error || "Failed to update contract")
      }
    },
    [credentials, hasCredentials, editingContract, setResult, handleRefresh]
  )

  // Before saving, compare against the live contract (bypassing the cache) so we
  // never overwrite a change someone else made after this edit started.
  const handleUpdate = useCallback(
    async (form: ContractFormData) => {
      if (!credentials?.apiKey || !hasCredentials || !editingContract) return

      setResult({ status: "loading" })
      const live = await getContract(editingContract.id, credentials.apiKey, { fresh: true })
      if (!live.success || !live.contract) {
        setResult({ status: "error", error: live.error || "Couldn't check the live contract" })
        toast.error("Couldn't check the live version before saving. Nothing was saved.")
        return
      }

      const changes = baseline.current ? diffContract(baseline.current, live.contract) : []
      if (changes.length > 0) {
        setResult({ status: "idle" })
        setDrift({ changes, form, live: live.contract })
        return
      }

      await performUpdate(form)
    },
    [credentials, hasCredentials, editingContract, setResult, performUpdate]
  )

  // Cancel editing
  const handleCancelEdit = () => {
    setEditingContract(null)
    setEditFormData(null)
    resetResult()
  }

  const isSubmitting = result.status === "loading"

  return (
    <div className="mx-auto max-w-4xl space-y-6 animate-ninja-appear">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold tracking-tight">Contracts</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Create and manage Hightouch event contracts. Define event schemas with validation rules.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex items-center justify-between">
        <div className="flex gap-1 rounded-lg bg-muted p-1">
          <button
            onClick={() => {
              setActiveTab("create")
              if (!editingContract) {
                resetResult()
              }
            }}
            className={cn(
              "rounded-md px-4 py-1.5 text-sm font-medium transition-all",
              activeTab === "create"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {editingContract ? "Edit Contract" : "Create"}
          </button>
          <button
            onClick={() => setActiveTab("existing")}
            className={cn(
              "rounded-md px-4 py-1.5 text-sm font-medium transition-all",
              activeTab === "existing"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Existing
          </button>
        </div>

        {editingContract && activeTab === "create" && (
          <button
            onClick={handleCancelEdit}
            className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            Cancel Edit
          </button>
        )}
      </div>

      {/* Content */}
      <div className="rounded-lg border border-border bg-card p-6">
        {activeTab === "create" ? (
          <>
            {editingContract && (
              <div className="mb-4 rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-xs text-primary">
                Editing contract: <strong>{editingContract.name}</strong> (ID: {editingContract.id})
              </div>
            )}
            <ContractForm
              key={`${editingContract?.id ?? "new"}:${formVersion}`}
              initialData={editFormData ?? undefined}
              onSubmit={editingContract ? handleUpdate : handleCreate}
              isSubmitting={isSubmitting}
              submitLabel={editingContract ? "Update Contract" : "Create Contract"}
            />
          </>
        ) : (
          <ContractList onEdit={handleStartEdit} onRefresh={(fresh?: boolean) => handleRefresh(fresh)} />
        )}
      </div>

      <StaleWriteDialog
        open={!!drift}
        itemLabel="contract"
        changes={drift?.changes ?? []}
        onCancel={() => setDrift(null)}
        onReload={() => {
          if (!drift) return
          handleStartEdit(drift.live)
          setDrift(null)
          toast.info("Loaded the latest version. Re-apply your change and save again.")
        }}
        onOverwrite={() => {
          if (!drift) return
          const form = drift.form
          setDrift(null)
          performUpdate(form)
        }}
      />

      {/* Result feedback */}
      {result.status === "success" && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-4 py-3 text-sm text-emerald-400">
          Contract saved successfully.
          {result.contractId && (
            <span className="ml-1 text-xs text-muted-foreground">(ID: {result.contractId})</span>
          )}
        </div>
      )}

      {result.status === "error" && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {result.error}
        </div>
      )}

      {/* Credential reminder */}
      {!hasCredentials && (
        <div className="rounded-lg border border-warning/30 bg-warning/5 px-4 py-3 text-sm text-warning">
          Enter your Hightouch API key (gear icon in header) to create or fetch contracts.
        </div>
      )}
    </div>
  )
}
