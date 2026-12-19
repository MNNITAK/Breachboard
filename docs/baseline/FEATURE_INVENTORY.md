# InsightX feature inventory

Baseline snapshot dated 2026-11-21. This document lists every feature as found, before any fixes. Fixes are
tracked in `PRODUCTION_ROADMAP.md`. Evidence labels (**Ran**, **Read**, **Inferred**) are defined in
`PROJECT_OVERVIEW.md`.

Status vocabulary:

- **works**: does what it says.
- **partly**: core works, with defects listed.
- **simulated**: returns canned, static or fabricated output presented as a real result.
- **broken**: fails when used.
- **dead**: code exists but nothing reaches it.

`APP` means `client/src/my-next-app`.

## Main app: builder

| Feature | Status | Detail | Evidence |
|---|---|---|---|
| Component library | works | 57 components in 7 source groups; search, expand, drag. 22 components appear twice because three extra sidebar groups are filtered views. The file's own comment says 56. | `APP/app/utils/componentRegistry.ts` (**Read**) |
| Canvas | partly | Drag-drop, connect, minimap, 20 px snap. No way to delete one node or edge (`deleteKeyCode={null}`). Drop position ignores pan and zoom. Duplicate edges allowed. | `APP/app/components/flow/FlowCanvas.tsx:107-146, 209-212, 376` (**Read**) |
| Node properties panel | works | Form generated from each component's configuration schema. | `APP/app/ArchitectureBuilder.tsx:327-508` (**Read**) |
| Connection configuration | partly | Four tabs, four connection types, five attack-vector flags. Never reads the saved config, so it opens with defaults and leaks state between edges. Clicking an edge also opens a second, older editor. | `APP/app/components/flow/EnhancedConnectionModal.tsx`; `ArchitectureBuilder.tsx:529, 1216` (**Read**) |
| Templates | partly | Six templates of 10 to 14 nodes. Six component types they use are missing from the library. The "simple" filter matches nothing. | `APP/app/utils/architectureTemplates.ts` (**Read**) |
| Save | partly | Works to `localStorage`; every save creates a new entry. The MongoDB write fails and is swallowed. | `APP/app/utils/architectureStorage.ts:179, 381-388, 435` (**Read**; DB failure **Ran**) |
| Load | works | From `localStorage` only; no update or delete. | `architectureStorage.ts` (**Read**) |
| Export JSON | works | Downloads the diagram. | `architectureStorage.ts` (**Read**) |
| Import from file, auto-save, auto-layout | dead | Implemented, no UI. | `architectureStorage.ts` (**Read**) |
| Versions | partly | `localStorage` snapshots using `prompt()`. Compare is an alert reading "coming soon". | `APP/app/components/ArchitectureVersioning.tsx:90` (**Read**) |
| Auto-save after template, AI or heal | broken | Saves the previous canvas (stale closure) and blocks with `alert()`. | `ArchitectureBuilder.tsx:1130, 1197, 1457` (**Read**) |
| Clear | works | Clears the whole canvas. | `ArchitectureBuilder.tsx` (**Read**) |
| Production build | broken | Type error stops `next build`. | `ArchitectureBuilder.tsx:1228` (**Ran**) |

## Main app: analysis features

| Feature | Status | Detail | Evidence |
|---|---|---|---|
| Security Analysis dashboard | works | Five tabs over `POST /api/analyze`. Depends on a backend that cannot bind its default port on macOS. | `APP/app/components/SecurityDashboard.tsx:103`; endpoint 200 in about 4 ms (**Ran**) |
| Heal Architecture | works | Scan, add canned security nodes, side-by-side accept or reject. | `APP/app/components/healing/HealingModal.tsx:130`; endpoint 200 in about 2 ms (**Ran**) |
| PDF report | broken | Calls a route that does not exist on port 5000 (404). The button is only visible if the modal is reopened. A second PDF button is an alert stub. | `HealingModal.tsx:175-231`; `HealingComparisonView.tsx:371-372`; 404 (**Ran**) |
| AI Suggestion | simulated | On the rule-based backend it is keyword-matched canned templates, not a model. | `security_agent_rulebased.py:1220` (**Read**) |
| Case Studies | simulated | Fabricated incidents with invented identifiers and counts. | `security_agent_rulebased.py:1356` (**Read**) |
| Cyber Attacks | simulated | 20 attacks from `at.json`. Backend endpoints return 500, and the client replaces any failure with a hardcoded result shown as real. Multi-type node filters match nothing; pickers show raw node ids. | `APP/app/utils/agentService.ts:49-53, 73-77, 128-245`; `AttackSimulationModal.tsx:389, 407`; 500 (**Ran**) |
| VM Attack Sim | simulated | Three hardcoded scenarios and a canned result with fixed timestamps. "Canvas Updated" message is shown but nothing is passed back to the canvas. | `APP/app/components/VMAttackModal.tsx:112, 372-378`; mock engine load (**Ran**) |
| Virtual Sandbox button | dead | Opens the same modal as VM Attack Sim. | `ArchitectureBuilder.tsx:159, 177` (**Read**) |
| 3D network view | dead | Imported by nothing; calls a route that does not exist. | `APP/app/components/virtual-sandbox/NetworkVisualization3D.tsx` (**Read**) |
| Docker sandbox modal | dead | Imported by nothing; calls `/api/sandbox/*`, which no server defines. | `APP/app/components/virtual-sandbox/VirtualSandboxModal.tsx` (**Read**) |
| Database test panel | partly | Development-only panel; pulls server-only modules into a client component. | `APP/app/components/DatabaseTestPanel.tsx:54, 60` (**Read**) |

## Main app: persistence routes

| Route | Status | Detail | Evidence |
|---|---|---|---|
| `GET /api/health` | works | Reports the database as unhealthy. | **Ran** |
| `/api/architectures` | broken | 500: `MONGO_URI` not defined. | **Ran** |
| `/api/attacks` | broken | Same cause (**Inferred**: same connection helper). | `APP/app/api/attacks` (**Read**) |
| `/api/healing` | dead | Never called by the UI. | `APP/app/api/healing` (**Read**) |

## Rule-based backend

| Feature | Status | Detail | Evidence |
|---|---|---|---|
| OWASP rules | works | 22 rules with fixed CVSS and CWE. Keyword matching misfires. | `backend/rules/owasp_rules.py` (e.g. line 547) (**Read**) |
| STRIDE rules | works | 17 threat templates. | `backend/rules/stride_rules.py` (**Read**) |
| MITRE mapping | works | 25 techniques, 13 tactics; T1041 is always appended. | `backend/rules/mitre_attack_mapper.py` (**Read**) |
| Risk score | works | Formula in `security_scanner.py`. | **Read** |
| Compliance status | simulated | Six keyword checks labelled PCI-DSS; NIST is the same number; ISO 27001 is that number x 0.9. | `backend/rules/security_scanner.py:326` (**Read**) |
| Attack validation | broken | HTTP 500 on both endpoints. | `security_agent_rulebased.py:644, 722`; `backend/rules/attack_simulator.py:256` (**Ran**) |
| VM attack engine | simulated | Real engine fails to import; mock substituted. | `backend/api/enhanced_vm_attack_engine.py:28-92` (**Ran**) |
| VM attack status | simulated | Always `completed`, 100%. | `security_agent_rulebased.py:1140` (**Read**) |

## LLM backend (not started at baseline)

| Feature | Status | Detail | Evidence |
|---|---|---|---|
| Attack validation and correction | works (**Read** only) | LangGraph, two and three model calls. `"prevented": True` is hardcoded. | `backend/api/security_agent.py:1005, 1046, 1099` |
| Heal | works (**Read** only) | Three sequential model calls. Path is `/heal`, without `/api`. | `security_agent.py:1113` |
| PDF healing report | works (**Read** only) | Re-runs three model calls, renders with reportlab. | `security_agent.py:1378` |
| Generate architecture | works (**Read** only) | One model call, then type coercion. | `security_agent.py:1620` |
| Case studies | simulated | Falls back to fabricated incidents; no dataset exists. | `security_agent.py:592-719` |
| Attack persistence | simulated | POST returns a fake session id; GET returns an empty list. | `security_agent.py:2128, 2153` |
| Sandbox | dead | `import sandbox` fails; no such module in the repo. | `security_agent.py:41-48` |

## Other modules

| Feature | Status | Detail | Evidence |
|---|---|---|---|
| Root simulation engine | works (**Read** only) | Deterministic lookup against six static profiles; only reachable through unused prototypes. | `attack_simulation.py`, `vm_components.py` |
| `enhanced_api.py` | partly | Correct engine caller; `/api/combined-analysis` calls a method that does not exist. | `enhanced_api.py:311` (**Read**) |
| `attack_simulation_api.py` | dead | Prototype, no CORS, unused. | **Read** |
| Email OTP signup | works (**Read** only) | Sends a code, creates user and company, returns a JWT. No login for existing users. | `backend-auth/src/` |
| Post-signup redirect | broken | Goes to `/dashboard`, which does not exist. | `frontend-auth/app/otp-verification/page.tsx` (**Read**) |
| Employee signup endpoint | broken | Always 401. | `backend-auth/src/controllers/employeeController.ts:18` (**Read**) |
| Token check `/auth/me` | broken | Signing and verification use different secrets (**Inferred** from import order). | `authController.ts:12`, `authMiddleware.ts:20` |
| Docker orchestrator: containers and networks | works (**Read** only) | Real Docker SDK calls. Not run: Docker not installed. | `docker-orchestrator/orchestrator.py:55, 285-296, 359` |
| Docker orchestrator: attack step | simulated | Returns a mock module and canned impact text. | `orchestrator.py:568-601` (**Read**) |
| Strategy module | broken | Imports a class name that does not exist. | `docker-orchestrator/strategy_implementation.py:20` (**Read**) |
| Lab images | partly | Web server and database would build; firewall and workstation reference missing files. | `docker-components/*/Dockerfile` (**Read**) |
| Attack scripts | dead | Real port-scan, brute-force and SQL-injection code; never invoked. | `attack-scripts/` (**Read**) |
| Repository scanner | partly | 500 regex patterns over a cloned repo; the auto-fix corrupts non-Python files. | `repo_check/main.py:1194-1222, 1391-1408` (**Read**) |
| Incident-data pipeline | broken | Download URLs are placeholders; no data present. | `scripts/download_dbir_and_vcdb.py:16-17` (**Read**) |
| Tests | dead | No assertions in any test file. | root `test_*`, `backend/test_attack_workflow.py` (**Read**) |

## README claims with no implementation

eBPF process-level firewall, live container deployment from the UI, real penetration testing, real-time
monitoring and telemetry, defence agents, executive and compliance reports, "2000+ security patterns" in the
product path, and 3D visualisation in the running app.
