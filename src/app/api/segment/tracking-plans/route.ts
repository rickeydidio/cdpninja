import { NextRequest, NextResponse } from "next/server"

const SEGMENT_API_BASE = "https://api.segmentapis.com"

function buildHeaders(apiToken: string) {
  return {
    "Content-Type": "application/json",
    "Authorization": `Bearer ${apiToken}`,
  }
}

/** GET  /api/segment/tracking-plans  →  List Tracking Plans */
export async function GET(request: NextRequest) {
  try {
    const apiToken = request.headers.get("x-segment-token") ?? ""

    if (!apiToken) {
      return NextResponse.json({ error: "Missing Segment API token" }, { status: 400 })
    }

    const pagination = request.nextUrl.searchParams.get("pagination") || ""
    const url = pagination
      ? `${SEGMENT_API_BASE}/tracking-plans?pagination.count=200&pagination.cursor=${encodeURIComponent(pagination)}`
      : `${SEGMENT_API_BASE}/tracking-plans?pagination.count=200`

    const response = await fetch(url, {
      method: "GET",
      headers: buildHeaders(apiToken),
    })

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

/** POST  /api/segment/tracking-plans  →  Create a Tracking Plan */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { payload, apiToken } = body

    if (!apiToken) {
      return NextResponse.json({ error: "Missing Segment API token" }, { status: 400 })
    }

    if (!payload) {
      return NextResponse.json({ error: "Missing tracking plan payload" }, { status: 400 })
    }

    const response = await fetch(`${SEGMENT_API_BASE}/tracking-plans`, {
      method: "POST",
      headers: buildHeaders(apiToken),
      body: JSON.stringify(payload),
    })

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
