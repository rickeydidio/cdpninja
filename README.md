# CDP Ninja

Bulk-create and manage Hightouch and Segment syncs, contracts, and tracking plans. Next.js on Vercel, with API routes acting as a stateless proxy.

## Caching and data handling

| What | Where it lives | How long |
| --- | --- | --- |
| API tokens, cookies | This tab's `sessionStorage` (survives reload, not tab close). Sent per request, never stored server-side, never in a cache key | Until tab close or 30 min inactivity |
| Schema metadata (tracking plans, rules, event contracts) | Vercel Runtime Cache, in the function's region | Up to 10 minutes (`SCHEMA_CACHE_TTL_SECONDS`) |
| Event payloads, customer data | Never touched by CDP Ninja | n/a |

**How the schema cache works** (`src/lib/server/schema-cache.ts`)

- **Read-through:** GET routes check Runtime Cache first. On a miss they call Segment or Hightouch, and cache only successful responses.
- **Tenant isolation:** keys and tags use a SHA-256 fingerprint of the credential (`seg:<fingerprint>`, `ht:<fingerprint>`). Only a request carrying the same credential can read an entry.
- **Invalidation:**
  1. TTL: every entry expires 10 minutes after it was written.
  2. On save: any create, update, or delete expires that workspace's tag immediately, so the next read is fresh.
  3. On disconnect: when credentials clear after 30 min idle, the app calls `DELETE /api/cache`, which expires the workspace's tag. Closing the tab drops credentials immediately; the cached schema then ages out within the 10-minute TTL.
- **Fast reads, safe writes:** saving an existing tracking plan or contract first re-reads the live version with `?fresh=1` (bypassing the cache) and compares it to what the editor started from. If someone else changed it, a dialog lists the differences and offers "Load latest" or "Overwrite anyway". Nothing is written until the user chooses.
- **Freshness is visible:** lists show "From cache · fetched N min ago" or "Live". The Refresh (live) button bypasses the cache and re-caches the result.
- **Completeness:** Segment lists follow cursor pagination to the end before caching, so plans with more than 200 rules load in full.
- **Diagnostics:** responses carry `x-cdpninja-cache: HIT|MISS|BYPASS`, `x-cdpninja-cached-at`, and `Server-Timing: vendor;dur=<ms>`. Runtime Cache stats (hit rate, tags) are in the Vercel dashboard under Observability, Runtime Cache.
- **Not cached:** the Hightouch GraphQL proxy (event forwarding), which uses session cookies.

## Lifecycle recommendations agent

The **✨ Recommend** button on a Segment tracking plan or Hightouch contract opens a side panel with lifecycle marketing recommendations for the plan in the editor (loaded or CSV-imported):

- **Top 5 events** by lifecycle marketing value, each with **2 next-best properties** to add.
- **2 next-best new events** the plan is missing.
- **Use cases**, split into **Ready now** (works with today's plan) and **Unlocked with small additions** (needs the suggested properties or events).

**How it works.** `POST /api/agents/lifecycle` runs an AI SDK 7 `ToolLoopAgent` on Claude (`@ai-sdk/anthropic`) and streams the result to the panel. The agent's tools only read a snapshot of the plan sent in the request. Recording tools validate every answer against that snapshot: an event that isn't in the plan can't be a top event, a property the event already has can't be suggested, and the server (not the model) decides whether a use case is "ready" or "unlocked", rejecting any that need something neither tracked nor recommended. The agent never calls Segment or Hightouch, never receives credentials, and recommendations are display-only: nothing is added to the plan.

**Spend guards** (`src/lib/server/agent-limits.ts`), so the Anthropic key isn't hit over and over:

| Guard | Default | Env var |
| --- | --- | --- |
| Result cache: the same plan (by content hash) returns the saved result with no model call and no rate-limit hit | 24 hours | n/a |
| Fresh runs per visitor (hashed IP) per hour | 5 | `LIFECYCLE_RUNS_PER_HOUR` |
| Fresh runs per day, everyone combined | 50 | `LIFECYCLE_RUNS_PER_DAY` |
| Access code required for fresh runs | off | `LIFECYCLE_ACCESS_CODE` |
| Agent caps | 20 steps, 4,096 output tokens per step, 4 min per run | n/a |

"Re-run" in the panel skips the result cache and counts as a fresh run. Counters live in Vercel Runtime Cache, so they're a soft limit; set a monthly spend limit in the Anthropic Console as the hard backstop.

**Setup (pick one model route).**

1. **Anthropic API key (recommended).** Claude Max plans include monthly API credits: claim them on claude.ai under Settings, Billing, API credits, create a key in the linked Claude Console organization, and add it as `ANTHROPIC_API_KEY` in Vercel. When the credits run out, requests stop until next month; nothing is charged to a card.
2. **Vercel AI Gateway.** Leave `ANTHROPIC_API_KEY` unset. On Vercel the app authenticates to AI Gateway by OIDC automatically; locally set `AI_GATEWAY_API_KEY`. Claude models may need purchased AI Gateway credits, since the free monthly credit covers only a subset of models.

Optional: `LIFECYCLE_MODEL` to switch models without a code change (direct default `claude-sonnet-5-5`, gateway default `anthropic/claude-sonnet-5.5`), and the limit variables above. Failed runs (bad key, no credit, provider error) are refunded and never count toward the limits.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
