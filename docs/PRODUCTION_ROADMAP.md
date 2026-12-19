# InsightX production roadmap

Written after discovery and a measured baseline (see `baseline/TECHNICAL_AUDIT.md`), before any source change.
Statuses were updated on 2026-11-21 after the work; evidence is in `PRODUCTION_READINESS.md`.
Status column is updated as work lands: `todo`, `done` (implemented and verified by a run or test),
`done-unverified` (implemented, could not be exercised on this machine), `needs-decision`.

## Decisions taken (and why)

| Decision | Reason |
|---|---|
| The rule-based FastAPI service is the single backend the UI talks to. | It is the one the UI mostly targets already, it is deterministic, free, and answers in milliseconds. |
| Default API port moves from 5000 to 8000, configurable by env. | macOS AirPlay Receiver owns port 5000, so the documented start command fails on every Mac. |
| LLM features stay optional, behind `GROQ_API_KEY`. | The app must work with no key; the key hardcoded in source is removed. |
| "Attack simulation" is presented as a model-based simulation, not as live exploitation. | Nothing in the product path executes an attack. Claiming otherwise is the largest honesty gap in the project. |
| No silent fake results. If a backend call fails, the UI says so. | The current mock fallback shows invented findings as if they were real. |
| The Docker lab stays in the repo as an experimental, unwired module. | Wiring real exploitation into a web UI is a product and safety decision. |
| No git history rewrite, no push, no commits without the owner asking. | History rewrite is destructive and affects every collaborator. |

## P0: security and application-breaking

| # | Problem | Fix | Status |
|---|---|---|---|
| P0-1 | Three live-format credentials are committed (MongoDB Atlas URI, GitHub PAT, Groq key; the Groq key is also hardcoded in 3 source/doc files). | Remove from source and tracking, add `.env.example`, load from env. **Owner must rotate all three**; they remain in git history. | done (files untracked, key out of source). **Rotation is still owed by the owner** |
| P0-2 | No root `.gitignore`; `backend-auth/node_modules` (1,821 files), `__pycache__`, `.DS_Store` tracked. | Add `.gitignore`, untrack. | done |
| P0-3 | Frontend production build fails (type error, `ArchitectureBuilder.tsx:1228`; broken backup file). | Fix types, delete dead backup files. | done |
| P0-4 | Backend cannot bind its documented port on macOS. | Port from env, default 8000; one frontend env var for the API base URL. | done |
| P0-5 | `/api/validate-attack` and `/api/correct-architecture` return HTTP 500 (argument-count bug). | Fix the call, add tests. | done |
| P0-6 | Attack flow silently shows fabricated results when the backend is unreachable. | Remove the mock fallback; surface the error. | done |
| P0-7 | `next` and `mongoose` have critical advisories. | Upgrade within the current major versions. | done (0 audit findings) |

## P1: production blockers and serious bugs

| # | Problem | Fix | Status |
|---|---|---|---|
| P1-1 | VM attack engine loads as a 3-scenario mock with fixed output, because the real engine sits outside the backend package. | Move the engine into the backend package; delete the stub, the mock and the root duplicates. | done |
| P1-2 | `/api/vm-attack-execute` passes a scenario id where the engine expects a scenario object. | Resolve the id to the scenario server-side. | done |
| P1-3 | PDF report button calls a route that does not exist on the rule-based backend. | Add a deterministic PDF report endpoint (reportlab); make the button reachable. | done |
| P1-4 | Keyword matching in the rule engines misfires (`'ad'` matches "Load Balancer"). | Token-based matching on component type, with tests. | done |
| P1-5 | Case-study endpoint returns invented incidents and counts. | Label the output clearly as illustrative, remove fabricated statistics. | done |
| P1-6 | Canvas: cannot delete a node or edge; drop position wrong under pan/zoom; duplicate edges allowed. | Enable delete, use React Flow coordinate projection, reject duplicates. | done |
| P1-7 | Auto-save after template/AI/heal saves the previous canvas (stale closure) and blocks with `alert()`. | Save the new state explicitly. | done |
| P1-8 | Connection modal ignores the saved config and leaks state between edges. | Initialise from the edge on open. | done |
| P1-9 | Six component types used by templates are missing from the library. | Add them to the registry. | done |
| P1-10 | MongoDB routes: no `MONGO_URI` in the app directory, no model re-registration guard, no validation, hardcoded user. | Env template, model guard, input validation, persistence clearly optional. | done (verified against MongoDB 7; hardcoded user remains, see P3-1) |
| P1-11 | No tests with assertions anywhere. | pytest suite for rules and API; frontend unit tests for pure utilities. | done (125 API, 88 web unit, 34 browser + 9 opt-in AI browser, 19 auth) |
| P1-12 | No error model: mixed 200/500, raw exception text returned to clients. | Central exception handler, structured logging, request ids. | done |
| P1-13 | Auth service: JWT signed with a fallback secret, OTP from `Math.random`, OTP and bearer token logged, no attempt limit. | Fix secret loading, use `crypto`, stop logging secrets, add attempt and rate limits. | done (signup flow verified end to end; still no login for existing users) |

## P2: architecture, reliability, UX

| # | Problem | Fix | Status |
|---|---|---|---|
| P2-1 | Four overlapping servers, three on port 8080; loose prototype files at the repo root. | One backend package; prototypes removed or moved to `experimental/`. | done |
| P2-2 | No way to run the stack in one step; no CI. | Dockerfiles, `docker-compose.yml`, GitHub Actions (lint, type-check, build, tests). | done (Docker verified; CI workflow written, not run) |
| P2-3 | CORS, hosts and ports hardcoded. | Settings from env with safe defaults. | done |
| P2-4 | Dead frontend code (3D view, sandbox modal, old registries, unused deps). | Remove; drop `three`, `lucide`, `uuid`. | done |
| P2-5 | "Virtual Sandbox" toolbar button duplicates "VM Attack Sim". | Remove the duplicate. | done |
| P2-6 | `alert()`/`confirm()`/`prompt()` everywhere; inconsistent dark/light theme; raw node ids in pickers. | Inline notices, consistent theme, readable labels. | done (dialogs and notices; a full visual consistency pass was not done) |
| P2-7 | Compliance scores (NIST = PCI number, ISO = PCI x 0.9) imply rigor they do not have. | Report only the checks that exist, named for what they are. | done |
| P2-8 | Health endpoint only; no readiness, no request timing. | `/health`, `/ready`, timing middleware, graceful shutdown. | done (graceful shutdown is uvicorn's default) |
| P2-9 | Docker lab: two images cannot build, strategy module cannot import, attack step is mocked. | Fix the import and Dockerfiles statically; mark unverified. | done (all four images build; orchestrator not run; attack execution still mocked) |
| P2-10 | `ArchitectureBuilder.tsx` is a 1,558-line component with triplicated conversion code. | Extract shared conversion and the toolbar/panels. | partly (conversion code unified; the main component is still large) |

## P3: product and AI features (need the owner's decision)

Each of these costs money, needs credentials, or changes what the product claims. None is started without approval.

| # | Feature | Why it is worth it | What it needs |
|---|---|---|---|
| P3-1 | Wire auth into the main app (per-user architectures). | Today every visitor shares one hardcoded user. | SMTP credentials, a database, a login flow decision (OTP vs password vs OAuth). |
| P3-2 (**done**, Azure OpenAI, verified live) | Security copilot: chat over the current diagram and its findings ("why is this critical?", "what does fixing the DB link buy me?"). | Explaining and prioritising findings is reasoning over context, which rules cannot do. | An LLM key; roughly one call per question. Grounded strictly in rule-engine output, with structured output and no canvas writes without the user accepting a diff. |
| P3-3 (**done**, verified live) | Natural-language architecture generation with a real model. | The current "AI Suggestion" is keyword-matched templates. | LLM key. Output validated against the component registry; invalid components rejected rather than guessed. |
| P3-4 | Threat-model report writer (executive summary from deterministic findings). | Turns a findings list into a document a non-engineer can act on. | LLM key. Numbers come from the rule engine only; the model writes prose. |
| P3-5 | Real attack execution against the Docker lab from the UI. | Makes "attack simulation" literal. | Docker host, isolation design, and a safety review; targets must stay restricted to lab containers. |
| P3-6 | Real incident data (VERIS/VCDB) behind Case Studies. | Replaces invented incidents with citable ones. | Downloading and indexing the public VCDB dataset; an embedding model. |

Agent guardrails that apply to P3-2 to P3-4: deterministic code computes every score and finding; the model
only explains and proposes; proposals are shown as a diff and applied only on user acceptance; outputs are
schema-validated with one retry and then a clear failure; per-request token caps; the app works with the
model switched off.

## P4: nice to have

Import from file, auto-layout, architecture update/delete in the Load dialog, keyboard
shortcuts, accessibility pass on modals, end-to-end browser tests.

## Not doing

- Rewriting the frontend or swapping frameworks: the stack is current and adequate.
- Microservices, queues, Redis: analysis takes single-digit milliseconds; there is nothing to offload.
- Deleting the LLM backend or the Docker lab: kept, clearly marked optional and experimental.
