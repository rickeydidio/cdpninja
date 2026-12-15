"use client"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"

/**
 * Shown when Save finds that the live version changed since the user started
 * editing. Lets them load the latest version or overwrite deliberately.
 */
export function StaleWriteDialog({
  open,
  itemLabel,
  changes,
  onReload,
  onOverwrite,
  onCancel,
}: {
  open: boolean
  itemLabel: string
  changes: string[]
  onReload: () => void
  onOverwrite: () => void
  onCancel: () => void
}) {
  const shown = changes.slice(0, 12)
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>This {itemLabel} changed since you opened it</DialogTitle>
          <DialogDescription>
            Someone updated it after you started editing. Saving now would replace their changes with yours.
          </DialogDescription>
        </DialogHeader>
        <ul className="max-h-60 space-y-1 overflow-y-auto rounded-md border border-border bg-muted/40 p-3 text-xs">
          {shown.map((c, i) => (
            <li key={i}>• {c}</li>
          ))}
          {changes.length > shown.length && (
            <li className="text-muted-foreground">…and {changes.length - shown.length} more</li>
          )}
        </ul>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onReload}>
            Load latest (discard my edits)
          </Button>
          <Button variant="destructive" onClick={onOverwrite}>
            Overwrite anyway
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
