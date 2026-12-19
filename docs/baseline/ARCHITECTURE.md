# InsightX architecture

Baseline snapshot dated 2026-11-21. This document describes the architecture as found, before any fixes.
Fixes are tracked in `PRODUCTION_ROADMAP.md`. Evidence labels (**Ran**, **Read**, **Inferred**) are defined
in `PROJECT_OVERVIEW.md`.

## Components

| Component | Location | Stack | Port | Used by the product path? |
|---|---|---|---|---|
| Main web app | `client/src/my-next-app` | Next.js 16.0.0, React 19, React Flow 11, Tailwind 4, Mongoose 8 | 3000 | Yes |
| Rule-based backend | `backend/api/security_agent_rulebased.py` | FastAPI, no LLM | 5000 | Yes (most of the UI) |
| Rule engines | `backend/rules/` | Python | none | Yes, via the rule-based backend |
| LLM backend | `backend/api/security_agent.py` | FastAPI, LangGraph, Groq `qwen/qwen3-32b` | 8080 | Only the attack-flow client defaults to it |
| Prototype API | `enhanced_api.py` (root) | FastAPI | 8080 | No |
| Prototype API | `attack_simulation_api.py` (root) | FastAPI | 8080 | No |
| Simulation engine | `attack_simulation.py` (root), `vm_components.py`, `enhanced_vm_attack_engine.py` | Python | none | Intended, but not importable from `backend/api` |
| Auth frontend | `frontend-auth` | Next.js 16.0.1 | 3000 (default) | No |
| Auth backend | `backend-auth` | Express 5, Mongoose, JWT, nodemailer | 4000 | No |
| Docker lab | `docker-orchestrator`, `docker-components`, `attack-scripts` | Docker SDK for Python | none | No |
| Repository scanner | `repo_check/main.py` | Python CLI | none | No |
| Incident-data scripts | `scripts/` | FAISS, sentence-transformers | none | No (no data present) |
| LLM prototype | `test_1/` | LangGraph CLI | none | No |
| Empty files | `server/main.py`, `test_1/main.py` | 0 bytes | none | No |

There is no docker-compose file, no CI configuration, no top-level run script and no licence file.

## Runtime picture as found

```
                         Browser (single page, no login)
                                      |
                 +--------------------+--------------------+
                 |                                         |
        Next.js app :3000                          direct fetch from browser
        app/api/* routes                                   |
                 |                          +--------------+---------------+
                 v                          |                              |
        MongoDB (Mongoose)        Rule-based backend :5000         LLM backend :8080
        [500: MONGO_URI unset]    analyze, heal, vm-attack-*,      validate-attack,
                                  generate-architecture,           correct-architecture,
                                  analyze-case-studies             /heal, healing-report/pdf
                                          |                              |
                                   backend/rules/*                 Groq API (LLM)
                                   (OWASP, STRIDE, MITRE)

   Not connected to anything above:
     frontend-auth :3000  <-->  backend-auth :4000  <-->  its own MongoDB
     docker-orchestrator  -->  Docker daemon  (attack step returns a mock)
     repo_check (CLI), scripts/ (CLI), test_1 (CLI), enhanced_api.py, attack_simulation_api.py
```

## Data flow

### Analysis and healing (the path that works)

1. The browser serialises the canvas to an architecture object: `metadata`, `nodes`, `connections`,
   `network_zones`. Each node carries `name`, `type` and `properties.component_type`.
2. The browser posts it directly to the rule-based backend. There is no proxy through Next.js; the URL is
   hardcoded per component (`http://localhost:5000/api/...`).
3. `backend/rules/security_scanner.py` runs the three rule engines and computes a risk score
   (0.6 x average CVSS + 0.4 x severity-weighted; every MITRE technique counts as a flat 5.0).
4. For healing, `_generate_healed_architecture` (`security_agent_rulebased.py:383`) appends canned security
   nodes chosen by keywords in finding titles; the risk reduction comes from a fixed table (40/55/65/75%).
5. The response is rendered in the browser. Healing results are not persisted.

### Attack flow

`app/utils/agentService.ts` posts to `/validate-attack` and `/correct-architecture`, base URL from
`NEXT_PUBLIC_AGENT_API_URL` or `http://localhost:8080/api`. On any error it substitutes hardcoded results.
`SecurityDashboard.tsx` reads the same environment variable but defaults to port 5000, so the two callers
disagree unless the variable is set.

### Persistence

- Primary store: browser `localStorage` (architectures, versions under key `architecture_versions`).
- Secondary store: MongoDB through four Next.js route handlers. Only `POST /api/architectures` and
  `POST /api/attacks` are ever called by the UI, both fire-and-forget. Nothing is read back from MongoDB.

## API surface

### Rule-based backend (the current one)

| Method | Path | Behaviour at baseline |
|---|---|---|
| GET | `/`, `/health` | Works (**Ran**) |
| POST | `/api/analyze` | Works (**Ran**, 200) |
| POST | `/api/heal` | Works (**Ran**, 200) |
| POST | `/api/validate-attack` | HTTP 500, argument-count `TypeError` (**Ran**) |
| POST | `/api/correct-architecture` | Same defect at line 722 (**Read**) |
| POST | `/api/vm-attack-scenarios` | 200, three mock scenarios (**Ran**) |
| POST | `/api/vm-attack-execute` | Mock result; passes an id where the real engine expects an object (**Read**) |
| GET | `/api/vm-attack-status/{id}` | Stub, always `completed` (**Read**) |
| POST | `/api/combined-analysis` | Same id-versus-object defect (**Read**) |
| POST | `/api/generate-architecture` | Keyword-matched canned templates (**Read**) |
| POST | `/api/analyze-case-studies` | Fabricated incidents (**Read**) |
| GET | `/api/analysis-options` | Static (**Read**) |
| POST | `/api/healing-report/pdf` | Does not exist: 404 (**Ran**) |

### LLM backend

`/api/validate-attack`, `/api/correct-architecture`, `/heal` (no `/api` prefix), `/api/healing-report/pdf`,
`/api/generate-architecture`, `/api/analyze-case-studies`, `/api/enhanced-validation`, `/api/attacks` (stub),
`/api/sandbox-status` (always reports unavailable), `/health`. Not started at baseline.

### Next.js route handlers

`/api/health` (GET), `/api/architectures`, `/api/attacks`, `/api/healing` (each GET/POST/PUT/DELETE). No
authentication; `user_id` defaults to `sample_user_123`.

### Auth backend

`POST /auth/request-otp`, `/auth/verify-otp`, `/auth/owner-signup` (registered twice),
`/auth/employee-signup` (always 401), `/auth/verify-referral`, `GET /auth/me`, `GET /health`.

## Competing and duplicate implementations

| What | Copies | Note |
|---|---|---|
| Analysis backend | `security_agent.py` and `security_agent_rulebased.py` | Four endpoints exist in both with different request and response shapes |
| VM attack API | `security_agent_rulebased.py` and `enhanced_api.py` | Only `enhanced_api.py` calls the real engine correctly |
| `/api/simulate-attack` | `enhanced_api.py` and `attack_simulation_api.py` | Both prototypes |
| Port 8080 | `security_agent.py`, `enhanced_api.py`, `attack_simulation_api.py` | Cannot run together |
| `enhanced_vm_attack_engine.py`, `vm_components.py` | Root and `backend/api/` | Byte-identical |
| `attack_simulation.py` | Root (809-line engine) and `backend/api/` (46-line stub) | Different files with the same name; the stub breaks the engine import |
| `at.json` attack catalog | `public/`, `client/.../public/`, `client/.../app/` | Byte-identical; only the app's `public/` copy is served |
| Component registry | `componentRegistry.ts`, `componentRegistryOld.ts`, `componentRegistry.backup.ts`, `component_json/*.json` | Only the first is live |
| VM attack UI | `VMAttackModal.tsx` and four orphaned files at the repo root | Root files are imported by nothing |
| Node schema | `node.type` (simulation engine) versus `node.properties.component_type` (rule engines) | The two halves read different fields |

## Data models

### Architecture object (wire format)

`metadata` (company name, type, created date, security level, description), `nodes[]` (`id`, `type`, `name`,
`properties`, `position`), `connections[]` (`id`, `source`, `target`, `type`, `properties` with `protocol`
and `encrypted`), `network_zones[]`. The connection modal also stores `edge.data.enhanced_config` in the
browser; the MongoDB schema has no such field.

### MongoDB, main app (`client/src/my-next-app/lib/models/`)

| Model | Contents |
|---|---|
| `ArchitectureStorage` | Versions array of nodes, connections, network zones; auto-save data |
| `AttackSimulation` | Configured attack and target architecture |
| `SelfHealing` | Healing results (never written by the UI) |

Models are registered without a re-registration guard, which risks `OverwriteModelError` on hot reload
(**Inferred**).

### MongoDB, auth backend

`User`, `Company`, `Otp` (SHA-256 hash of a six-digit code, five-minute expiry). Separate connection using
`MONGODB_URL`; a different variable name from the main app's `MONGO_URI`.

### Static data

- Attack catalog `at.json`: 20 attacks (ATK001 to ATK020), 19 distinct MITRE technique ids, each with a
  typed parameter-form specification.
- Component profiles `vm_components.py`: six hardcoded profiles with fictional vulnerabilities, accounts and
  data assets.
- Rule tables in `backend/rules/`: 22 OWASP rules, 17 STRIDE templates, 25 MITRE techniques, 20-attack
  validation catalog.

## Configuration as found

Almost nothing is configurable. Hosts, ports and CORS origins are literals in source. Environment variables
in use: `MONGO_URI`, `DB_NAME`, `NODE_ENV` (main app; the file sits at the repo root where Next.js does not
load it), `NEXT_PUBLIC_AGENT_API_URL` (optional), `MONGODB_URL`, `JWT_SECRET`, `EMAIL_USER`, `EMAIL_PASS`
(auth backend; no env file exists), `GITHUB_TOKEN` (repository scanner). The Groq key was a literal in
source rather than an environment variable.
