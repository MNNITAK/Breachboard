# InsightX backend

Two services live here. The UI needs only the first.

| Service | File | Port | Needs |
|---|---|---|---|
| Rule-based API | `api/security_agent_rulebased.py` | 8000 | nothing |
| LLM service (optional) | `api/security_agent.py` | 8080 | `GROQ_API_KEY` |

## Run the rule-based API

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r backend/requirements.txt
python backend/api/security_agent_rulebased.py     # http://127.0.0.1:8000, docs at /docs
```

Configuration is by environment variable; see `.env.example` and `docs/ENVIRONMENT_VARIABLES.md`.
The default port is 8000 because macOS AirPlay Receiver occupies 5000.

## Test

```bash
pip install -r backend/requirements-dev.txt
cd backend && python -m pytest
```

## Layout

- `rules/`: OWASP, STRIDE and MITRE ATT&CK rule engines, the scanner that combines them,
  the attack feasibility model, and `matching.py` (whole-token keyword matching).
- `api/security_agent_rulebased.py`: HTTP layer: validation, limits, errors, endpoints.
- `api/hardening.py`: proposes a hardened architecture; attack corrections come from the attack catalog.
- `api/reporting.py`: PDF hardening report.
- `api/attack_simulation.py`, `enhanced_vm_attack_engine.py`, `vm_components.py`:
  model-based attack simulation against six reference component profiles. Nothing is executed
  against real systems.
- `api/starters.py`: starter templates and illustrative breach patterns.

## Optional LLM service

```bash
pip install -r backend/requirements-llm.txt
GROQ_API_KEY=... python backend/api/security_agent.py
```

It refuses to start without a key. The UI does not call it.
