import { NextRequest, NextResponse } from "next/server"

const HIGHTOUCH_CONTRACTS_URL = "https://api.hightouch.com/api/v1/events/contracts"

function buildHeaders(apiKey: string) {
  return {
    "Content-Type": "application/json",
    "Authorization": `Bearer ${apiKey}`,
  }
}

/** GET  /api/hightouch/contracts  →  List Event Contracts */
export async function GET(request: NextRequest) {
  try {
    const apiKey = request.headers.get("x-ht-api-key") ?? ""

    if (!apiKey) {
      return NextResponse.json({ error: "Missing Hightouch API key" }, { status: 400 })
    }

    const response = await fetch(HIGHTOUCH_CONTRACTS_URL, {
      method: "GET",
      headers: buildHeaders(apiKey),
    })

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

/** POST  /api/hightouch/contracts  →  Create an Event Contract */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { payload, apiKey } = body

    if (!apiKey) {
      return NextResponse.json({ error: "Missing Hightouch API key" }, { status: 400 })
    }

    if (!payload) {
      return NextResponse.json({ error: "Missing contract payload" }, { status: 400 })
    }

    const response = await fetch(HIGHTOUCH_CONTRACTS_URL, {
      method: "POST",
      headers: buildHeaders(apiKey),
      body: JSON.stringify(payload),
    })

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
