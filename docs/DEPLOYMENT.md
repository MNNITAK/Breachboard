# Deployment

Two processes make up the product: the web app (Next.js) and the rule-based API (FastAPI).
MongoDB is optional. The auth pair and the optional LLM service are separate and not needed.

## Local development

Requirements: Node.js 20+ (tested on 24), Python 3.9+ (tested on 3.9.6).

```bash
# 1. API (terminal 1)
python3 -m venv .venv && source .venv/bin/activate
pip install -r backend/requirements.txt
python backend/api/security_agent_rulebased.py          # http://127.0.0.1:8000

# 2. Web app (terminal 2)
cd client/src/my-next-app
cp .env.example .env.local      # then delete the MONGO_URI line unless you have a database
npm ci
npm run dev                                             # http://localhost:3000
```

Checks:

```bash
curl http://127.0.0.1:8000/ready        # {"status":"ready",...}
cd backend && pip install -r requirements-dev.txt && python -m pytest
cd client/src/my-next-app && npm run lint && npm run typecheck && npm test && npm run build
```

## Docker Compose

```bash
docker compose up --build                 # web on :3000, API on :8000
docker compose --profile db up --build    # also starts MongoDB (set MONGO_URI=mongodb://mongo:27017)
```

`NEXT_PUBLIC_API_URL` is compiled into the browser bundle, so it must be the address the user's browser
uses to reach the API, and changing it means rebuilding the web image:

```bash
NEXT_PUBLIC_API_URL=https://api.example.com/api CORS_ORIGINS=https://app.example.com docker compose up --build
```

Published ports bind to `127.0.0.1` by default. To expose them on the network, set `BIND_ADDRESS=0.0.0.0`
and put a firewall or reverse proxy in front.

Verified on Docker Desktop 29.9 (macOS, arm64): both images build, both containers report healthy, the API
runs as a non-root user on a read-only filesystem, the 34-check browser smoke test passes against the
containers, and with the `db` profile the web app connects to MongoDB 7 and the architecture routes work.

## Production layout

Use the simplest thing that works: one host or one small container service, a reverse proxy in front.

```
browser ── HTTPS ──> reverse proxy (Caddy, nginx, or the platform's load balancer)
                       ├── /        -> web  :3000
                       └── /api/*   -> api  :8000     (same origin: no CORS needed)
```

- Terminate TLS at the proxy. Serving the API under the web app's origin at `/api` removes the CORS and
  mixed-content questions; set `NEXT_PUBLIC_API_URL=/api` only if the Next.js persistence routes
  (`/api/architectures`, `/api/attacks`, `/api/healing`, `/api/health`) are routed to the web app first,
  otherwise give the API its own subdomain.
- Set `API_HOST=0.0.0.0` inside the container only; do not publish port 8000 on a public interface.
- Add rate limiting at the proxy (`SECURITY.md`, known gap 3). The web app already sends
  `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` and `Permissions-Policy`; add HSTS and a
  Content-Security-Policy at the proxy.
- The API is stateless apart from an in-memory rate limiter and the last 200 simulation summaries, so it
  can run as several replicas. The status endpoint only knows runs handled by the same replica.

The web app also deploys to Vercel without changes (set the root directory to `client/src/my-next-app` and
the three env vars). The API can run on any Python host; on Vercel it would need an entry-point wrapper,
which has not been written.

## Health checks

| Check | Use for | Healthy when |
|---|---|---|
| `GET :8000/health` | Liveness | 200 |
| `GET :8000/ready` | Readiness, container health check | 200 (runs a probe scan) |
| `GET :3000/api/health` | Web app and database | 200; `database.status` reports MongoDB separately |

## Logs and monitoring

The API logs one line per request to stdout with method, path, status, duration and request id, and a
stack trace for any unhandled error under the same id. Ship stdout to the platform's log service and
alert on 5xx rate and on `/ready` failing. No metrics endpoint or error-tracking service is configured;
adding one (for example Sentry) needs an account and is listed in `PRODUCTION_READINESS.md`.

## Rollback

Deployments are stateless images or builds, so rollback is redeploying the previous one.

- Containers: keep the previous image tag and `docker compose up -d` with it.
- Git-based platforms: redeploy or promote the previous deployment.
- There are no database migrations in this release. Stored documents are forward and backward compatible
  (one optional field, `enhanced_config`, was added to connections).

## Database backup

Only relevant if MongoDB is enabled; see `DATABASE.md`. On Atlas, enable continuous backup. Self-hosted:
`mongodump --uri "$MONGO_URI" --archive=backup.gz --gzip` on a schedule, and test
`mongorestore --archive=backup.gz --gzip` against a scratch database before relying on it.
