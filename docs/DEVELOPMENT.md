# Developer guide

How to run, test and find your way around Breachboard (the code still uses its earlier name, InsightX,
in places). For what the product does, see the [README](../README.md).

## Run it

### Docker (one command)

```bash
docker compose up --build
```

Open http://localhost:3000. The API is at http://localhost:8000 (docs at `/docs`).

### Without Docker

Requirements: Node.js 20 or newer, Python 3.12.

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

Open http://localhost:3000 (use `localhost`, not `127.0.0.1`, in development). The public landing page is at
`/` and the architecture builder at `/app`.

Sign-in (Clerk), AI features (Groq) and the attack lab are optional. Their settings are in
[`ENVIRONMENT_VARIABLES.md`](ENVIRONMENT_VARIABLES.md).

## Test it

```bash
cd backend && pip install -r requirements-dev.txt && python -m pytest            # API and rule tests
python -m pytest -q ../benchmarks/test_run.py && python ../benchmarks/run.py --no-write   # benchmark
cd client/src/my-next-app && npm run lint && npm run typecheck && npm test       # web unit tests
npm run build
npm run test:e2e        # browser checks; needs Chrome, the web app on :3000 and the API on :8000
```

The benchmark (31 labelled designs and how they are scored) is described in
[`benchmarks/README.md`](../benchmarks/README.md).

## Repository layout

| Path | What it is |
|---|---|
| `client/src/my-next-app/` | The web app: landing page and builder (Next.js 16, React 19, React Flow, Tailwind 4) |
| `backend/` | The rule-based analysis API (FastAPI) and the rule engines; optional AI service |
| `lab/` | The attack lab API that runs on the lab VM, and its tests |
| `benchmarks/` | Labelled benchmark designs, the runner and results |
| `deploy/` | Deployment scripts |
| `docs/` | Documentation, audit results, remediation status and evidence |
| `audit/` | Probes used by the credibility audit |
| `backend-auth/`, `frontend-auth/` | A standalone email one-time-code signup service and its UI. Not connected to the main app |
| `docker-orchestrator/`, `docker-components/`, `attack-scripts/` | Older, intentionally vulnerable practice lab. Not used by the app. Read `docker-orchestrator/README.md` first |
| `repo_check/` | Standalone regex-based repository scanner (CLI) |
| `scripts/` | Unfinished incident-dataset pipeline used only by the optional AI service |
| `experimental/legacy/` | Earlier prototypes kept for reference |

## Documentation

| Document | Contents |
|---|---|
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | How the pieces fit and how a request flows |
| [`API_DOCUMENTATION.md`](API_DOCUMENTATION.md) | Every endpoint, request and response |
| [`ENVIRONMENT_VARIABLES.md`](ENVIRONMENT_VARIABLES.md) | All settings |
| [`DATABASE.md`](DATABASE.md) | Optional MongoDB persistence |
| [`DEPLOYMENT.md`](DEPLOYMENT.md), [`DEPLOY_VERCEL.md`](DEPLOY_VERCEL.md) | Local, Docker and production setup, rollback |
| [`SECURITY.md`](SECURITY.md) | What was fixed, what is still open, credentials to rotate |
| [`audit-results.md`](audit-results.md) | The credibility audit and its findings |
| [`remediation-status.md`](remediation-status.md) | What is fixed, partly fixed and not fixed, with evidence |
| [`TROUBLESHOOTING.md`](TROUBLESHOOTING.md) | Common problems |
| [`CHANGELOG.md`](CHANGELOG.md) | What changed |

## Security notice

Credentials were committed to this repository's history before the hardening work. If you own this
repository, rotate them: see [`SECURITY.md`](SECURITY.md) and [`user-actions.md`](user-actions.md).
