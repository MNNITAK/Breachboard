# Changelog

## Unreleased: production hardening (branch `production-hardening`, 2026-11-21)

Nothing here is committed yet; the changes are in the working tree.

### Security

- Removed three committed credentials from tracking and a hardcoded API key from source. **They are still
  in git history and must be rotated** (`SECURITY.md`).
- Added a root `.gitignore`; untracked `backend-auth/node_modules` (1,821 files), `__pycache__`, `.DS_Store`.
- API: binds to localhost by default, validates input, limits body size and diagram size, rate-limits
  POST requests, restricts CORS, and never returns exception text.
- Web app: dependency advisories cleared (19, two critical, to 0); `next` 16.0.0 to 16.4.6, `mongoose`
  8.19 to 8.24.10; security headers added; persistence routes validate input and reject query-operator
  objects.
- Auth service: required JWT secret, cryptographic one-time codes, attempt limit, rate limits, no secret
  logging, origin allow-list, body validation; referral lookup no longer returns the owner's email.
- Repository scanner creates private repositories instead of public ones.

### Fixed

- The API could not start on macOS (port 5000 belongs to AirPlay Receiver). Default port is now 8000.
- `/api/validate-attack` and `/api/correct-architecture` returned HTTP 500 for every request.
- The attack simulation engine loaded as a three-scenario mock with fixed output. The real engine is now
  wired in and reports compromised nodes by id.
- `/api/vm-attack-execute` passed a scenario id where the engine needed the scenario.
- OWASP-derived simulation scenarios always failed because the finding-to-attack mapping never matched.
- The rule engines read the component type from a field the UI did not send, so analysis relied on node
  names alone.
- Keyword matching used substrings: "Load Balancer" counted as an auth component, "Login" as logging.
- Concurrent requests could mix findings between callers (per-scan state on shared engine instances).
- The PDF report button called a route that did not exist.
- Web app production build failed on a type error; 139 lint errors.
- The attack flow showed invented results when the backend was unreachable.
- Canvas: nodes and connections could not be deleted; dropped components landed in the wrong place when
  zoomed or panned; duplicate connections were allowed.
- Auto-save after loading a template, quick start or accepting a heal saved the previous canvas.
- The connection dialog ignored saved settings and leaked state between connections.
- Six component types used by templates were missing from the library.
- The healing comparison screen was taller than the window, hiding its Accept and Reject buttons.
- Notifications could cover dialog action buttons.
- Saving attacks and healing sessions to MongoDB never worked (ids generated after validation).
- Docker lab: two images could not build; the strategy module could not be imported.

### Changed

- "Prevented" in an attack correction is computed by re-validating the corrected architecture instead of
  being hardcoded to true. Corrections are derived from the attack catalog.
- Healing reports a measured risk score before and after instead of a fixed percentage, converges to a
  fixed point, and gives stable ids.
- Compliance output reports six control-presence checks. The NIST, ISO 27001 and GDPR figures, which were
  derived from one number, are removed.
- "Case studies" are labelled illustrative; fabricated incident ids, match percentages and case counts
  are removed.
- "AI Suggestion" is renamed "Quick Start" and described as template selection, which is what it does.
- The duplicate "Virtual Sandbox" button is removed.
- `alert()`, `confirm()` and `prompt()` are replaced with in-app notices and dialogs.
- One API base URL setting for the web app (`NEXT_PUBLIC_API_URL`) replaces hardcoded ports 5000 and 8080.

### Added

- Component catalog: 225 component types in 13 categories (162 new), covering the path from a user anywhere
  in the world to the data: clients and the internet, ISPs and IXPs, DNS, anycast, GeoDNS, CDN and edge,
  DDoS and bot protection, L4/L7 load balancing, NAT/egress, transit, peering, private links, SD-WAN,
  ZTNA, Kubernetes ingress and service mesh; identity (OAuth/OIDC, MFA, directory, workload identity);
  every kind of data store; queues, streaming, webhooks, CDC and ETL; AI (LLMs, agents, MCP, guardrails,
  vector databases, RAG); observability; DevOps; industrial and IoT. Each has a detailed properties form
  and common vulnerabilities. One source of truth in `backend/rules/taxonomy.py`, generated into the web
  app; see `docs/COMPONENT_CATALOG.md`.
- Security roles per component type, so every existing OWASP, STRIDE, MITRE and attack rule recognises
  the new types (a document database is a database, a KMS is encryption).
- Zones and trust boundaries: resizable frames on the canvas (internet, DMZ, subnets, VPC, on-premises,
  data, management, OT, region, availability zone) that move their contents and are saved with the
  diagram. Zone membership is sent with every analysis, which turns on the STRIDE rules for
  unencrypted cross-boundary flows and databases reachable from the internet; until now those never
  fired because the UI always sent no zones.
- Protocol picker for connections: 231 protocols in 17 groups with layer, transport, port and encryption,
  and one-click secure alternatives for plaintext protocols.
- The library lists each component once (the old derived groups listed 25 twice: 88 rows for 63 types).

- UI redesign: one dark design system (tokens in `globals.css`, guide in `docs/UI_STYLE_GUIDE.md`), shared
  `Modal`, `Button` and `Badge` components, Lucide icons for all 63 component types instead of emoji, a
  grouped header that collapses labels on narrow screens, a searchable component library, compact canvas
  nodes, collapsible properties with toggles, and every dialog rebuilt on the same shell. The canvas now
  frames each loaded diagram (it used to open at 10% zoom because of a fit-view padding of 50 instead of 0.15).
- Fixed while redesigning: OWASP confidence showed "NaN%" (the API sends a label, not a number); findings
  listed raw node ids instead of component names; the healing comparison computed the "after" risk score
  wrongly; VM attack scenarios could share an id, so only the first of them could ever be run.
- Optional AI features on Azure OpenAI (`/api/ai/status`, `/api/ai/ask`, `/api/ai/generate-architecture`):
  an "Ask AI" copilot tab in the analysis dashboard, grounded in the rule-engine findings, and AI
  generation behind "Quick Start". Off unless configured. Daily call budget, per-client limit, retries
  with backoff, token accounting, automatic adaptation to newer models' parameters. Verified live
  against a `gpt-5.6-luna` deployment.
- `GET /ready`, request ids, response timing, structured errors, structured logging.
- `POST /api/healing-report/pdf` on the rule-based API.
- Five attack models (port scanning, malware command and control, lateral movement, DNS tunnelling, cloud
  account hijacking), so all 20 catalog attacks are modelled.
- Version comparison in the web app.
- Tests: 132 for the API and rule engines, 101 unit tests, a 34-check browser smoke test and an 18-check
  zones/catalog browser test for the web app, 19 for the auth service. There were none with assertions before.
- Dockerfiles for the API and web app, `docker-compose.yml`, GitHub Actions CI with a secret scan.
- Documentation set under `docs/`.
- Auth service: optional generic SMTP configuration.

### Removed

- Dead code: unused 3D view and sandbox dialog, old registry copies, unused dependencies (`three`, `uuid`,
  `lucide`), duplicate attack catalogs, exact duplicate Python files at the repository root.
- Earlier prototypes moved to `experimental/legacy/`.

### Performance

- Keyword matching is cached and healing no longer re-runs the full scan each round. On a 60-node,
  120-connection diagram at 10 concurrent requests, run locally on Python 3.9: analyze went from 21.5 to
  65.5 requests per second and heal from 5.4 to 33.7. In the final container (Python 3.12): analyze 97,
  heal 54, PDF report 35.
