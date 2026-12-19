# InsightX technical audit

Baseline snapshot dated 2026-11-21. This document records the state of the project as found, before any
fixes. Fixes are tracked in `PRODUCTION_ROADMAP.md`. Evidence labels (**Ran**, **Read**, **Inferred**) are
defined in `PROJECT_OVERVIEW.md`.

## Audit environment

macOS (Darwin 25.6.0), Node 24.21.0, npm 11.19.0, Python 3.9.6. Docker and MongoDB are not installed, so the
Docker lab and the auth backend were not run. The LLM backend was not started.

## Baseline results (all **Ran**)

| Check | Command | Result |
|---|---|---|
| Install, main app | `npm ci` | Succeeds |
| Install, backend | `pip install -r backend/requirements.txt` | Succeeds, but `reportlab` and `requests` are missing from the file |
| Type-check | `npx tsc --noEmit` | 145 errors, all syntax errors in `app/utils/componentRegistry.backup.ts`; semantic errors are masked behind them |
| Lint | `npx eslint .` | 192 problems: 139 errors, 53 warnings |
| Production build | `npx next build` | **Fails**: type error at `app/ArchitectureBuilder.tsx:1228` |
| Dependency audit | `npm audit` | 19 vulnerabilities: 2 critical (`next`, `mongoose`), 11 high, 5 moderate, 1 low |
| Dev server | `next dev` | `GET /` returns 200 |
| App health route | `GET /api/health` | 200, database `unhealthy`: `MONGO_URI environment variable is not defined` |
| App data route | `GET /api/architectures` | 500 |
| Backend start as documented | `python security_agent_rulebased.py` | **Fails to bind**: port 5000 is held by macOS AirPlay Receiver; requests to it get a 403 from Apple's service |
| Backend on a free port | `uvicorn ... --port 5055` | Starts |
| `GET /health` | | 200 |
| `POST /api/analyze` | two-node test diagram | 200 in about 4 ms; 10 OWASP findings, 12 STRIDE threats, 17 MITRE techniques |
| `POST /api/heal` | same | 200 in about 2 ms |
| `POST /api/vm-attack-scenarios` | same | 200; three scenarios from the mock engine |
| `POST /api/validate-attack` | SQL injection | **500**: `validate_attack() takes 3 positional arguments but 4 were given` |
| `POST /api/healing-report/pdf` | | **404** |
| Existing tests | none runnable | No test framework and no assertions |

Timings are single local requests against a two-node diagram, not a benchmark.

## Bugs by area

### Backend

| # | Defect | Location | Evidence |
|---|---|---|---|
| B1 | Default port collides with macOS AirPlay | `security_agent_rulebased.py:1495` | Ran |
| B2 | `validate_attack` called with one argument too many, in two endpoints | `security_agent_rulebased.py:644, 722`; definition `backend/rules/attack_simulator.py:256` | Ran |
| B3 | Real VM engine cannot import; a mock with fixed output is installed silently | `backend/api/enhanced_vm_attack_engine.py:28-92, 57` | Ran |
| B4 | With the real engine loaded, execute and combined-analysis pass an id where an object is expected | `security_agent_rulebased.py:1109, 1183` | Read |
| B5 | `vm_engine is None` checks can never be true | `security_agent_rulebased.py:1028, 1054, 1090` | Read |
| B6 | PDF route missing from the backend the UI calls | | Ran |
| B7 | Loose keyword lists (`'ad'`, `'db'`, `'sql'`, `'api'`) cause false matches | `backend/rules/owasp_rules.py:547` | Read |
| B8 | T1041 appended to every analysis regardless of the diagram | `backend/rules/mitre_attack_mapper.py` (about line 703) | Read |
| B9 | Compliance figures derived from one number | `backend/rules/security_scanner.py:326` | Read |
| B10 | `get_component_by_type` defined twice; second wins | `vm_components.py:536, 653` | Read |
| B11 | Simulation engine reads `node.type`; rule engines read `properties.component_type` | | Read |
| B12 | `enhanced_api.py` calls a method that does not exist on the engine | `enhanced_api.py:311` | Read |
| B13 | LLM backend: `import sandbox` always fails; `reportlab` hard-imported but undeclared | `security_agent.py:16-21, 41-48` | Read |
| B14 | LLM graph nodes swallow exceptions into permissive defaults (`is_valid`, `can_proceed` default to true) | `security_agent.py:1030-1035` | Read |
| B15 | Raw exception text returned to clients as the HTTP 500 body | all endpoints | Ran (B2 response) |
| B16 | `sys.path` manipulation instead of a package | `security_agent.py:34-39`, `security_agent_rulebased.py:21-22`, `enhanced_vm_attack_engine.py:17` | Read |

### Frontend

| # | Defect | Location |
|---|---|---|
| F1 | Build-breaking type error | `ArchitectureBuilder.tsx:1228` (Ran) |
| F2 | Syntactically broken backup file inside the TypeScript include path | `app/utils/componentRegistry.backup.ts` (Ran) |
| F3 | Attack flow replaces any backend failure with a hardcoded result | `app/utils/agentService.ts:49-53, 73-77` |
| F4 | Two callers read the same env var with different default ports | `agentService.ts:22`, `SecurityDashboard.tsx:103` |
| F5 | All other backend URLs hardcoded to `localhost:5000` | `VMAttackModal.tsx:34`, `HealingModal.tsx:130, 179`, `AISuggestionModal.tsx:32`, `CaseStudyAnalysisModal.tsx:92` |
| F6 | No single node or edge delete | `FlowCanvas.tsx:252-268, 376` |
| F7 | Drop position ignores pan and zoom | `FlowCanvas.tsx:209-212` |
| F8 | No connection validation; duplicate edges allowed | `FlowCanvas.tsx:107-146` |
| F9 | Parent not notified when the canvas becomes empty | `FlowCanvas.tsx:304` |
| F10 | Edge click opens two editors | `ArchitectureBuilder.tsx:529, 1216` |
| F11 | Connection modal ignores its `connection` prop | `EnhancedConnectionModal.tsx` |
| F12 | Stale-closure auto-save | `ArchitectureBuilder.tsx:1130, 1197, 1457` |
| F13 | Six template component types absent from the registry | `architectureTemplates.ts` |
| F14 | Node-selector filter parsing breaks on multi-type filters; labels show raw ids | `AttackSimulationModal.tsx:389, 407` |
| F15 | Accepting the mock correction adds nodes of an unknown type | `agentService.ts:128-245` |
| F16 | VM attack "Canvas Updated" message with no canvas update | `VMAttackModal.tsx:112, 372-378` |
| F17 | Category key mismatch (`endpoints` versus `endpoint`); three categories have no colour | `FlowCanvas.tsx`, sidebar |
| F18 | Client component imports server-only Mongoose modules | `DatabaseTestPanel.tsx:54, 60` |
| F19 | `alert()`, `confirm()`, `prompt()` used for all feedback; mixed light and dark theming | throughout |
| F20 | About 85 uses of `any`; one 1,558-line component with about 25 state hooks and triplicated conversion code | `ArchitectureBuilder.tsx:1012, 1416`; `ComparisonView.tsx:40`; `HealingComparisonView.tsx:30` |

F3 to F20 are **Read**. Whether F2 and F18 break the build beyond F1 is **Inferred**.

### Database

| # | Defect | Evidence |
|---|---|---|
| D1 | `MONGO_URI` is defined only in a root file that Next.js does not load from the app directory | Ran |
| D2 | Save reports success while the database write fails (error swallowed with `console.warn`) | Read |
| D3 | Load never reads from the database; healing results never written | Read |
| D4 | Models registered without a re-registration guard | Read |
| D5 | No input validation beyond a null check; no ownership check; `user_id` defaults to a shared constant | Read |
| D6 | Connection schema lacks `enhanced_config`, so it would be dropped on save | Inferred (Mongoose strict mode) |
| D7 | No pagination on list routes, no index review, no migration tooling, no backup procedure | Read |
| D8 | Main app and auth service use different variable names and separate connections | Read |

Schema and query behaviour against a live database were **not verified**: no MongoDB was available.

### Infrastructure and repository

| # | Defect |
|---|---|
| I1 | No root `.gitignore`; 1,821 files of `backend-auth/node_modules`, compiled Python files and `.DS_Store` are tracked (2,030 tracked files in total) |
| I2 | Three environment files with credentials are tracked (see `SECURITY_AUDIT.md`) |
| I3 | No docker-compose, CI, licence, run script or root requirements file |
| I4 | Three servers claim port 8080; documentation disagrees with code about ports (5000, 8080, 8082) |
| I5 | Firewall and workstation lab images reference files that do not exist; workstation installs a package (`rdp`) that does not exist |
| I6 | Web-server lab image ships a PHP page with no PHP runtime |
| I7 | `strategy_implementation.py` imports a class name that does not exist |
| I8 | Repository layout: prototypes, tests and orphaned components loose at the root; an extra `client/package-lock.json` and `client/src/package-lock.json` confuse workspace detection (build warning, Ran) |

## Dead code

- Frontend: `VirtualSandboxModal.tsx`, `NetworkVisualization3D.tsx`, `componentRegistryOld.ts`,
  `componentRegistry.backup.ts`, `CustomNode_backup.tsx`, `ui/input.tsx`, `ui/label.tsx`, `ui/card.tsx`,
  `lib/extract-architecture.ts` (0 bytes), `app/attack_json/at.json`, `app/component_json/*.json`.
- Repo root: `CanvasNodeVisualization.tsx`, `VMAttackIntegration.tsx`, `VMAttackOption.tsx`,
  `useVMAttackAPI.ts` (import UI modules that do not exist).
- Backend: `server/main.py` and `test_1/main.py` (empty), `enhanced_api.py`, `attack_simulation_api.py`,
  the `backend/api/attack_simulation.py` stub, `strategy.py` execution functions (empty bodies).
- Auth: `backend-auth/src/api/auth.ts` (a copy of the browser client), `employeeController`, the in-memory
  OTP store.

## Dependency state

| Package set | Finding |
|---|---|
| Main app | `next` 16.0.0 and `mongoose` ^8.19.3 carry critical advisories; unused: `three`, `@types/three`, `lucide`, `uuid` |
| `frontend-auth` | `axios` installed but unused |
| `backend-auth` | Stray frontend packages (`react`, `@vitejs/plugin-react`); `node_modules` committed |
| `backend/requirements.txt` | Missing `reportlab`, `requests`; `python-multipart` declared but unused |
| Root APIs, `scripts/`, `test_1/` | No requirements file at all |

`npm audit` was run for the main app only. The auth packages and the Python dependencies were **not
audited**.

## Tests

There are no assertions anywhere: the root `test_*.py` files and `backend/test_attack_workflow.py` are
print-based scripts that need a live server (two target port 8082, which nothing listens on); the three
`test_*.js` files build objects and log them. No test framework is configured in any package. Coverage is
therefore zero and was not measured.

## Not verified at baseline

Browser click-through of any feature; the LLM backend; the auth services; the Docker lab; database behaviour;
anything under load.
