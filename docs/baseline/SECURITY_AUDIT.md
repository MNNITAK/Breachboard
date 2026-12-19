# InsightX security audit

Baseline snapshot dated 2026-11-21. This document records security findings as found, before any fixes.
Fixes are tracked in `PRODUCTION_ROADMAP.md`. Evidence labels (**Ran**, **Read**, **Inferred**) are defined
in `PROJECT_OVERVIEW.md`.

No secret value appears in this document. Findings name the variable and the file only.

Scope note: this is a code review plus a dependency audit of the main app. No penetration test, dynamic
scan or exploit attempt was performed, and the auth service was not run.

Severity scale: **Critical** (act now), **High** (fix before any deployment), **Medium**, **Low**.

## Summary

| # | Finding | Severity |
|---|---|---|
| S1 | Live-format credentials committed to the repository | Critical |
| S2 | Main app and its API routes have no authentication | High |
| S3 | Any caller can read, change or delete any user's records (IDOR) | High |
| S4 | Auth service: token signed with a known fallback secret | High |
| S5 | Auth service: weak OTP generation, no attempt limit, secrets written to logs | High |
| S6 | Backends listen on all interfaces with no authentication | High |
| S7 | Repository scanner publishes scanned code to a new public repository | High |
| S8 | Dependencies with critical advisories (`next`, `mongoose`) | High |
| S9 | No rate limiting anywhere | Medium |
| S10 | No input validation or size limits on the app's API routes | Medium |
| S11 | Internal error text returned to clients; sensitive data in logs | Medium |
| S12 | Intentionally vulnerable lab images and attack scripts in the same repository | Medium |
| S13 | Signup data and tokens handled insecurely in the browser | Medium |
| S14 | CORS configuration | Low |
| S15 | Fabricated results presented as security findings | Medium (integrity) |

## S1. Committed credentials (Critical)

Three files containing credentials are tracked in git, and there is no root `.gitignore` (**Read**, confirmed
with `git ls-files`).

| File | Variable | What it is |
|---|---|---|
| `.env.local` (repo root) | `MONGO_URI` | MongoDB Atlas connection string with embedded user and password |
| `repo_check/.env` | `GITHUB_TOKEN` | GitHub personal access token (classic format). The scanner uses it to create repositories and push, so it has write scope (**Inferred**) |
| `test_1/.env` | `GROQ_API_KEY` | Groq API key |

The same Groq key was also a literal in `backend/api/security_agent.py:62`,
`test_1/agents/check_agent.py` (about line 23) and `backend/README.md:44`.

Whether each credential is still valid was **not tested**; all three match the live format of their
provider and must be treated as compromised.

Required action, in this order:

1. **Rotate all three at the provider** (Atlas database user password, GitHub token, Groq key). This is the
   only step that removes the risk, and only the account owner can do it.
2. Remove the values from the working tree and stop tracking the files.
3. Check provider logs for unexpected use.

Removing the files from the current commit is not sufficient. The values remain in git history
(`.env.local` has been tracked since commit `97496fe`, 2025-11-07) and in every clone and fork of the public
repository. Rewriting history is optional once the credentials are rotated, and is disruptive to
collaborators.

## S2. No authentication on the main app (High)

The main app is a single page with no login, session or token (**Read**). The four Next.js route handlers
(`/api/architectures`, `/api/attacks`, `/api/healing`, `/api/health`) accept any request. The separate auth
apps are not connected to it in any way: the main app never reads the token they issue.

## S3. Insecure direct object reference (High)

The route handlers take `user_id` from the request and default it to the constant `sample_user_123`
(**Read**). There is no check that the caller owns the record, so anyone who can reach the app can list,
overwrite and delete any stored architecture, attack or healing record by supplying an id. With the default,
all visitors share one data set. This was **not exercised** because the database was unreachable at baseline.

`/api/health` also discloses whether a database URI is configured and the Node environment (**Ran**).

## S4. Auth service: signing secret (High)

`backend-auth/src/controllers/authController.ts:12` reads `JWT_SECRET` when the module loads, which happens
before `dotenv.config()` runs in `server.ts:7`, so tokens are signed with a hardcoded fallback string that
is public in the repository. `authMiddleware.ts:20` reads the variable at request time. Consequences
(**Inferred** from import order, not run): tokens are forgeable by anyone who has read the source, and
`/auth/me` rejects the service's own tokens. `employeeController.ts:6` hardcodes a third, different secret.

## S5. Auth service: one-time passwords and logging (High)

All **Read**:

- The six-digit code is generated with `Math.random`, which is not a cryptographic source.
- There is no limit on verification attempts and no rate limit on requests, so the one-million-value space
  can be brute-forced inside the five-minute window, and the endpoint can be used to send mail in bulk.
- The code is logged in plain text (`authController.ts:50`); the bearer token is logged
  (`authMiddleware.ts:28`).
- The code is stored as an unsalted SHA-256 hash, which is trivially reversible for six digits.
- The email is sent before the code is stored.
- `/auth/employee-signup` checks an in-memory store that is never written, so it always fails; it is dead
  code with its own hardcoded secret.
- There is no login path for an existing user and no logout or token revocation; tokens last two hours.

## S6. Backends exposed without authentication (High)

All four Python servers bind `0.0.0.0` and have no authentication (**Read**). On a shared network anyone can
call them. For the LLM backend this means anyone can spend the owner's Groq quota. The rule-based backend
holds no data, so its exposure is lower, but it should not listen on all interfaces by default.

## S7. Repository scanner publishes code (High)

`repo_check/main.py` (about line 1456) creates a repository with `"private": False` under the token owner
and pushes the "fixed" copy of whatever repository was scanned (**Read**). Scanning a private repository
would publish its contents. The automatic fixes are line-level string substitutions that also corrupt
non-Python files. The committed `security_report.json` includes findings on `package-lock.json`.

## S8. Dependency advisories (High)

`npm audit` on the main app (**Ran**): 19 vulnerabilities; 2 critical (`next` 16.0.0, `mongoose` ^8.19.3),
11 high, 5 moderate, 1 low. The advisories were not individually assessed for exploitability in this app.
`frontend-auth`, `backend-auth` and all Python dependencies were **not audited**.

## S9. No rate limiting (Medium)

None of the services limits request rate (**Read**): not the OTP endpoints (see S5), not the LLM endpoints
(each heal makes three model calls, so cost scales directly with request count), not the app's write routes.

## S10. Missing input validation (Medium)

- Next.js routes validate only that a body exists; arbitrary documents can be written to MongoDB (**Read**).
  Query construction was not reviewed for operator injection against a live database.
- The Python backends validate shape through Pydantic but set no limit on diagram size. Analysis cost grows
  with node and connection count, so a very large diagram is a cheap denial-of-service vector (**Inferred**;
  not measured).
- The signup form passes all fields as unencoded URL query parameters
  (`frontend-auth/app/page.tsx:22`).

## S11. Information leakage (Medium)

- Python endpoints return the raw exception message as the 500 body (**Ran**, for `/api/validate-attack`).
- The frontend logs the full architecture to the browser console on save
  (`architectureStorage.ts:427`).
- OTP and bearer token logging: see S5.

## S12. Vulnerable-by-design material (Medium)

`docker-components/` builds deliberately weak images (default passwords, remote root database access,
plaintext passwords and seeded card and identity numbers, anonymous FTP upload, permissive SSH).
`attack-scripts/` contains working port-scan, brute-force and SQL-injection code. The scripts take targets
only from the orchestrator's own containers and `localhost`; there is no option to point them at an
arbitrary host (**Read**). Nothing in the product path invokes them.

The risk is operational: these images must never be run on a network reachable by others or with published
ports on a shared host. The seeded personal data is synthetic test data.

## S13. Browser-side handling (Medium)

- The JWT is stored in `localStorage`, readable by any script on the page.
- No cross-site scripting review of rendered user input (node names, descriptions) was performed; React's
  default escaping applies, and no use of raw HTML injection was noted in the reports. **Not verified.**
- No security headers are configured (`next.config.ts` is empty).

## S14. CORS (Low)

The two `backend/api` servers allow only `http://localhost:3000`, with credentials and all methods and
headers; the origin is a literal, so any deployment requires a code change. The two root prototype APIs have
no CORS configuration. The auth backend allows all origins.

## S15. Integrity of results (Medium)

A security tool that reports invented findings can mislead a user into a wrong decision. As found: the
attack flow substitutes a hardcoded result on any backend failure, case studies are fabricated, the VM
attack result is canned, and compliance percentages are derived from a single number. See
`FEATURE_INVENTORY.md`.

## Not covered

No dynamic testing, no review of the LLM prompts for prompt injection through node names or descriptions
(the LLM backend places diagram text into prompts, so this is a plausible issue; **not assessed**), no
infrastructure review (there is no deployment), no review of git history beyond confirming the tracked
files.
