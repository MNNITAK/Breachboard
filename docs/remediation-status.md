# Remediation status

Tracks every item from `docs/audit-results.md` and the remediation brief. Items are never removed; they move
between the lists. Each entry under Fixed must name its test or check, the command, and the output.

The product is described as: "Design-stage security analysis tool; results under independent validation."

**Last updated:** 20 Dec 2026, end of Phase 2 (branch `fix/phase-2-benchmark`, stacked on `fix/phase-1-infra`)

**Deployment state (20 Dec 2026, approved by the owner):** Phase 1 is deployed together: lab VM (venv,
signed tokens), analysis API (`insightx-api`) and website (`insightx`) on Vercel. Checks after deploy: the lab
refuses the old static header (401) and accepts signed tokens; `/ready` on the API reports
`shared_store: memory (this instance only)`; `/privacy` and `/terms` return 200 with the DRAFT banner; CSP is
sent as `Content-Security-Policy-Report-Only`; `/api/csp-report` answers 204. **Not yet confirmed:** a signed-in
browser session using analysis, AI and the lab through the website (needs the owner to sign in).

Commit hashes on `fix/phase-1-infra` and `fix/phase-2-benchmark` were rewritten before any push to correct the
author email (Vercel refused the unknown author); contents unchanged. Old hashes quoted below map as:
`a91fadf→5720385, c9c7305→2f2eaaf, a518f13→7441e2e, b2de50e→ad236b9, d213233→ea066e4, e93bddf→661c7ba,
f1cff06→2ae5918` (full list in `benchmarks/README.md` for Phase 2).

---

## Fixed (with evidence)

| Item | Test (written first, failed, then passed) | Command and output |
|---|---|---|
| 1.1 Lab containers could reach the host (audit: Containment fail) | `lab/tests/containment_test.sh` (real attacker image with `lab_runtime.ATTACKER_RESTRICTIONS`, plus a root/unrestricted profile; lab networks created by `lab_runtime.create_lab_network`). Unit tests: `docker-orchestrator/test_lab_containment.py` (subnet pool, firewall status), `test_lab_api.py::test_refuses_to_start_a_lab_without_confirmed_firewall_rules`, `::test_refuses_to_start_a_lab_when_a_rule_is_missing`, `::test_status_reports_firewall_state`. | On the VM, `sudo bash /opt/insightx-lab/lab/tests/containment_test.sh 35.206.119.85`. **Before:** `CONTAINMENT FAIL`: gateway 10.213.0.1 and VM 10.80.0.2 ports 22/80/443 `OPEN` in both profiles (exit 1). **After** `deploy/gcp-lab/lab-firewall.sh`: `CONTAINMENT PASS: every target blocked in every profile` (exit 0), 32 targets × 2 profiles all `blocked`; output in `docs/evidence/1.1-containment-after-2026-12-20.txt`; rerun after the 20 Dec Phase 1 deploy (new venv and token code): PASS, `docs/evidence/1.1-containment-after-redeploy-2026-12-20.txt`. Persistence: rules present after `systemctl restart docker`; deleted by hand and restored by the 1-minute checker; present after a real VM reboot (`uptime: up 0 minutes`, INPUT and DOCKER-USER rules listed, status file `ok: true`). The Lab API refuses new labs (503) unless the checker confirmed the rules within 180 s. Intra-lab traffic still works: port_scan and sql_injection succeeded in a real lab after the change. |

## Partially fixed (what's missing)

| Item | Tests | Evidence, and what's missing | Next step |
|---|---|---|---|
| 1.2 Lab volumes leaked (E6) | `docker-orchestrator/test_lab_containment.py`: `test_database_runs_on_tmpfs_so_no_volume_is_created`, `test_cleanup_removes_containers_with_their_volumes`, `test_attacker_runs_with_shared_restrictions_and_is_removed_with_volumes` (all three failed on the old orchestrator: `KeyError: 'tmpfs'`, `assert None is True`, `KeyError: 'breachboard.lab_id'`), `test_reaper_removes_only_old_labelled_resources`, `test_reaper_treats_missing_or_bad_timestamp_as_old` (failed: no reaper). Real VM: `lab/tests/lifecycle_test.sh` (20 labs; Lab API SIGKILLed mid-lab 10 and kept down 25 minutes so only the reaper can clean up). | `cd docker-orchestrator && python -m pytest test_lab_containment.py test_lab_api.py` → 25 passed. VM: `RESULT: PASS`; CHECK 1 after 25 min with the API down: `containers=0 networks=0 new_volumes=0` (reaper log: removed lab 10's 2 containers and network); CHECK 2 after labs 11–20: same. Log: `docs/evidence/1.2-lifecycle-test-2026-12-20.txt`. Rerun after the 20 Dec Phase 1 deploy (venv + signed tokens): `RESULT: PASS`, same checks, `docs/evidence/1.2-lifecycle-test-after-redeploy-2026-12-20.txt`. **Still open:** the 6 orphaned volumes from before the fix (about 1.1 GB) are not deleted; that needs the owner's approval. | Delete the 6 old volumes (owner approval). |
| 1.3 Dependency advisories (G9) | `tests/persistence.test.ts` (existing validate-hook tests failed with `next is not a function` on mongoose 9; new `mongoose 9 save hook` test fails on the old hook). CI job `dependency-audit`. | `npm audit --omit=dev`: 0 vulnerabilities in `client/src/my-next-app`, `backend-auth`, `frontend-auth` (was 2 critical, 2 critical + 1 moderate, 0). `pip-audit -r backend/requirements.txt`: no known vulnerabilities (was 8 starlette advisories via FastAPI 0.115.5). `pip-audit -r docker-orchestrator/requirements.txt`: none. Web: 129 tests, typecheck, lint, build pass; backend-auth: 19 tests, typecheck pass; backend: 158 tests pass on Python 3.12. Dependabot: `.github/dependabot.yml`. | Not deployed (web, API, lab venv); CI not yet run. `backend/requirements-llm.txt` (LangChain service, **not deployed**, excluded by `.vercelignore`) still has 38 advisories (langchain, langchain-core, langgraph, langsmith, orjson; some with no fix); fixing it means rewriting a 2,190-line unused service for LangChain 1.x. Proposed: delete it (owner decision). The backend now needs Python 3.11+ (starlette fixes need 3.10+); CI matrix moved from 3.9/3.12 to 3.11/3.12. |
| 1.4 Rate limits per Vercel instance (G5) | `backend/tests/test_shared_ratelimit.py`: `test_two_instances_sharing_a_store_share_one_limit` (50 concurrent hits through two limiters sharing one store: exactly 10 allowed, 40 refused with Retry-After 1–60), `test_fifty_simultaneous_requests_from_one_user` (through the API: 10 × 200, 40 × 429 with `Retry-After`), `test_limit_is_per_user`, `test_ai_routes_use_the_shared_store`, `test_store_failure_fails_closed` (503), Upstash adapter tests with a mock transport. Lab API: `test_lab_api.py::test_requests_per_user_are_limited_with_retry_after`, `::test_attack_limit_sends_retry_after`. | `cd backend && python -m pytest` → 158 passed. **Missing:** no shared store exists in production yet. Without `UPSTASH_REDIS_REST_URL`/`TOKEN` (or Vercel KV names) the API falls back to memory, which is per instance, and `/ready` says so (`"shared_store": "memory (this instance only)"`). Creating an Upstash database (free tier) and adding its two env vars to `insightx-api` needs the owner. The lab API is a single process, so its in-memory limits are complete. Not deployed. | Owner: create Upstash Redis (free) via Vercel Marketplace and set the env vars; then deploy and run the 50-request test against production. |
| 1.5 Static shared secret (G3) | `backend/tests/test_gateway_token.py` (missing, expired, future-dated, wrong key, replayed, tampered user, tampered body, other path: all 401; static `X-Backend-Key` now 401), `client/src/my-next-app/tests/gatewayToken.test.ts` (shared test vector `c96f4f98…cbe8` with Python; forward() sends a token and never the secret), lab `test_lab_api.py::test_expired_and_replayed_tokens_are_refused`, `::test_token_bound_to_user`. | All suites pass (backend 158, web 129, lab 25). The secret values are unchanged and are no longer sent on the wire. **Missing:** not deployed (web, API and lab must deploy together). Replay protection across Vercel instances needs the shared store from 1.4. | Deploy (owner approval). |
| 1.6 No CSP (G7) | `client/src/my-next-app/tests/csp.test.ts` (script-src only nonce + `'strict-dynamic'`, no `unsafe-inline`/`unsafe-eval` in production, `object-src 'none'`, `frame-ancestors 'none'`, fresh nonce per request, report sink). | 129 web tests pass; `npm run build`: every page is dynamic (needed for nonces). **Missing:** shipped as `Content-Security-Policy-Report-Only` (`lib/csp.ts`, `CSP_REPORT_ONLY = true`) and not deployed; still to do: deploy, check `/api/csp-report` logs for violations on every page, switch to enforcing, record the securityheaders.com grade. | Deploy, observe, enforce, grade. |
| 1.7 security.txt, policies, AI notice (G12, F4) | `tests/policyPages.test.ts` (pages say "DRAFT – requires legal review" and the required product line; privacy names Clerk, Vercel, Groq, Google Cloud; security.txt fields and expiry), `tests/aiPreference.test.ts` (AI off or notice not accepted → 403 and `fetch` never called, so nothing reaches the API or Groq; allowed after consent). | 129 web tests pass. **Missing:** `/.well-known/security.txt` returns 404 until the owner gives a real, monitored contact (`lib/securityTxt.ts`, `SECURITY_CONTACT`). Account deletion relies on Clerk's "Delete account" in Manage account; the Clerk setting that allows it has not been checked. Legal review of both pages (external). Not deployed. | Owner: security contact; confirm Clerk account deletion is enabled. |
| 1.8 Cross-user access only code-reviewed (G4) | `client/src/my-next-app/tests/twoAccounts.test.ts` (real route handlers; user B with A's ids lists nothing, PUT and DELETE get 404, A's data survives, signed-out 401). Mutation check: making `resolveUserId` trust the supplied id makes 3 of 4 tests fail. Lab: `test_lab_api.py::test_one_environment_owned_by_one_user` (B gets 404 on read, delete; 409 on create); real-VM script `lab/tests/two_account_test.sh` (B reads, lists attacks on, attacks, deletes A's real lab: all must be 404). | Web 4/4 and lab unit tests pass. **Real lab, after redeploy (20 Dec 2026):** `sudo bash /opt/insightx-lab/lab/tests/two_account_test.sh` → B reads, lists attacks on, attacks and deletes A's lab: all 404; B's second lab 409; B's status hides A's lab; A's lab survives and A can attack and delete it; `RESULT: PASS`. **Missing:** a browser test with two real Clerk accounts needs the owner's approval to create two test users; storage routes also need MongoDB (blocked on 0.1). | Owner approval for two Clerk test users. |
| 0.5 Secret scanning | `.gitleaks.toml` = gitleaks defaults + 2 rules the defaults lacked (`groq-api-key`, `mongodb-uri-with-password`) + 4 documented allowlists (secret-checker patterns, fake lab demo values, `YOUR_API_KEY` placeholders, placeholders in example env files and docs). Pre-commit hook (gitleaks v8.30.1); CI job `gitleaks-changes` (tests the config, then scans the push/PR range; pinned SHA-256-verified binary); weekly full-history workflow. **Verified locally, 20 Dec 2026** with gitleaks 8.30.1 darwin_arm64 (sha256 `b40ab0ae…a6a5`, matches the release): (1) `scripts/test-gitleaks-config.sh`: written first, failed 6 of 12 cases on the old config (missed Groq key in Markdown and both MongoDB URIs; flagged 4 known fakes); 12/12 pass after the fix. (2) Current tree (`git archive HEAD`, `gitleaks dir`): 0 findings. (3) Full history (`gitleaks git .`, 21 commits): exactly 6 findings, all known leaks: MongoDB URI `.env.local`; GitHub PAT `repo_check/.env`; old Groq key in `test_1/.env`, `test_1/agents/check_agent.py`, `backend/api/security_agent.py`, `backend/README.md`. | CI jobs haven't run (branch not pushed). Full-history scan stays red until 0.3 (history rewrite) is done. | Push branch / CI run; owner does 0.3. |

## Not fixed / out of scope (yet)

### Blocked on the owner (see `docs/user-actions.md`)

| Item | Status |
|---|---|
| 0.1 Rotate the MongoDB password, check misuse, decide on network access | Open (blocked on user) |
| 0.2 Revoke the GitHub token (`ghp_caSA…`) and the old Groq key (`gsk_ySlm…`) | Open (blocked on user) |
| 0.3 Rewrite git history (commands prepared; needs force-push approval) | Open (blocked on user). Acceptance: full-history gitleaks reports 0. |
| 0.4 Clerk production instance (G2) | Open (blocked on user) |

### Phase 1: Infrastructure and platform

All Phase 1 items are now under Fixed (1.1) or Partially fixed (1.2–1.8) above.

### Phase 2: Benchmark

| Item | Audit ref | Status |
|---|---|---|
| Benchmark set (30+ designs, provisional labels), runner, frozen labels, baseline numbers | B1–B5 | **Partially fixed.** Done: 31 designs in `benchmarks/designs/` (8 good, 10 bad, 4 breaches, 6 modern + air-gapped, empty, unconfigured), using only property keys and protocols from the web app's catalogue (validated by script). Labels frozen in `e93bddf`, hash `6fe6ac98…fd92` in `benchmarks/labels.lock` and `benchmarks/README.md`. Runner `benchmarks/run.py` (calls `POST /api/analyze` in-process); scoring tests `benchmarks/test_run.py` (8 passed: `python -m pytest benchmarks/test_run.py`). Baseline `benchmarks/results/2026-12-20-f1cff06.md`: recall critical/high **0.552** (localised 0.379), precision **0.073** (54 TP / 687 FP), severity within one level 0.87, **14 critical** and 54 high findings on good designs, findings per root cause mean 2.35 / max 6, 13 findings on the empty design, 6 critical/high claims on the unconfigured design. **Missing:** external review of every label (one author, an AI assistant); manual check of the Capital One DOJ complaint (bot-blocked) and the Target Senate report (HTTP 403), whose labels rest on unverified fetches; CI run not yet seen. |

### Phase 3: Rule engine

| Item | Audit ref | Status |
|---|---|---|
| 3.1 Read component properties (three-state) | A6 | Not fixed |
| 3.2 Unknowns become stated assumptions | A6 | Not fixed |
| 3.3 Controls count only on every path | A5, D1 | Not fixed |
| 3.4 Names never affect detection | A7 | Not fixed |
| 3.5 Group findings by root cause | A8 | Not fixed |
| 3.6 Published, monotonic, exposure-aware score | A3, A4 | Not fixed |
| 3.7 ATT&CK names/IDs (T1078.003 vs .004, stale names), OWASP edition, CWE/CAPEC on root causes | A2 | Not fixed |
| 3.8 Empty design gives 13 findings; no-Internet designs | C | Not fixed |
| A10 Nodes with no zone get no warning | A10 | Not fixed (to be folded into 3.3) |

### Phase 4: Simulation, healing, case studies

| Item | Audit ref | Status |
|---|---|---|
| 4.1 DDoS contradiction; attack–control matrix with ATT&CK mitigations | D1 | Not fixed |
| 4.2 Healing adds unconnected components and creates 9 new findings | D3 | Not fixed |
| 4.3 Case studies have no primary sources; type-keyword matching | D4 | Not fixed (labelled "illustrative" today) |

### Phase 5: Live lab

| Item | Audit ref | Status |
|---|---|---|
| 5.1 Lab ignores design properties and topology | E1 | Not fixed |
| 5.2 UI still calls it a live lab with "real attacks" rather than an attack demonstration | E1, ground rule 5 | Not fixed. This is an overclaim in the UI today. |
| 5.3 Evidence (command, response, timestamp) per lab finding | E3 | Not fixed |
| E2 "Built N of M parts" coverage line | E2 | Not fixed |
| E4 Lab API user is in the docker group (root-equivalent) | E4 | Not fixed (consider rootless Docker or a socket proxy) |

### Phase 6: Professional readiness

| Item | Audit ref | Status |
|---|---|---|
| 6.1 Signable PDF report | H1 | Not fixed |
| 6.2 Framework mappings (NIST CSF 2.0, ISO 27001:2022, CIS v8, PCI DSS v4) | H3 | Not fixed |
| 6.3 Accepted risk and false positives | H2 | Not fixed |
| 6.4 RULESET_VERSION | H6 | Not fixed |
| 6.5 Server-side projects (needs 0.1 and 0.2 first) | H5 | Not fixed |
| 6.6 Rename to Breachboard; remove `attack-scripts/` (needs approval) | — | Not fixed |

### Phase 7: AI capacity

| Item | Audit ref | Status |
|---|---|---|
| Groq busy handling, Ask AI cache, AI failure never blocks analysis, regression tests | F6 | Not fixed |

### Out of scope for automated work

| Item | Why |
|---|---|
| B4 blind expert review; independent review of benchmark labels | Needs outside practitioners |
| Legal review of policy pages | Needs a lawyer |
| A9 catalogue accuracy (30-type sample) | Needs an expert reviewer; can be prepared |

---

## New findings

| Found | Finding | Where it goes |
|---|---|---|
| 20 Dec 2026, audit | Groq free tier allows 8,000 tokens per minute for the whole site (about 3–4 Quick Starts a minute). | Phase 7 |
| 20 Dec 2026, audit | An adversarial Quick Start prompt returned 502 "The AI provider rejected the request" (a Groq 400). Normal prompts work. The cause isn't logged in enough detail to say more. | Phase 7 |
| 20 Dec 2026, audit | The UI's "real attacks" badge overclaims, because results don't depend on the design (E1). | Phase 5.2; could be relabelled earlier if the owner wants |
| 20 Dec 2026, Phase 0 | The existing `secrets-scan` CI job (`git grep` for three patterns) overlaps with gitleaks. It's kept for now as a second net. | Review after 0.3 |
| 20 Dec 2026, Phase 0 | The audit probes' API secret couldn't be read back from Vercel (sensitive variables are write-only), so the live API can't be checked end to end without a test credential. | Phase 1.5 (a test token flow would solve this) |
| 20 Dec 2026, Phase 0 | Default gitleaks rules missed the leaked MongoDB URI entirely and the old Groq key in `backend/README.md`. A scanner with default settings would have reported this repo as partly clean. Fixed with two custom rules and a regression test. | Fixed in 0.5 |
| 20 Dec 2026, Phase 1 | The lab reports a database as "running" about 20 s before MySQL accepts connections; an attack started in that window reports the database as not vulnerable (a false negative). Seen in a real lab: sql_injection found nothing at once, and succeeded once MySQL was ready. | Phase 5 (readiness check before attacks) |
| 20 Dec 2026, Phase 1 | The lab VM ran the Lab API on Debian's python3-fastapi 0.92 / starlette 0.26, which pip-audit cannot check. Now pinned in a venv (`docker-orchestrator/requirements.txt`); takes effect on the next lab deploy. | 1.3 (deploy) |
| 20 Dec 2026, Phase 1 | `backend/requirements-llm.txt` (unused LangChain service) has 38 advisories. | Owner decision: delete it |
| 20 Dec 2026, Phase 1 | The web proxy has no per-user request limit of its own; limits are enforced in the API and the lab API. Fine once the shared store exists; until then the API's limit is per Vercel instance. | 1.4 (owner: Upstash) |
| 20 Dec 2026, Phase 2 | The component catalogue has no field for an application's software version or patch state (`application_server`, and most non-legacy types), so a design can't say "runs an unpatched framework". The Equifax design uses `web_server.patch_level` instead. | Phase 3 (3.1) or catalogue |
| 20 Dec 2026, Phase 2 | The engine-v0 adapter committed in the freeze commit had a YAML syntax error in its description line; fixed in `f1cff06` (quoting only, no mapping changed) with a test that it parses and covers every rule id. | Fixed |
| 20 Dec 2026, Phase 2 | pip-audit: pytest 8.4.2 (dev/test only, not deployed) has PYSEC-2026-1845, fixed in 9.0.3; `requirements-dev.txt` pins `<9`. | Fixed 23 Dec 2026: owner approved the tested Dependabot update to `pytest>=9.2.0,<10` (158/158 API tests pass) |
| 20 Dec 2026, Phase 1 deploy | A signed-out POST to a protected API route through the website (`/backend/api/...`) gets Clerk's protect-rewrite to the not-found page with HTTP 200 and an HTML body, instead of 401 JSON. The backend is not reached (`x-matched-path: /_not-found`), so nothing leaks, but clients can't tell refusal from success. | Fixed in code (`client/src/my-next-app/tests/proxy.test.ts`: 3 signed-out API tests failed before, 6/6 pass after). Deployed 20 Dec 2026: signed-out POSTs to `/backend/api/analyze`, `/lab/lab/status`, `/api/architectures` on breachboard.voidcraft.work return 401 `application/json` `{"error":"Sign in to use this API"}` |
| 23 Dec 2026, dependency updates | CI `dependency-audit` fails on `main`: pip-audit reports Pillow 13.0.0 (pulled in by reportlab) has CVE-2026-137940 / GHSA-rr9w-vmjp-9cg9, a crash in `ImageMath` divide/modulo on a crafted TIFF. No fixed version is published yet. The same result appears for the requirements from before the 23 Dec merges, so the advisory is new, not caused by them. The API does not accept images or call `ImageMath`. The check is left failing (not suppressed). | Update Pillow when a fix is published (Dependabot security updates will raise it); owner decides whether to suppress this one ID in CI until then |
| 20 Dec 2026, Phase 1 deploy | The lifecycle test deliberately kills the Lab API for 25 minutes and occupies the single lab slot, so running it on the shared VM makes the live Attack Lab unavailable for about 40 minutes. | Run in a maintenance window, or on a separate VM |
