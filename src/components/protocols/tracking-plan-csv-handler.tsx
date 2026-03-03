"use client"

import { useRef } from "react"
import { parseTrackingPlanCsv, generateTrackingPlanCsvTemplate, exportTrackingPlanRulesToCsv } from "@/lib/csv/tracking-plan-csv"
import { downloadCsv } from "@/lib/csv/parser"
import type { TrackingPlanRuleDef } from "@/types"
import { toast } from "sonner"
import { Upload, Download, FileDown } from "lucide-react"

interface TrackingPlanCsvHandlerProps {
  rules: TrackingPlanRuleDef[]
  onImport: (rules: TrackingPlanRuleDef[]) => void
}

export function TrackingPlanCsvHandler({ rules, onImport }: TrackingPlanCsvHandlerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    try {
      const parsed = await parseTrackingPlanCsv(file)
      if (parsed.length === 0) {
        toast.error("CSV is empty or has no valid rule rows")
        return
      }
      onImport(parsed)
      toast.success(`Loaded ${parsed.length} rule(s) from CSV`)
    } catch (err) {
      toast.error(`CSV parse error: ${err instanceof Error ? err.message : "Unknown error"}`)
    }

    if (fileInputRef.current) fileInputRef.current.value = ""
  }

  const handleDownloadTemplate = () => {
    const csv = generateTrackingPlanCsvTemplate()
    downloadCsv(csv, "cdp-ninja-tracking-plan-template.csv")
    toast.success("Template downloaded")
  }

  const handleExport = () => {
    const namedRules = rules.filter((r) => (r.key ?? "").trim())
    if (namedRules.length === 0) {
      toast.error("No rules to export")
      return
    }
    const csv = exportTrackingPlanRulesToCsv(namedRules)
    downloadCsv(csv, `cdp-ninja-tracking-plan-rules-${Date.now()}.csv`)
    toast.success(`Exported ${namedRules.length} rule(s)`)
  }

  const hasRules = rules.some((r) => (r.key ?? "").trim())

  return (
    <div className="flex items-center gap-2">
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

      <button
        type="button"
        onClick={handleDownloadTemplate}
        className="flex items-center gap-1.5 rounded-md border border-input px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
      >
        <FileDown className="h-3.5 w-3.5" />
        Template
      </button>

      {hasRules && (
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
