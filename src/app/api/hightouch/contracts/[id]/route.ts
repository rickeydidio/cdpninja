import { NextRequest, NextResponse } from "next/server"
import { readThrough, cachedJson, wantsFresh, expireTenant, fetchVendorJson } from "@/lib/server/schema-cache"

const HIGHTOUCH_CONTRACTS_URL = "https://api.hightouch.com/api/v1/events/contracts"

function buildHeaders(apiKey: string) {
  return {
    "Content-Type": "application/json",
    "Authorization": `Bearer ${apiKey}`,
  }
}

/** GET  /api/hightouch/contracts/[id]  →  Get Contract */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const apiKey = request.headers.get("x-ht-api-key") ?? ""

    if (!apiKey) {
      return NextResponse.json({ error: "Missing Hightouch API key" }, { status: 400 })
    }

    const cached = await readThrough({
      fresh: wantsFresh(request),
      provider: "ht",
      credential: apiKey,
      resource: `contract:${id}`,
      name: "hightouch:contract",
      load: () =>
        fetchVendorJson(`${HIGHTOUCH_CONTRACTS_URL}/${encodeURIComponent(id)}`, {
          method: "GET",
          headers: buildHeaders(apiKey),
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

/** PATCH  /api/hightouch/contracts/[id]  →  Update an Event Contract */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await request.json()
    const { payload, apiKey } = body

    if (!apiKey) {
      return NextResponse.json({ error: "Missing Hightouch API key" }, { status: 400 })
    }

    if (!payload) {
      return NextResponse.json({ error: "Missing contract payload" }, { status: 400 })
    }

    const response = await fetch(`${HIGHTOUCH_CONTRACTS_URL}/${id}`, {
      method: "PATCH",
      headers: buildHeaders(apiKey),
      body: JSON.stringify(payload),
    })
    await expireTenant("ht", apiKey)

    const text = await response.text()
    let data: unknown
    try {
      data = JSON.parse(text)
    } catch {
      return NextResponse.json(
        { error: `Hightouch returned non-JSON (HTTP ${response.status}): ${text.slice(0, 500)}` },
        { status: 502 }
      )
    }
    if (!response.ok) return NextResponse.json(data, { status: response.status })
    return NextResponse.json(data)
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Proxy error" },
      { status: 500 }
    )
  }
}
