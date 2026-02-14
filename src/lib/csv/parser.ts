import Papa from "papaparse"
import type { SyncConfig, CsvSyncRow, MappingField, SyncType } from "@/types"
import {
  defaultPageEventMappings,
  defaultTrackEventMappings,
  defaultIdentifyMappings,
} from "@/lib/hightouch/templates"

/**
 * Parse a CSV file into SyncConfig objects.
 */
export function parseSyncCsv(file: File): Promise<SyncConfig[]> {
  return new Promise((resolve, reject) => {
    Papa.parse<CsvSyncRow>(file, {
      header: true,
      skipEmptyLines: true,
      complete(results) {
        if (results.errors.length > 0) {
          reject(new Error(results.errors.map((e) => e.message).join(", ")))
          return
        }

        const configs = results.data.map((row, i) => rowToSyncConfig(row, i))
        resolve(configs)
      },
      error(err) {
        reject(err)
      },
    })
  })
}

/**
 * Convert a CSV row to a SyncConfig.
 */
function rowToSyncConfig(row: CsvSyncRow, index: number): SyncConfig {
  const syncType: SyncType = row.sync_type === "page" ? "page" : "track_identify"

  // Parse custom mappings from JSON columns, or use defaults
  let eventMappings: MappingField[]
  if (row.event_mappings_json?.trim()) {
    try {
      eventMappings = JSON.parse(row.event_mappings_json)
    } catch {
      eventMappings = syncType === "page" ? [...defaultPageEventMappings] : [...defaultTrackEventMappings]
    }
  } else {
    eventMappings = syncType === "page" ? [...defaultPageEventMappings] : [...defaultTrackEventMappings]
  }

  let identifyMappings: MappingField[]
  if (row.identify_mappings_json?.trim()) {
    try {
      identifyMappings = JSON.parse(row.identify_mappings_json)
    } catch {
      identifyMappings = [...defaultIdentifyMappings]
    }
  } else {
    identifyMappings = [...defaultIdentifyMappings]
  }

  return {
    id: `csv-${index}-${Date.now()}`,
    syncName: row.sync_name || `Sync ${index + 1}`,
    syncType,
    eventSourceId: row.event_source_id || "",
    destinationId: row.destination_id || "",
    pageFilterValue: row.page_filter_value,
    amplitudeEventName: row.amplitude_event_name,
    trackFilterValue: row.track_filter_value,
    identifyFilterValue: row.identify_filter_value,
    eventMappings,
    identifyMappings,
  }
}

/**
 * Generate a CSV template for sync creation.
 */
export function generateCsvTemplate(): string {
  const headers = [
    "sync_name",
    "sync_type",
    "event_source_id",
    "destination_id",
    "page_filter_value",
    "amplitude_event_name",
    "track_filter_value",
    "identify_filter_value",
    "event_mappings_json",
    "identify_mappings_json",
  ]

  const exampleRow = [
    "My Page Sync",
    "page",
    "source-123",
    "dest-456",
    "/home",
    "",
    "",
    "",
    "",
    "",
  ]

  return Papa.unparse({
    fields: headers,
    data: [exampleRow],
  })
}

/**
 * Export current sync configs to CSV.
 */
export function exportSyncsToCsv(configs: SyncConfig[]): string {
  const rows = configs.map((c) => ({
    sync_name: c.syncName,
    sync_type: c.syncType,
    event_source_id: c.eventSourceId,
    destination_id: c.destinationId,
    page_filter_value: c.pageFilterValue || "",
    amplitude_event_name: c.amplitudeEventName || "",
    track_filter_value: c.trackFilterValue || "",
    identify_filter_value: c.identifyFilterValue || "",
    event_mappings_json: JSON.stringify(c.eventMappings),
    identify_mappings_json: JSON.stringify(c.identifyMappings),
  }))

  return Papa.unparse(rows)
}

/**
 * Trigger a CSV file download in the browser.
 */
export function downloadCsv(content: string, filename: string) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}
