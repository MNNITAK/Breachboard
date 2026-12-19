# InsightX Architecture Builder (web app)

The browser front end of InsightX: draw an IT architecture on a canvas, then send it to the
analysis backend for rule-based security analysis, healing suggestions and model-based attack
simulation.

## Run it

```bash
cp .env.example .env.local      # then edit if your backend is not on localhost:8000
npm install
npm run dev                     # http://localhost:3000
```

The analysis features need the InsightX backend (FastAPI) running. Its location comes from
`NEXT_PUBLIC_API_URL` (default `http://localhost:8000/api`). Without the backend the builder
itself still works; each analysis screen shows an error instead of results. The app never
substitutes made-up results for a failed backend call.

## Configuration

| Variable | Required | Purpose |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | no | Base URL of the analysis backend, including `/api`. Default `http://localhost:8000/api`. |
| `MONGO_URI` | no | Enables server-side persistence (`/api/architectures`, `/api/attacks`, `/api/healing`). Without it those routes answer `503` and saves stay in the browser. |
| `DB_NAME` | no | Database name to use with `MONGO_URI`. |

`.env.local` is ignored by git. Never commit real connection strings.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm test` | Unit tests (Vitest, no browser or database needed) |
| `npm run test:e2e` | Browser smoke test in headless Chrome against a running dev server (see `scripts/e2e-smoke.mjs`) |

## What is in the UI

- **Component library**: defined in `app/utils/componentRegistry.ts`; search, expand, drag onto the canvas.
- **Canvas** (React Flow): drag to place, connect handles to link, click to select, `Delete`/`Backspace`
  to remove the selection. Duplicate and self connections are refused.
- **Properties panel**: per-component settings generated from the registry.
- **Connection settings**: click a connection to configure type, encryption, type-specific details
  and known weaknesses. Stored on the connection as `enhanced_config`.
- **Templates**: six starter architectures (`app/utils/architectureTemplates.ts`).
- **Save / Load / Export / Versions**: stored in the browser (localStorage); Export downloads JSON.
  When `MONGO_URI` is set, Save also mirrors to MongoDB on a best-effort basis.
- **Security Analysis, Heal Architecture (with PDF report), Cyber Attacks, VM Attack Sim,
  AI Suggestion, Case Studies**: thin clients over the backend endpoints below.

## Backend endpoints used

All are `POST` under `NEXT_PUBLIC_API_URL`:

| Path | Called from |
|---|---|
| `/analyze` | `app/components/SecurityDashboard.tsx` |
| `/heal` | `app/components/healing/HealingModal.tsx` |
| `/healing-report/pdf` | `app/utils/healingReport.ts` |
| `/validate-attack`, `/correct-architecture` | `app/utils/agentService.ts` |
| `/vm-attack-scenarios`, `/vm-attack-execute` | `app/components/VMAttackModal.tsx` |
| `/generate-architecture` | `app/components/ai-suggestion/AISuggestionModal.tsx` |
| `/analyze-case-studies` | `app/components/case-study/CaseStudyAnalysisModal.tsx` |

The request helpers and error handling live in `app/config/api.ts`; the canvas-to-JSON
conversions in `app/utils/architectureConversion.ts`.

## Known limits

- There is no sign-in: every visitor shares one user id for server-side persistence.
- Loading reads from browser storage only; MongoDB is written to but not read back by the UI.
- The MongoDB routes are covered by validation tests but have not been exercised against a live database.
