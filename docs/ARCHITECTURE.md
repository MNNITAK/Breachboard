# Architecture

Current state on branch `production-hardening`. The architecture as originally found is described in
`baseline/ARCHITECTURE.md`.

## Overview

```
                 browser
                    │
        ┌───────────┴────────────┐
        │  Web app (Next.js)     │  :3000
        │  canvas, dialogs,      │
        │  localStorage saves    │
        └───┬───────────────┬────┘
            │ fetch         │ fetch (same origin)
            ▼               ▼
  ┌──────────────────┐   ┌────────────────────────┐
  │ Rule-based API   │   │ Next.js API routes     │
  │ (FastAPI) :8000  │   │ /api/architectures ... │
  │ stateless        │   └───────────┬────────────┘
  └──────────────────┘               ▼
                              MongoDB (optional)
```

Two processes are required: the web app and the rule-based API. MongoDB is optional; without it, saved
architectures live in the browser's localStorage and the persistence routes answer 503.

Not part of the product path: the optional LLM service (`backend/api/security_agent.py`, port 8080), the
auth pair (`backend-auth` on 4000 and `frontend-auth`), the Docker lab, and `repo_check`.

## Web app (`client/src/my-next-app`)

A single client-rendered page.

| Part | Location | Role |
|---|---|---|
| Page shell and state | `app/ArchitectureBuilder.tsx` | Owns nodes, edges, open dialogs, notices |
| Canvas | `app/components/flow/` | React Flow canvas, custom node, sidebar, connection dialog |
| Component library | `app/utils/componentRegistry.ts`, `app/catalog/` | 225 component definitions with configuration forms; the list itself is `backend/rules/taxonomy.py` (see `COMPONENT_CATALOG.md`) |
| Zones | `app/utils/zones.ts`, `app/components/flow/ZoneNode.tsx` | Trust-boundary frames on the canvas and zone membership |
| Templates | `app/utils/architectureTemplates.ts` | 6 starter diagrams |
| Conversion | `app/utils/architectureConversion.ts` | Canvas state to the API's architecture JSON and back (one implementation, shared by all dialogs) |
| API client | `app/config/api.ts` | Base URL from `NEXT_PUBLIC_API_URL`; `postJson` with timeout and typed errors |
| Dialogs | `app/components/` | Security dashboard, attack flow, simulation, healing, case studies, versions, quick start |
| Persistence | `app/utils/architectureStorage.ts`, `app/api/*`, `lib/models/*` | localStorage first; optional MongoDB through API routes |

When a backend call fails the UI shows the error. There is no offline fallback that fabricates results.

## Rule-based API (`backend/`)

```
request ─> middleware (request id, body limit, rate limit, timing, CORS)
        ─> validation (pydantic: ids unique, size limits)
        ─> normalisation (_arch_dict: component type, safe defaults, drop dangling connections)
        ─> rule engines / hardening / simulation
        ─> JSON (or PDF)
```

| Module | Role |
|---|---|
| `api/security_agent_rulebased.py` | HTTP layer: endpoints, validation, error model, limits |
| `api/config.py` | Settings from environment variables |
| `rules/owasp_rules.py` | 22 OWASP Top 10 checks |
| `rules/stride_rules.py` | STRIDE threat templates applied per node and connection |
| `rules/mitre_attack_mapper.py` | 25 MITRE ATT&CK techniques |
| `rules/security_scanner.py` | Runs the three engines, computes the risk score and recommendations |
| `rules/matching.py` | Whole-token keyword matching used by every rule (cached) |
| `rules/attack_simulator.py` | Feasibility model for 25 named attacks |
| `api/hardening.py` | Hardened-architecture proposals; attack-specific corrections derived from the attack catalog |
| `api/attack_simulation.py`, `enhanced_vm_attack_engine.py`, `vm_components.py` | Model-based attack simulation over six reference component profiles |
| `api/reporting.py` | PDF report (reportlab) |
| `api/starters.py` | Starter templates, illustrative breach patterns |

Design points:

- **Deterministic.** No model calls, no randomness, no network. The same diagram gives the same result,
  including stable ids for proposed nodes.
- **Stateless.** The only in-process state is the rate limiter and the last 200 simulation summaries.
  Rule engines are created per scan because they accumulate findings on the instance; sharing them across
  concurrent requests mixed results between callers.
- **Computed, not asserted.** Heal reports the risk score before and after by re-scanning its own
  proposal. Attack correction re-validates the corrected architecture to decide `prevented`.
- **Two kinds of control.** A control is either a component on the diagram (WAF, SIEM) or a practice
  recorded on the nodes it protects in `properties.security_controls` (input validation, account lockout).

### How feasibility is decided

For a named attack the model checks, in order: a target component type is present; the OWASP categories
the attack depends on were found by the scan; any special condition holds (for example unencrypted
connections); and fewer than 70% of the attack's blocking controls are present.

### How risk is scored

`0.6 x average CVSS of findings + 0.4 x severity-weighted count`, scaled to 0-100. It is a relative
indicator for comparing versions of a diagram, not a calibrated probability.

## Data model

The architecture JSON exchanged between UI and API is described in `API_DOCUMENTATION.md`. MongoDB
collections are described in `DATABASE.md`.

## What is deliberately not here

- No queue, cache or worker: analysis of a 60-node diagram takes tens of milliseconds.
- No microservices: one API process serves every analysis endpoint.
- No LLM in the request path: see `PRODUCTION_ROADMAP.md` (P3) for where one would add value and under
  what guardrails.
