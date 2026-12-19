# InsightX project overview

Baseline snapshot dated 2026-11-21. This document describes the project as found, before any fixes.
Fixes are tracked in `PRODUCTION_ROADMAP.md`.

Evidence labels used throughout the baseline documents:

- **Ran**: observed by installing, building or starting the software on 2026-11-21.
- **Read**: taken from reading the source code; not exercised at runtime.
- **Inferred**: a conclusion drawn from code that was read, not directly observed.

## Purpose

InsightX is a web application for drawing a company's IT architecture as a diagram and then assessing that
diagram for security weaknesses. The user places components (servers, databases, firewalls, cloud services
and so on) on a canvas, connects them, and asks the application to:

1. analyse the design against OWASP Top 10, STRIDE and MITRE ATT&CK rules,
2. propose a "healed" design with added security controls,
3. show how a chosen attack would fare against the design.

The repository README describes a much larger product (live containers, penetration testing, eBPF
monitoring, PDF and compliance reporting). Most of that is not implemented. The README is a design document,
not a description of the code.

## Target users

Read from the UI and the README's use-case section; there is no user research or analytics in the repo.

- Students and trainees learning security architecture and threat modelling.
- Developers or small teams wanting a quick, rule-based review of a proposed design.
- Hackathon judges: the project was built for a hackathon (Hack36) over about a month, by two or three
  contributors (git log shows three author identities).

It is not usable by an organisation as found: the main app has no login, and every visitor shares one
hardcoded user id.

## Main user journeys

### 1. Draw, analyse, heal, accept

| Step | What happens | Where |
|---|---|---|
| Draw | User drags components from a sidebar of 57 onto a React Flow canvas and connects them. | `client/src/my-next-app/app/components/flow/` |
| Analyse | "Security Analysis" posts the diagram to `POST /api/analyze` on the rule-based backend. | `SecurityDashboard.tsx:103` → `backend/api/security_agent_rulebased.py:169` |
| Rules run | 22 OWASP, 17 STRIDE and 25 MITRE keyword checks produce findings, a risk score and compliance figures. | `backend/rules/` |
| Review | A five-tab dashboard shows the findings. | `SecurityDashboard.tsx` |
| Heal | "Heal Architecture" posts to `POST /api/heal`; the backend appends security nodes chosen by keyword. | `HealingModal.tsx:130` → `security_agent_rulebased.py:258` |
| Accept | A side-by-side view lets the user accept the healed design, which replaces the canvas. | `HealingComparisonView.tsx` |

Status: **Ran** for the backend half (`/api/analyze` returned 200 in about 4 ms, `/api/heal` 200 in about
2 ms, on a non-default port). The browser half was **read**, not clicked through. As documented, the journey
fails on macOS because the backend cannot bind port 5000 (see Limitations).

### 2. Attack simulation ("Cyber Attacks")

The user picks one of 20 attacks from a JSON catalog, fills a generated parameter form, and the app calls
`/validate-attack` then `/correct-architecture`, defaulting to port 8080. Any failure of those calls is
caught and replaced by a hardcoded result (score 75, and a fixed set of three added nodes: firewall, IDS,
WAF) that is shown to the user as if it were real (`app/utils/agentService.ts:49-53, 73-77, 128-245`).

Status: the frontend flow is **read**. On the rule-based backend both endpoints return HTTP 500 (**Ran**).
With only that backend running, the user sees the fabricated result (**Inferred**).

### 3. VM attack simulation

The user opens "VM Attack Sim", gets a list of scenarios from `POST /api/vm-attack-scenarios`, chooses
intensity and stealth, and executes one. The result is rendered as a timeline.

Status: **Ran**: when the backend is started the documented way, the real engine fails to import and a mock
engine supplies three hardcoded scenarios and a canned result. No virtual machine, container or network
connection is involved in any code path (**Read**).

### 4. Save and load

Save writes the diagram to browser `localStorage` and also fires a `POST /api/architectures` to MongoDB whose
failure is swallowed. Load reads from `localStorage` only. Export downloads the diagram as JSON.

Status: **Ran**: `/api/architectures` returns 500 because `MONGO_URI` is not defined for the app, so
persistence is effectively browser-only.

## Value proposition, as actually delivered

- A usable diagram builder with a broad component library and six templates.
- A fast, deterministic, offline rule-based review that needs no API key and gives the same answer every
  time for the same diagram.
- A one-click "add the missing controls" suggestion with a before/after view.

## Limitations as found

- **Does not start as documented on macOS**: port 5000 is held by AirPlay Receiver (**Ran**).
- **Production build fails** (**Ran**).
- **No authentication** in the main app; one hardcoded user (`sample_user_123`).
- **Nothing is attacked**: every "attack", "VM" and "sandbox" result is a lookup against static tables or a
  canned response.
- **Several results are fabricated**: the attack-flow fallback, the case-study incidents and their counts,
  and the "AI Suggestion" on the rule-based backend, which is keyword-matched templates.
- **Rule checks are keyword matches** on component names and types and misfire (for example `'ad'` matches
  "Load Balancer").
- **Compliance figures overstate rigour**: six keyword checks labelled PCI-DSS; the NIST figure is the same
  number and the ISO 27001 figure is that number multiplied by 0.9.
- **Live-format credentials are committed** to the repository (see `SECURITY_AUDIT.md`).
- **No tests with assertions** anywhere in the repository.
- **The auth apps, Docker lab, repository scanner and incident-data scripts are not connected** to the main
  app.

## Not verified at baseline

- No browser click-through of any journey was performed.
- Docker and MongoDB are not installed on the audit machine, so the Docker lab and the auth backend were
  not run.
- The LLM backend was not started (it needs a Groq API key and `reportlab`).
