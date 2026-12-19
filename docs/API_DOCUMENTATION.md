# API documentation

Rule-based API, `backend/api/security_agent_rulebased.py`. Default base URL `http://127.0.0.1:8000`.
Interactive docs are served at `/docs` (OpenAPI at `/openapi.json`).

All responses are deterministic: the same request gives the same result (timestamps aside).
There is no authentication; see `SECURITY.md` before exposing the service beyond localhost.

## Conventions

- Request and response bodies are JSON, except the PDF endpoint.
- Every response carries `X-Request-ID` (echoed if you send one) and `X-Response-Time-ms`.
- Limits: 500 nodes, 2,000 connections, 2 MB body, 120 POST requests per minute per client address.
  All are configurable (`ENVIRONMENT_VARIABLES.md`).

### Errors

```json
{
  "error": { "code": "invalid_request", "message": "Request body is not valid",
             "request_id": "…", "details": [{ "field": "architecture.nodes", "problem": "every node needs an id" }] },
  "detail": "Request body is not valid"
}
```

| Status | `code` | When |
|---|---|---|
| 404 | `http_error` | Unknown scenario or execution id |
| 413 | `payload_too_large` | Body over the size limit |
| 422 | `invalid_request` | Malformed JSON, missing fields, duplicate or missing node ids, over the node or connection limit |
| 422 | `http_error` | Correction requested for an attack that has no rule model |
| 429 | `rate_limited` | Over the per-minute limit; `Retry-After: 60` |
| 500 | `internal_error` | Unexpected failure. The message is generic; use `request_id` to find the log line |

## The architecture object

```json
{
  "metadata": { "company_name": "Acme", "security_level": "low" },
  "nodes": [
    { "id": "web", "type": "web_server", "name": "Web Server", "properties": {}, "position": { "x": 0, "y": 0 } }
  ],
  "connections": [
    { "id": "c1", "source": "web", "target": "db", "type": "network",
      "properties": { "protocol": "HTTP", "encrypted": false } }
  ],
  "network_zones": []
}
```

- `nodes[].id` is required and must be unique. Everything else is optional.
- The component type is read from `properties.component_type`, falling back to `type`.
  The service normalises both, so either works.
- A connection whose `source` or `target` is not a node in the diagram is ignored.
- A node may declare practice controls in `properties.security_controls`, for example
  `["input_validation"]`; the attack model honours them.
- Component types come from the catalog (`backend/rules/taxonomy.py`, 225 types; see
  `COMPONENT_CATALOG.md`). A catalog type's security roles count when rules classify the node, so
  `document_database` is treated as a database. Unknown types are still accepted and matched by name.
- Zones: a node's `properties.zone` (for example `dmz`, `private_subnet`, `internet`) places it in a
  trust zone; nodes without one take the catalog default (clients and outside services are on the
  `internet`). The service adds `trust_level` to nodes and `source_zone` / `target_zone` to every
  connection, which drives the cross-boundary and internet-exposure STRIDE rules. The web app also sends
  its zone frames in `network_zones` as `{zone_id, name, kind, trust, trust_level, internet_facing,
  bounds, components}`; the rules read the per-node zone.

## Service

| Method | Path | Purpose |
|---|---|---|
| GET | `/` | Service name and version |
| GET | `/health` | Liveness: the process is up |
| GET | `/ready` | Readiness: runs a probe scan through the rule engines |

## Analysis

### POST `/api/analyze`

Body: `{ "architecture": Architecture }`

Returns `risk_assessment` (`total_score` 0-100, `risk_level`, `severity_breakdown`, counts),
`owasp_findings[]` (`rule_id`, `title`, `severity`, `owasp_category`, `affected_components`, `cvss_score`,
`cwe_id`, `mitigation`), `stride_threats[]`, `mitre_attack_techniques[]`, `recommendations[]` and
`compliance_status`.

`compliance_status.baseline_controls` reports six presence checks (firewall, encryption in transit,
access control, monitoring, vulnerability management, declared security level). It is indicative only and
is not a PCI-DSS, NIST, ISO 27001 or GDPR assessment.

### POST `/api/heal`

Body: `{ "architecture": Architecture }`

Proposes a hardened architecture: adds the control components the findings call for and encrypts every
connection, repeating until no further control is needed.

- `healed_architecture`: `nodes`, `connections`, `metadata`, `changes_summary`. Added nodes have
  `properties.added_by = "insightx_hardening"`. Ids are stable for a given input.
- `healing_summary.overall_risk_score` and `risk_score_after`: scores before and after, the second obtained
  by re-scanning the proposal.
- `recommendations.risk_reduction`: the measured percentage drop between those two scores.
- `recommendations.estimated_total_cost` and `implementation_timeline`: rough planning figures from fixed
  bands per severity. They are not quotes.

Healing an already healed architecture changes nothing.

### POST `/api/healing-report/pdf`

Body: `{ "architecture": Architecture }`. Returns `application/pdf` with the hardening proposal.

## Attack validation

Twenty-five attacks are modelled, covering all twenty in the UI catalog (`public/attack_json/at.json`).
An attack is feasible when its target component type is present, the OWASP weaknesses it needs were found,
and fewer than 70% of its blocking controls are present.

### POST `/api/validate-attack`

Body:

```json
{ "attack": { "attack_id": "ATK003", "attack_name": "SQL Injection", "category": "", "configured_at": "", "parameters": {} },
  "architecture": Architecture }
```

Only `attack_name` drives the result; names are matched case-insensitively against the catalog.

| Field | Meaning |
|---|---|
| `modelled`, `is_valid` | `false` if the attack name has no rule model |
| `can_proceed`, `attack_possible` | The attack is feasible against this diagram |
| `security_analysis.confidence_score` | 0-100 |
| `security_analysis.reasons` | Why, step by step |
| `security_analysis.vulnerability_assessment.vulnerable_components` | Node and connection ids exposed |
| `security_analysis.controls_present` | Blocking controls already in the diagram |
| `missing_components` | Blocking controls that are absent |

### POST `/api/correct-architecture`

Same body. Adds the missing blocking controls: components become new nodes, practices are recorded in
`properties.security_controls` on the exposed nodes, and connections are encrypted when the attack depends
on plaintext traffic. The corrected architecture is then validated again.

| Field | Meaning |
|---|---|
| `new_architecture` | The corrected diagram |
| `change_summary` | Components added, components hardened, improvements |
| `attack_mitigation.was_possible` | Feasible before the correction |
| `attack_mitigation.prevented` | Not feasible after it. Computed by re-validation, never assumed |
| `attack_mitigation.risk_score_before`, `risk_score_after` | Overall risk scores |
| `implementation_guidance.deployment_steps` | Steps for the added controls |

Returns 422 if the attack has no rule model.

## Attack simulation

A model-based simulation. Each component type maps to one of six reference profiles (web server, database
server, firewall, workstation, domain controller, load balancer) with example vulnerabilities, accounts and
data assets. An attack phase succeeds against a node when the profile has a matching high-severity
vulnerability. Nothing is run against real systems, and every response says so in `simulation_note`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/analysis-options` | The three analysis modes |
| POST | `/api/vm-attack-scenarios` | Scenarios for this architecture: one per OWASP finding, plus MITRE, STRIDE and component scenarios that apply |
| POST | `/api/vm-attack-execute` | Run one scenario |
| GET | `/api/vm-attack-status/{execution_id}` | Result summary of a finished run (last 200 runs, in memory) |
| POST | `/api/combined-analysis` | Analysis plus the first three scenarios |

`/api/vm-attack-execute` body: `{ "architecture": Architecture, "attack_id": "<scenario id>", "config": { "intensity": "low|medium|high", "stealth_level": "noisy|normal|stealthy" } }`.
Returns `success`, `compromised_nodes` (node ids), `canvas_updates` (per-node `status` and
`compromise_level` for nodes that were attacked), `attack_timeline` (readable steps) and the full `result`.
Unknown `attack_id` gives 404. Runs are synchronous, so a returned run is always complete.

## Starters and patterns

### POST `/api/generate-architecture`

Body: `{ "prompt": "an online store" }` (1 to 2,000 characters).

Selects a starter template by keyword (e-commerce, healthcare, banking, otherwise a generic web
application). This is template selection, not AI generation: the response includes
`generation_method: "template"` and `matched_template` (`null` when the generic fallback was used).

### POST `/api/analyze-case-studies`

Body: `{ "nodes": [ReactFlowNode], "edges": [], "architecture_name": "" }`.

Returns breach patterns relevant to the component types present. These are general illustrative patterns,
not records from an incident database: `meta.data_source` is `"illustrative"`, each case has
`illustrative: true`, and `meta.disclaimer` states it.

## AI features (optional, Azure OpenAI)

Enabled only when `AZURE_OPENAI_ENDPOINT`, `AZURE_OPENAI_API_KEY` and `AZURE_OPENAI_DEPLOYMENT` are set
(see `ENVIRONMENT_VARIABLES.md`). Without them every route below except `/status` answers 503 and the app
works as before. The model never computes a score or finding: the copilot explains rule-engine output, and
generation drafts a diagram that the server validates against the component registry.

Model errors map to: 503 not configured, 429 per-client AI limit (`AI_RATE_LIMIT_PER_MINUTE`) or daily
budget (`AI_DAILY_REQUEST_LIMIT`) used up, 422 blocked by the provider's content filter, 502 provider
rejected the request or returned unusable output, 504 timed out after 3 attempts. Provider error bodies
are logged, never returned.

### GET `/api/ai/status`

`{ enabled, provider: "azure-openai" | null, deployment, features: ["ask", "generate-architecture"], usage_today }`.
`usage_today` counts calls and tokens since 00:00 UTC for this process. The key and endpoint are never returned.

### POST `/api/ai/ask`

Body: `{ "architecture": Architecture, "question": "1 to 1,500 chars", "history": [{ "role": "user"|"assistant", "content": "..." }] }`
(the last 6 turns are used). The server runs the rule-based analysis, gives the model a compact copy of
the findings, and returns `answer`, `cited_findings` (finding ids the answer mentions that exist in the
analysis), `unverified_references` (ids it mentions that do not; the UI shows a warning), `truncated`,
`grounding` (the analysis summary the answer was based on) and `usage` (tokens, latency).

### POST `/api/ai/generate-architecture`

Body: `{ "prompt": "3 to 2,000 chars" }`. Returns `{ architecture, adjustments, usage }` with
`architecture.metadata.generation_method: "ai"`. Unknown component types, duplicate ids and invalid
connections are dropped and listed in `adjustments`; at most 30 nodes; fewer than 2 valid nodes after one
corrective retry gives 502.

## Optional LLM service

`backend/api/security_agent.py` (port 8080, needs `GROQ_API_KEY`) offers LLM versions of validation,
correction, healing, a PDF report and architecture generation. The UI does not use it. It has not been
exercised in this round of work because no key was available.

## Next.js persistence routes

Served by the web app, not this API: `/api/health`, `/api/architectures`, `/api/attacks`, `/api/healing`.
They need `MONGO_URI` and answer 503 without it. See `DATABASE.md`.
