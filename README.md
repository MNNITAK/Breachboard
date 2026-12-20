# InsightX

**Live site: [breachboard.voidcraft.work](https://breachboard.voidcraft.work)** (the project is being renamed to Breachboard). Design-stage security analysis tool; results under independent validation.

Draw your system's architecture, get a rule-based security assessment of it, and see a hardened version.

InsightX is a web app with a drag-and-drop architecture canvas backed by a deterministic analysis API.
It checks the diagram against OWASP Top 10, STRIDE and MITRE ATT&CK rules, tells you which of 25 modelled
attacks are feasible and why, proposes the controls that block them, and exports a PDF report.

## What it does

| Feature | What you get |
|---|---|
| Architecture builder | 225 components in 13 categories (client to data, worldwide; see `docs/COMPONENT_CATALOG.md`), zones and trust boundaries, a protocol picker for connections, a searchable library, drag-and-drop canvas, per-component properties, connection configuration, 6 templates, save/load/export, versions with compare |
| Security analysis | Risk score, OWASP findings with CVSS and CWE, STRIDE threats, MITRE techniques, prioritised recommendations |
| Heal architecture | A hardened proposal shown side by side with the original; the risk reduction is measured by re-scanning the proposal |
| Attack validation | Pick one of 20 catalog attacks; see whether it is feasible, which components are exposed, and a corrected architecture that is re-validated |
| Attack simulation | Scenarios derived from the findings, run against the diagram, showing which nodes fall |
| PDF report | The hardening proposal as a document |
| Quick start | A starter architecture from a description: drafted by AI when it is enabled, otherwise chosen from templates by keyword |
| Ask AI (optional) | A chat tab in the analysis dashboard that explains and prioritises the rule-engine findings for your diagram |

### What it is not

- **Nothing is executed against real systems.** Attack simulation is a model: each component type maps to a
  reference vulnerability profile. The data assets and accounts it shows are examples.
- **AI is optional and never decides findings.** Analysis is rule-based and deterministic. With Azure
  OpenAI configured (`backend/.env`, see `docs/ENVIRONMENT_VARIABLES.md`), "Ask AI" explains the findings
  and "Quick start" drafts diagrams with a model; without it both fall back or hide.
- **"Case studies" are illustrative patterns**, not records from a real incident database, and are labelled so.
- **No user accounts in the main app.** See `docs/SECURITY.md` before putting it on the internet.

## Run it

### Docker (one command)

```bash
docker compose up --build
```

Open http://localhost:3000. The API is at http://localhost:8000 (docs at `/docs`).

### Without Docker

Requirements: Node.js 20 or newer, Python 3.9 or newer.

```bash
# Terminal 1: API
python3 -m venv .venv && source .venv/bin/activate
pip install -r backend/requirements.txt
python backend/api/security_agent_rulebased.py

# Terminal 2: web app
cd client/src/my-next-app
npm ci
npm run dev
```

Open http://localhost:3000 (use `localhost`, not `127.0.0.1`, in development).

No configuration is needed. Optional settings are in `docs/ENVIRONMENT_VARIABLES.md`.

## Test it

```bash
cd backend && pip install -r requirements-dev.txt && python -m pytest          # 125 API and rule tests
cd client/src/my-next-app && npm run lint && npm run typecheck && npm test     # 88 unit tests
npm run build
npm run test:e2e        # 34 browser checks; needs Chrome, the web app on :3000 and the API on :8000
node scripts/e2e-ai.mjs # 9 AI checks; opt-in, makes ~3 real (billed) model calls
```

## Repository layout

| Path | What it is |
|---|---|
| `client/src/my-next-app/` | The web app (Next.js 16, React 19, React Flow, Tailwind 4) |
| `backend/` | The rule-based API (FastAPI) and the rule engines; an optional LLM service |
| `docs/` | Documentation; `docs/baseline/` is the audit of the project as it was found |
| `backend-auth/`, `frontend-auth/` | A standalone email one-time-code signup service and its UI. Not connected to the main app |
| `docker-orchestrator/`, `docker-components/`, `attack-scripts/` | Experimental, intentionally vulnerable practice lab. Not used by the app. Read `docker-orchestrator/README.md` first |
| `repo_check/` | Standalone regex-based repository scanner (CLI) |
| `scripts/` | Unfinished incident-dataset pipeline used only by the optional LLM service |
| `experimental/legacy/` | Earlier prototypes kept for reference |

## Documentation

| Document | Contents |
|---|---|
| `docs/ARCHITECTURE.md` | How the pieces fit and how a request flows |
| `docs/API_DOCUMENTATION.md` | Every endpoint, request and response |
| `docs/ENVIRONMENT_VARIABLES.md` | All settings |
| `docs/DATABASE.md` | Optional MongoDB persistence |
| `docs/DEPLOYMENT.md` | Local, Docker and production setup, rollback |
| `docs/SECURITY.md` | What was fixed, what is still open, credentials to rotate |
| `docs/TROUBLESHOOTING.md` | Common problems |
| `docs/PRODUCTION_READINESS.md` | What was verified and what blocks a public launch |
| `docs/PRODUCTION_ROADMAP.md` | Prioritised work list with status |
| `docs/CHANGELOG.md` | What changed |

## Security notice

Three credentials were committed to this repository's history before the hardening work. If you own this
repository, rotate them: see `docs/SECURITY.md`.
