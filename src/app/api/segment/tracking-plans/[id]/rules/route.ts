import { NextRequest, NextResponse } from "next/server"
import { readThrough, cachedJson, wantsFresh, expireTenant, fetchAllSegmentPages } from "@/lib/server/schema-cache"

const SEGMENT_API_BASE = "https://api.segmentapis.com"

function buildHeaders(apiToken: string) {
  return {
    "Content-Type": "application/vnd.segment.v1+json",
    "Accept": "application/vnd.segment.v1+json, application/json",
    "Authorization": `Bearer ${apiToken}`,
  }
}

/** GET  /api/segment/tracking-plans/[id]/rules  →  List Rules */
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
      resource: `plan:${id}:rules`,
      name: "segment:rules",
      load: () =>
        fetchAllSegmentPages(
          `${SEGMENT_API_BASE}/tracking-plans/${encodeURIComponent(id)}/rules`,
          "rules",
          buildHeaders(apiToken)
        ),
    })
    return cachedJson(cached)
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Proxy error" },
      { status: 500 }
    )
  }
}

/** PUT  /api/segment/tracking-plans/[id]/rules  →  Replace Rules */
export async function PUT(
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

    const response = await fetch(`${SEGMENT_API_BASE}/tracking-plans/${id}/rules`, {
      method: "PUT",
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

/** PATCH  /api/segment/tracking-plans/[id]/rules  →  Update Rules */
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

    const response = await fetch(`${SEGMENT_API_BASE}/tracking-plans/${id}/rules`, {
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
