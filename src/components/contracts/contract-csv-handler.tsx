"use client"

import { useRef } from "react"
import { parseContractCsv, generateContractCsvTemplate, exportContractEventsToCsv } from "@/lib/csv/contract-csv"
import { downloadCsv } from "@/lib/csv/parser"
import type { ContractEventDef } from "@/types"
import { toast } from "sonner"
import { Upload, Download, FileDown } from "lucide-react"

interface ContractCsvHandlerProps {
  events: ContractEventDef[]
  onImport: (events: ContractEventDef[]) => void
}

export function ContractCsvHandler({ events, onImport }: ContractCsvHandlerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    try {
      const parsed = await parseContractCsv(file)
      if (parsed.length === 0) {
        toast.error("CSV is empty or has no valid event rows")
        return
      }
      onImport(parsed)
      toast.success(`Loaded ${parsed.length} event(s) from CSV`)
    } catch (err) {
      toast.error(`CSV parse error: ${err instanceof Error ? err.message : "Unknown error"}`)
    }

    // Reset input so the same file can be re-uploaded
    if (fileInputRef.current) fileInputRef.current.value = ""
  }

  const handleDownloadTemplate = () => {
    const csv = generateContractCsvTemplate()
    downloadCsv(csv, "cdp-ninja-contract-template.csv")
    toast.success("Template downloaded")
  }

  const handleExport = () => {
    const namedEvents = events.filter((e) => (e.name ?? "").trim())
    if (namedEvents.length === 0) {
      toast.error("No events to export")
      return
    }
    const csv = exportContractEventsToCsv(namedEvents)
    downloadCsv(csv, `cdp-ninja-contract-events-${Date.now()}.csv`)
    toast.success(`Exported ${namedEvents.length} event(s)`)
  }

  const hasEvents = events.some((e) => (e.name ?? "").trim())

  return (
    <div className="flex items-center gap-2">
      {/* Upload CSV */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv"
        onChange={handleUpload}
        className="hidden"
      />
      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        className="flex items-center gap-1.5 rounded-md border border-input px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted transition-colors"
      >
        <Upload className="h-3.5 w-3.5" />
        Upload CSV
      </button>

      {/* Download Template */}
      <button
        type="button"
        onClick={handleDownloadTemplate}
        className="flex items-center gap-1.5 rounded-md border border-input px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
      >
        <FileDown className="h-3.5 w-3.5" />
        Template
      </button>

      {/* Export Current */}
      {hasEvents && (
        <button
          type="button"
          onClick={handleExport}
          className="flex items-center gap-1.5 rounded-md border border-input px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
        >
          <Download className="h-3.5 w-3.5" />
          Export
        </button>
      )}
    </div>
  )
}
