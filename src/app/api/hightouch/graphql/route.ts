import { NextRequest, NextResponse } from "next/server"

const HIGHTOUCH_GRAPHQL_URL = "https://api.us-east-1.production.hightouch.com/api/v1/graphql"

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { query, variables, credentials } = body

    if (!credentials?.htCookie || !credentials?.htjsUserId || !credentials?.workspaceId) {
      return NextResponse.json(
        { error: "Missing Hightouch credentials" },
        { status: 400 }
      )
    }

    if (!query) {
      return NextResponse.json(
        { error: "Missing GraphQL query" },
        { status: 400 }
      )
    }

    // Build cookie header from credentials
    const cookieHeader = `ht_x=${credentials.htCookie}; htjs_user_id=${credentials.htjsUserId}`

    const response = await fetch(HIGHTOUCH_GRAPHQL_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Cookie": cookieHeader,
        "x-workspace-id": credentials.workspaceId,
        "Origin": "https://app.hightouch.com",
        "Referer": "https://app.hightouch.com/",
      },
      body: JSON.stringify({ query, variables }),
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

    if (!response.ok) {
      return NextResponse.json(data, { status: response.status })
    }

    return NextResponse.json(data)
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Proxy error" },
      { status: 500 }
    )
  }
}
