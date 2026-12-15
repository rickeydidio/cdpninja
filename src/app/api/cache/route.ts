import { NextRequest, NextResponse } from "next/server"
import { expireTenant } from "@/lib/server/schema-cache"

/**
 * DELETE /api/cache  →  Purge this user's cached schema metadata.
 *
 * Called when credentials are cleared (tab close, 30 min inactivity), so
 * nothing stays cached server-side after a user disconnects.
 */
export async function DELETE(request: NextRequest) {
  const segmentToken = request.headers.get("x-segment-token") ?? ""
  const hightouchKey = request.headers.get("x-ht-api-key") ?? ""

  await Promise.all([expireTenant("seg", segmentToken), expireTenant("ht", hightouchKey)])

  return NextResponse.json({ purged: true }, { headers: { "Cache-Control": "no-store" } })
}
