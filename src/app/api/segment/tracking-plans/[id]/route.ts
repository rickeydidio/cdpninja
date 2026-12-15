import { NextRequest, NextResponse } from "next/server"
import { readThrough, cachedJson, wantsFresh, expireTenant, fetchVendorJson } from "@/lib/server/schema-cache"

const SEGMENT_API_BASE = "https://api.segmentapis.com"

function buildHeaders(apiToken: string) {
  return {
    "Content-Type": "application/vnd.segment.v1+json",
    "Accept": "application/vnd.segment.v1+json, application/json",
    "Authorization": `Bearer ${apiToken}`,
  }
}

/** GET  /api/segment/tracking-plans/[id]  →  Get Tracking Plan */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const apiToken = request.headers.get("x-segment-token") ?? ""

    if (!apiToken) {
      return NextResponse.json({ error: "Missing Segment API token" }, { status: 400 })
    }

    const cached = await readThrough({
      fresh: wantsFresh(request),
      provider: "seg",
      credential: apiToken,
      resource: `plan:${id}`,
      name: "segment:tracking-plan",
      load: () =>
        fetchVendorJson(`${SEGMENT_API_BASE}/tracking-plans/${encodeURIComponent(id)}`, {
          method: "GET",
          headers: buildHeaders(apiToken),
        }),
    })
    return cachedJson(cached)
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Proxy error" },
      { status: 500 }
    )
  }
}

/** PATCH  /api/segment/tracking-plans/[id]  →  Update Tracking Plan */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await request.json()
    const { payload, apiToken } = body

    if (!apiToken) {
      return NextResponse.json({ error: "Missing Segment API token" }, { status: 400 })
    }

    if (!payload) {
      return NextResponse.json({ error: "Missing tracking plan payload" }, { status: 400 })
    }

    const response = await fetch(`${SEGMENT_API_BASE}/tracking-plans/${id}`, {
      method: "PATCH",
      headers: buildHeaders(apiToken),
      body: JSON.stringify(payload),
    })
    await expireTenant("seg", apiToken)

    const data = await response.json()
    if (!response.ok) return NextResponse.json(data, { status: response.status })
    return NextResponse.json(data)
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Proxy error" },
      { status: 500 }
    )
  }
}

/** DELETE  /api/segment/tracking-plans/[id]  →  Delete Tracking Plan */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const apiToken = request.headers.get("x-segment-token") ?? ""

    if (!apiToken) {
      return NextResponse.json({ error: "Missing Segment API token" }, { status: 400 })
    }

    const response = await fetch(`${SEGMENT_API_BASE}/tracking-plans/${id}`, {
      method: "DELETE",
      headers: buildHeaders(apiToken),
    })
    await expireTenant("seg", apiToken)

    if (response.status === 204) return NextResponse.json({ success: true })
    const data = await response.json()
    if (!response.ok) return NextResponse.json(data, { status: response.status })
    return NextResponse.json(data)
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Proxy error" },
      { status: 500 }
    )
  }
}
