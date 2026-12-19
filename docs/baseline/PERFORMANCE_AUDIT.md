# InsightX performance audit

Baseline snapshot dated 2026-11-21. This document records performance as found, before any fixes. Fixes are
tracked in `PRODUCTION_ROADMAP.md`. Evidence labels (**Ran**, **Read**, **Inferred**) are defined in
`PROJECT_OVERVIEW.md`.

## Conclusion first

Performance is not this project's problem. The analysis that the product is built around runs in memory and
finishes in single-digit milliseconds. The failures at baseline are correctness failures (the build does not
complete, the backend cannot bind its port, two endpoints return 500), and those prevented most performance
measurement. No optimisation work is justified until the application builds and runs end to end.

## What was measured (**Ran**)

Single local requests with `curl` against the rule-based backend on `127.0.0.1`, using a two-node,
one-connection test diagram. One sample each; these are indicative, not a benchmark.

| Request | Status | Time |
|---|---|---|
| `POST /api/analyze` | 200 | about 4 ms |
| `POST /api/heal` | 200 | about 2 ms |
| `POST /api/vm-attack-scenarios` | 200 | under 1 ms (mock engine) |
| `GET /` on the Next.js dev server (after first compile) | 200 | about 18 ms |
| Turbopack compile step of `next build` | compiled | about 1.8 s, then the build failed at type-check |

## What was not measured, and why

| Item | Why not |
|---|---|
| Frontend production bundle size | `next build` fails, so no production bundle exists |
| Page load, Core Web Vitals, hydration cost | No production build; no browser measurement was taken |
| Canvas responsiveness with large diagrams | No browser session was driven |
| API latency under load, throughput, concurrency | No load test was run; the service could only be started on a non-default port, and two endpoints are broken |
| Scaling of analysis time with diagram size | Only a two-node diagram was sent |
| LLM backend latency and token cost | Not started: needs a Groq key and an undeclared dependency |
| Database query time | No MongoDB available; all data routes return 500 |
| Auth service | Not run: needs MongoDB and mail credentials |
| Docker lab build and start times | Docker not installed |
| Memory use, leaks | Not profiled |

## Findings from reading the code

### Backend

| # | Finding | Impact | Evidence |
|---|---|---|---|
| PF1 | Rule analysis is pure in-memory computation over the diagram: substring checks per node and per connection. | Fast for normal diagrams. No caching, queue or worker is needed. | `backend/rules/` (**Read**), timings above (**Ran**) |
| PF2 | No upper bound on diagram size. STRIDE templates are instantiated per node or connection, so output grows with the diagram. | A very large diagram costs CPU and produces a large response. Growth rate was **not measured**. | `backend/rules/stride_rules.py` (**Read**) |
| PF3 | The LLM heal endpoint makes three model calls in sequence. | Latency is the sum of three round trips; the README's own figure of 15 to 30 seconds is unverified. | `security_agent.py:1113` (**Read**) |
| PF4 | The LLM PDF endpoint repeats three model calls instead of reusing the heal result. | Doubles time and token cost for a user who heals and then downloads the report, and the report may not match what was shown. | `security_agent.py:1466, 1516, 1560` (**Read**) |
| PF5 | LLM endpoints are synchronous handlers making blocking calls, with no timeout, retry or concurrency limit. | A slow provider ties up workers; a burst of requests is unbounded cost. | `security_agent.py` (**Read**) |
| PF6 | The VM attack "status" endpoint is a stub and execution is one synchronous response. | No real-time progress exists to optimise, despite the UI suggesting it. | `security_agent_rulebased.py:1140` (**Read**) |
| PF7 | Verbose `print` logging on every request. | Minor; no structured logs or timing data to diagnose slowness. | Ran (server log) |

### Frontend

| # | Finding | Impact | Evidence |
|---|---|---|---|
| PF8 | `three` and `@types/three` are dependencies used only by a component nothing imports. | If the component were ever imported it would add a large library to the client bundle; today it is install-time weight. Whether any of it reaches the bundle was **not measured**. | `NetworkVisualization3D.tsx`, `package.json` (**Read**) |
| PF9 | The component registry is one TypeScript file of about 2,300 lines loaded on the only page. | Adds to the initial bundle; size **not measured**. | `app/utils/componentRegistry.ts` (**Read**) |
| PF10 | `ArchitectureBuilder.tsx` holds about 25 state hooks in one 1,558-line component with inline toolbar and panels. | Any state change re-renders the whole tree, including the canvas wrapper. Likely noticeable only on large diagrams; **not measured**. | **Read** |
| PF11 | All modals are imported eagerly. | Every feature's code loads up front; lazy loading would be simple. **Not measured.** | `ArchitectureBuilder.tsx` imports (**Read**) |
| PF12 | The Case Studies modal fires its request automatically on open. | An unnecessary request each time the modal is opened. | `CaseStudyAnalysisModal.tsx:92` (**Read**) |
| PF13 | A development-only client component dynamically imports Mongoose-backed modules. | Risks pulling a server library into client chunks (**Inferred**). | `DatabaseTestPanel.tsx:54, 60` |
| PF14 | Heavy `console.log`, including the full architecture on save. | Minor runtime cost, larger for big diagrams. | `architectureStorage.ts:427` (**Read**) |
| PF15 | Three byte-identical copies of the 58 KB attack catalog; only one is served. | Repository weight only. | **Read** |

### Database

| # | Finding | Impact | Evidence |
|---|---|---|---|
| PF16 | List routes have no pagination or limit. | Response size grows without bound per user. | `app/api/architectures`, `attacks`, `healing` (**Read**) |
| PF17 | Each architecture document embeds its full version history. | Documents grow with every save and can approach MongoDB's 16 MB document limit for large, frequently saved diagrams (**Inferred**). | `lib/models/ArchitectureStorage.js` (**Read**) |
| PF18 | Indexes were not reviewed against the queries. | **Not verified**: no database available. | |
| PF19 | Every Save creates a new `localStorage` entry. | Browser storage fills over time (typical quota about 5 MB); no cleanup UI. | `architectureStorage.ts:381-388` (**Read**) |

### Repository

2,030 files are tracked, of which 1,821 are `backend-auth/node_modules`. This slows clone and checkout and
has no runtime effect.

## What does not need doing

- Caching, Redis, queues or background workers for analysis: the work takes milliseconds.
- Horizontal scaling: the rule-based backend is stateless, so it can be replicated if ever needed, but there
  is no evidence of a need.
- Micro-optimising rule evaluation.

## Measurements to take once the application builds

1. Production bundle size per route from `next build` output.
2. Analysis time against diagrams of 10, 100 and 1,000 nodes, to confirm how cost grows.
3. A short load test of `/api/analyze` and `/api/heal` to record throughput and tail latency.
4. Canvas interaction with a 200-node diagram in a browser.
5. If the LLM backend is kept: latency and token count per endpoint.
