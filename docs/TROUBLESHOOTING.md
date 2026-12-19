# Troubleshooting

## The UI says it cannot reach the analysis backend

1. Is the API running? `curl http://localhost:8000/ready` should return `{"status":"ready",...}`.
2. Is the web app pointed at it? `NEXT_PUBLIC_API_URL` defaults to `http://localhost:8000/api`. It is
   compiled in at build time, so after changing it restart `npm run dev` or rebuild.
3. Is the browser origin allowed? The API accepts `http://localhost:3000` and `http://127.0.0.1:3000` by
   default. For any other origin set `CORS_ORIGINS` on the API. A CORS failure shows in the browser console,
   not in the API log.

## The API will not start: "address already in use"

Something else holds the port. On macOS, AirPlay Receiver holds 5000, which is why the default is 8000.
Find the process with `lsof -nP -iTCP:8000 -sTCP:LISTEN`, or choose another port:
`API_PORT=8010 python backend/api/security_agent_rulebased.py` and set
`NEXT_PUBLIC_API_URL=http://localhost:8010/api` for the web app.

## A request to port 5000 returns 403 with an empty body

That is macOS AirPlay Receiver answering, not InsightX. Use port 8000.

## `ImportError: reportlab requires 3.10+`

reportlab 5 does not support Python 3.9. Install from `backend/requirements.txt`, which pins a 4.x release,
or use Python 3.10 or newer.

## 429 Too Many Requests

The API allows 120 POST requests per minute per client address. Raise `RATE_LIMIT_PER_MINUTE`, or set it
to `0` for local load testing.

## 422 from the API

The body failed validation. The response lists each problem under `error.details`. Common causes: a node
without an `id`, two nodes with the same `id`, more than 500 nodes.

## 500 from the API

The response carries only a request id. Search the API's log for that id to find the stack trace.

## An attack shows as "has no rule model"

The attack name is not in the feasibility catalog (`backend/rules/attack_simulator.py`). All 20 attacks in
`public/attack_json/at.json` are modelled; a custom name needs a catalog entry.

## An attack simulation compromises nothing

The simulation maps each node's component type to one of six reference profiles. A type with no mapping
(`backend/api/vm_components.py`, `type_mapping`) is reported as "Unknown component type" in the timeline
and cannot be compromised. Add a mapping for it.

## The properties panel says "Component configuration not found"

The node's type is not in the component registry (`app/utils/componentRegistry.ts`). Nodes proposed by
the API use registry types; a hand-edited or imported file may not.

## Persistence routes return 503

`MONGO_URI` is not set for the web app. That is expected without a database; saves still work in the
browser. To enable MongoDB, put `MONGO_URI` in `client/src/my-next-app/.env.local` (not the repository
root) and restart.

## In development the page loads but nothing is interactive

Open the app at `http://localhost:3000`, not `http://127.0.0.1:3000`. Next.js 16 blocks development
resources from other hosts unless they are allow-listed.

## `npm run test:e2e` fails immediately

It drives a local Chrome. Set `CHROME_PATH` if Chrome is not at the default macOS location, and make sure
the web app is on port 3000. With the API down it still runs but checks the error paths instead.

## Docker: the web container cannot reach the API

The browser calls the API directly, so `NEXT_PUBLIC_API_URL` must be an address the user's machine can
reach (for example `http://localhost:8000/api`), not a Docker service name. Rebuild the web image after
changing it: `docker compose up --build`.

## Auth service exits at startup

It requires `MONGODB_URL` and a `JWT_SECRET` of at least 32 characters and says which is missing.

## Auth service: "Email is not configured"

Set `EMAIL_USER` and `EMAIL_PASS` (a Gmail app password), or `SMTP_HOST` and `EMAIL_FROM` for any other
SMTP server.

## Optional LLM service exits: "GROQ_API_KEY is not set"

It needs a Groq API key in the environment. The main app does not need this service.
