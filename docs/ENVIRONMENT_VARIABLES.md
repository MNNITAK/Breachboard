# Environment variables

No value is required to run the main app and the rule-based API locally. Each component has a
`.env.example` next to it. Real `.env` files are git-ignored; never commit one.

## Rule-based API (`backend/.env.example`)

| Variable | Default | Purpose |
|---|---|---|
| `API_HOST` | `127.0.0.1` | Bind address. Use `0.0.0.0` only behind a proxy or in a container |
| `API_PORT` | `8000` | Port. 5000 is avoided because macOS AirPlay Receiver uses it |
| `CORS_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` | Comma-separated browser origins allowed to call the API |
| `LOG_LEVEL` | `INFO` | Python log level |
| `RATE_LIMIT_PER_MINUTE` | `120` | POST requests per client address per minute; `0` disables |
| `MAX_NODES` | `500` | Largest diagram accepted |
| `MAX_CONNECTIONS` | `2000` | Largest diagram accepted |
| `MAX_BODY_BYTES` | `2000000` | Largest request body |
| `AZURE_OPENAI_ENDPOINT` | empty | e.g. `https://<resource>.openai.azure.com`. AI features are off unless this, the key and the deployment are set |
| `AZURE_OPENAI_API_KEY` | empty | Secret. Put it in `backend/.env` (git-ignored), never in the repository or the web app |
| `AZURE_OPENAI_DEPLOYMENT` | empty | The deployment name in Azure AI Foundry, not the model name. Verified with `gpt-5.6-luna` |
| `AZURE_OPENAI_API_VERSION` | `2024-02-01` | REST API version |
| `AI_MAX_OUTPUT_TOKENS` | `4000` | Upper bound per model call. Reasoning models (gpt-5.x, o-series) count hidden reasoning against it; only tokens used are billed |
| `AI_TIMEOUT_SECONDS` | `45` | Per attempt; 3 attempts on timeouts, 429 and 5xx |
| `AI_DAILY_REQUEST_LIMIT` | `300` | Hard cap on model calls per UTC day per process; `0` disables the cap |
| `AI_RATE_LIMIT_PER_MINUTE` | `10` | AI calls per client address per minute |

The client adapts to the deployment's request format on its own: it sends `max_completion_tokens` and
falls back to `max_tokens` for older models, and stops sending `temperature` if the model accepts only
the default. Each adjustment is logged once.

## Docker Compose

| Variable | Default | Purpose |
|---|---|---|
| `BIND_ADDRESS` | `127.0.0.1` | Host address the published ports bind to. Set `0.0.0.0` only behind a firewall or proxy |
| `NEXT_PUBLIC_API_URL`, `CORS_ORIGINS`, `MONGO_URI`, `DB_NAME`, `LOG_LEVEL`, `RATE_LIMIT_PER_MINUTE` | as below | Passed through to the services |

## Main web app (`client/src/my-next-app/.env.example`, copy to `.env.local`)

| Variable | Default | Purpose |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | `http://localhost:8000/api` | Base URL of the rule-based API as seen by the browser. Baked in at build time |
| `MONGO_URI` | unset | Optional MongoDB connection string for server-side persistence. Without it, saves stay in the browser and the persistence routes answer 503 |
| `DB_NAME` | unset | Database name. If unset, the database named in `MONGO_URI` is used |

`MONGO_URI` must live in the app directory's `.env.local`, not the repository root: Next.js only loads env
files from its own project root.

## Optional LLM service (`backend/api/security_agent.py`)

| Variable | Default | Purpose |
|---|---|---|
| `GROQ_API_KEY` | none, required | Groq API key. The service exits at startup without it |
| `LLM_API_HOST` | `127.0.0.1` | Bind address |
| `LLM_API_PORT` | `8080` | Port |
| `CORS_ORIGINS` | `http://localhost:3000` | Allowed origins |

## Auth service (`backend-auth/.env.example`)

| Variable | Default | Purpose |
|---|---|---|
| `MONGODB_URL` | none, required | MongoDB connection string |
| `JWT_SECRET` | none, required | At least 32 random characters (`openssl rand -hex 32`). Startup fails without it |
| `EMAIL_USER`, `EMAIL_PASS` | none | Gmail account and app password used to send one-time codes |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `EMAIL_FROM` | unset, `587`, `false`, `EMAIL_USER` | Optional: send through any SMTP server instead of Gmail. With `SMTP_HOST` set, the Gmail credentials are optional |
| `CORS_ORIGINS` | `http://localhost:3000,http://localhost:3001` | Allowed origins |
| `PORT` | `4000` | Port |

## Auth frontend (`frontend-auth/.env.example`)

| Variable | Default | Purpose |
|---|---|---|
| `NEXT_PUBLIC_AUTH_API_URL` | `http://localhost:4000/auth` | Base URL of the auth service |

## Repository scanner (`repo_check/.env`)

| Variable | Purpose |
|---|---|
| `GITHUB_TOKEN` | Personal access token. Needs repository write scope only if you use the "push fixes" option, which now creates a private repository |

## Credentials that must be rotated

Three credentials were committed to this repository before this work and remain in its git history:
the MongoDB Atlas connection string (`.env.local`), a GitHub personal access token (`repo_check/.env`) and
a Groq API key (`test_1/.env` and three source files). Removing them from the files does not make them
safe. Revoke and reissue all three, then put the new values only in untracked `.env` files.
