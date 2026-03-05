import { NextRequest, NextResponse } from "next/server"

const HIGHTOUCH_CONTRACTS_URL = "https://api.hightouch.com/api/v1/events/contracts"

function buildHeaders(credentials: { htCookie: string; htjsUserId: string; workspaceId: string }) {
  return {
    "Content-Type": "application/json",
    "Cookie": `ht_x=${credentials.htCookie}; htjs_user_id=${credentials.htjsUserId}`,
    "x-workspace-id": credentials.workspaceId,
    "Origin": "https://app.hightouch.com",
    "Referer": "https://app.hightouch.com/",
  }
}

/** GET  /api/hightouch/contracts/[id]  →  Get Contract */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const htCookie = request.headers.get("x-ht-cookie") ?? ""
    const htjsUserId = request.headers.get("x-ht-user-id") ?? ""
    const workspaceId = request.headers.get("x-ht-workspace-id") ?? ""

    if (!htCookie || !htjsUserId || !workspaceId) {
      return NextResponse.json({ error: "Missing Hightouch credentials" }, { status: 400 })
    }

    const response = await fetch(`${HIGHTOUCH_CONTRACTS_URL}/${id}`, {
      method: "GET",
      headers: buildHeaders({ htCookie, htjsUserId, workspaceId }),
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

/** PATCH  /api/hightouch/contracts/[id]  →  Update an Event Contract */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const body = await request.json()
    const { payload, credentials } = body

    if (!credentials?.htCookie || !credentials?.htjsUserId || !credentials?.workspaceId) {
      return NextResponse.json({ error: "Missing Hightouch credentials" }, { status: 400 })
    }

    if (!payload) {
      return NextResponse.json({ error: "Missing contract payload" }, { status: 400 })
    }

    const response = await fetch(`${HIGHTOUCH_CONTRACTS_URL}/${id}`, {
      method: "PATCH",
      headers: buildHeaders(credentials),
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
