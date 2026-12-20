# Deploying to Vercel

Two Vercel projects, deployed from the CLI (`vercel deploy --prod` in each folder):

| Project | Folder | URL |
|---|---|---|
| `insightx` (Next.js web app) | `client/src/my-next-app` | https://insightx-one.vercel.app |
| `insightx-api` (FastAPI) | `backend` (entry: `backend/index.py`) | https://insightx-api-eight.vercel.app |

The Docker attack lab runs on a GCP VM behind `https://insightx.voidcraft.work`; see `deploy/gcp-lab/README.md`.

## How access is enforced

1. **Sign-in (Clerk, Vercel Marketplace, Hobby plan).** `proxy.ts` requires a signed-in user on
   every page and route except the landing page (`/` exactly; the builder is at `/app`), `/sign-in`,
   `/sign-up`, `/privacy`, `/terms`, `/api/health`, `/api/csp-report` and security.txt. Signed-out API calls
   get 401 JSON. After sign-in or sign-up without a `redirect_url`, Clerk opens `/app` (`app/layout.tsx`).
   A Vercel deployment without Clerk keys refuses every request (`lib/authConfig.ts`).
2. **The browser never calls the API directly.** `NEXT_PUBLIC_API_URL=/backend/api` points the UI at
   `app/backend/[...path]/route.ts`, which forwards to `BACKEND_URL` with a 60-second, single-use signed token (`X-Gateway-Token`, signed with `BACKEND_SHARED_SECRET`)
   (`BACKEND_SHARED_SECRET`) and `X-User-Id` (the Clerk user).
3. **The API refuses requests without the secret** (401), except `/`, `/health` and `/ready`.
   Rate limits (general and AI) are keyed per signed-in user.
4. **Saved data is per user.** The `/api/architectures|attacks|healing` routes take the user id from
   the Clerk session, never from the request.

## Environment variables

Web app: `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` (provisioned by the Clerk integration),
`NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in`, `NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up`,
`NEXT_PUBLIC_API_URL=/backend/api`, `BACKEND_URL`, `BACKEND_SHARED_SECRET` (sensitive).
Live lab: `LAB_URL=https://insightx.voidcraft.work`, `LAB_SHARED_SECRET` (sensitive; same value as on the VM).
The UI calls `/lab/lab/*`, which `app/lab/[...path]/route.ts` forwards with a signed token (`X-Gateway-Token`, signed with `LAB_SHARED_SECRET`) and the Clerk user id.
Optional: `MONGO_URI`, `DB_NAME` (not set: saves stay in the browser).

API: `BACKEND_SHARED_SECRET` (same value), `AZURE_OPENAI_*` (sensitive), `AI_DAILY_REQUEST_LIMIT`,
`AI_RATE_LIMIT_PER_MINUTE`, `RATE_LIMIT_PER_MINUTE`, `LOG_LEVEL`.

To rotate the shared secret, set a new value in both projects and redeploy both.

## Known limits

- Rate limits and the AI daily cap are in memory, so they apply per function instance, not globally.
  The hard cap on spend is the tokens-per-minute quota on the Azure OpenAI deployment; keep it low.
- The Clerk instance is a development instance ("Development mode" badge, capped user count).
  For a real launch, create a production instance with your own domain.
- Attack-simulation run history (`/api/vm-attack-status`) is per instance and may come back empty.
