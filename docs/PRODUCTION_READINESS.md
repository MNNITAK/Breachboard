# Production readiness

Assessment on 2026-11-21, branch `production-hardening`, changes uncommitted.

## Verdict

**Ready** to run locally, demo, or host for a trusted audience (one team, behind a login or VPN).

**Not ready** for an open, multi-user public launch. One thing blocks it: the main app has no user
accounts, so stored architectures are not private to their owner. Everything else on the blocking list
below is an operator task, not missing code.

## Blocking a public launch

| # | Item | Who |
|---|---|---|
| 1 | Rotate the three credentials in git history (MongoDB Atlas, GitHub token, Groq key) | Owner. Do this now regardless of launch plans |
| 2 | Wire authentication into the main app and scope stored data to the signed-in user | Needs a product decision on the login method (roadmap P3-1) |
| 3 | HTTPS, a reverse proxy with rate limiting, HSTS and a Content-Security-Policy | Operator, at deploy time |
| 4 | Error tracking and alerting on 5xx and failed readiness | Operator; needs an account with a provider |
| 5 | MongoDB backups enabled and a restore tested, if the database is used | Operator |

## What was verified, and how

Run on macOS (Apple silicon), Node 24.21, Python 3.9.6 locally and 3.12 in the container, Docker Desktop 29.9.

| Check | Result |
|---|---|
| API and rule-engine tests (`pytest`) | 125 passed (AI tests use a mock transport, never the real key) |
| Web app unit tests (`vitest`) | 88 passed |
| AI features, live against Azure OpenAI `gpt-5.6-luna` (2026-11-22) | Copilot: answers in 3 to 5 s, about 2,800 tokens, every cited finding id exists in the analysis. Generation: 5 of 5 prompts produced valid diagrams in 4 to 9 s, 900 to 1,900 tokens, no component needed dropping, each passed `/api/analyze`. Browser check `scripts/e2e-ai.mjs`: 9/9 in the Docker stack. Prompt-injection probe: blocked by the provider's content filter, reported to the user as such |
| Web app lint, type-check, production build | 0 errors, 0 warnings; build passes |
| Browser smoke test, headless Chrome, API live | 34 of 34 checks, against both `next start` and the Docker containers |
| Auth service tests, type-check, build | 19 passed; clean |
| Auth frontend type-check and build | clean |
| `npm audit` in all three Node projects | 0 vulnerabilities |
| Docker: `docker compose up --build` | Both images build; both containers healthy; API runs as non-root on a read-only filesystem |
| MongoDB persistence (MongoDB 7 in Docker) | Create, list, update, delete on `/api/architectures`; cross-user update refused; operator injection refused |
| Auth signup flow (MongoDB 7 and a mail catcher in Docker) | Code emailed; wrong and reused codes refused; lockout after 5 wrong attempts; token accepted, missing and forged tokens refused; employee signup by referral code |
| Docker lab images | All four build. Not run |
| Secret scan over tracked files | No credential-shaped strings |

The browser smoke test covers: template load and auto-save, node delete, connection dialog state, drop
position under zoom, security analysis, the attack flow, attack simulation, healing, PDF download, the
comparison view, and versions.

### Load (single API container, 10 concurrent clients, 60 nodes and 120 connections per request)

| Endpoint | Requests per second | Median | 95th percentile |
|---|---|---|---|
| `/api/analyze` | 97 | 104 ms | 132 ms |
| `/api/heal` | 54 | 184 ms | 267 ms |
| `/api/healing-report/pdf` | 35 | 279 ms | 390 ms |
| `/api/vm-attack-scenarios` | 271 | 37 ms | 47 ms |

No failed requests in 200 per endpoint. A 60-node diagram is large for this tool; a 3-node diagram
answered in about 3 ms. The work is CPU-bound in one Python process, so throughput scales by adding
replicas. Memory was about 76 MB resident under load in an earlier local run; it was not re-measured in
the container.

## Implemented but not fully verified

| Item | Why |
|---|---|
| GitHub Actions workflow | Not run: nothing was pushed. The same commands pass locally |
| `/api/attacks` and `/api/healing` writes to MongoDB | Reads verified against MongoDB; writes covered only by validation unit tests |
| Docker lab orchestrator and strategy module | Images build; the orchestrator was not run, because it publishes intentionally vulnerable services on host ports. Its attack execution is a mock |
| Optional LLM service | Starts and exits cleanly without a key; not exercised, because no valid key was available and the committed one must be treated as revoked |
| Gmail delivery in the auth service | The flow was verified through generic SMTP to a local mail catcher, not through Gmail |
| Web app with a real Atlas cluster | Verified against MongoDB 7 in Docker only |

## Not done

- Authentication in the main app (blocker 2).
- Loading saved architectures from MongoDB in the UI. The database receives saves; the Load dialog reads
  the browser's storage.
- A real incident dataset behind "Case Studies" (roadmap P3-6) and the AI threat-model report writer (P3-4).
- Wiring the Docker lab into the app for real attack execution (roadmap P3-5).
- Accessibility audit, cross-browser testing (only Chrome was driven), mobile layout.
- Frontend bundle-size budget. Not measured.
- Review for cross-site scripting in the UI and prompt injection in the optional Groq LLM service. A
  structured red-team of the Azure AI features (only one injection probe was run).

## Checklist

### Application

- [x] Major user journeys work end to end (browser smoke test)
- [x] No known critical bugs
- [x] No fabricated results presented as real
- [x] No development-only code in the production path

### Security

- [ ] Committed credentials rotated (owner action)
- [x] Credentials removed from the tree, ignored, and scanned for in CI
- [ ] Authentication and authorization on the main app
- [x] Input validation, size limits and rate limiting on the API
- [x] CORS restricted
- [x] Dependencies audited: 0 known vulnerabilities

### Performance

- [x] Load behaviour measured
- [x] List routes limited
- [x] No per-request state shared between requests
- [ ] Frontend bundle size measured

### Operations

- [x] Configuration documented (`ENVIRONMENT_VARIABLES.md`)
- [x] Deployment and rollback documented (`DEPLOYMENT.md`); Docker path verified
- [x] Liveness and readiness checks working
- [x] Structured request logging with request ids
- [ ] Error tracking and alerting configured
- [ ] Backup enabled and restore tested

## Commands

```bash
# Run
docker compose up --build                       # http://localhost:3000 and http://localhost:8000

# Verify
cd backend && pip install -r requirements-dev.txt && python -m pytest
cd client/src/my-next-app && npm ci && npm run lint && npm run typecheck && npm test && npm run build
npm run test:e2e                                 # with the stack running
```
