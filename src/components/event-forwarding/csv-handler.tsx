"use client"

import { useRef } from "react"
import { useSyncStore } from "@/store/sync-store"
import { parseSyncCsv, generateCsvTemplate, exportSyncsToCsv, downloadCsv } from "@/lib/csv/parser"
import { toast } from "sonner"
import { Upload, Download, FileDown } from "lucide-react"

export function CsvHandler() {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const addSyncs = useSyncStore((s) => s.addSyncs)
  const syncs = useSyncStore((s) => s.syncs)

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    try {
      const configs = await parseSyncCsv(file)
      if (configs.length === 0) {
        toast.error("CSV is empty or has no valid rows")
        return
      }
      addSyncs(configs)
      toast.success(`Loaded ${configs.length} sync(s) from CSV`)
    } catch (err) {
      toast.error(`CSV parse error: ${err instanceof Error ? err.message : "Unknown error"}`)
    }

    // Reset input so the same file can be re-uploaded
    if (fileInputRef.current) fileInputRef.current.value = ""
  }

  const handleDownloadTemplate = () => {
    const csv = generateCsvTemplate()
    downloadCsv(csv, "cdp-ninja-sync-template.csv")
    toast.success("Template downloaded")
  }

  const handleExport = () => {
    if (syncs.length === 0) {
      toast.error("No syncs to export")
      return
    }
    const csv = exportSyncsToCsv(syncs)
    downloadCsv(csv, `cdp-ninja-syncs-${Date.now()}.csv`)
    toast.success(`Exported ${syncs.length} sync(s)`)
  }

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
        onClick={() => fileInputRef.current?.click()}
        className="flex items-center gap-1.5 rounded-md border border-input px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted transition-colors"
      >
        <Upload className="h-3.5 w-3.5" />
        Upload CSV
      </button>

      {/* Download Template */}
      <button
        onClick={handleDownloadTemplate}
        className="flex items-center gap-1.5 rounded-md border border-input px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
      >
        <FileDown className="h-3.5 w-3.5" />
        Template
      </button>

      {/* Export Current */}
      {syncs.length > 0 && (
        <button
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
