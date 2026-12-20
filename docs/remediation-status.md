# Remediation status

Tracks every item from `docs/audit-results.md` and the remediation brief. Items are never removed; they move
between the lists. Each entry under Fixed must name its test or check, the command, and the output.

The product is described as: "Design-stage security analysis tool; results under independent validation."

**Last updated:** 20 Dec 2026, end of Phase 0 (branch `fix/phase-0-user-actions`)

---

## Fixed (with evidence)

None yet. Secret scanning is verified locally but has not run in CI (see below).

## Partially fixed (what's missing)

| Item | Done | Missing |
|---|---|---|
| 0.5 Secret scanning | `.gitleaks.toml` = gitleaks defaults + 2 rules the defaults lacked (`groq-api-key`, `mongodb-uri-with-password`) + 4 documented allowlists (secret-checker patterns, fake lab demo values, `YOUR_API_KEY` placeholders, placeholders in example env files and docs). Pre-commit hook (gitleaks v8.30.1); CI job `gitleaks-changes` (tests the config, then scans the push/PR range; pinned SHA-256-verified binary); weekly full-history workflow. **Verified locally, 20 Dec 2026** with gitleaks 8.30.1 darwin_arm64 (sha256 `b40ab0ae…a6a5`, matches the release): (1) `scripts/test-gitleaks-config.sh`: written first, failed 6 of 12 cases on the old config (missed Groq key in Markdown and both MongoDB URIs; flagged 4 known fakes); 12/12 pass after the fix. (2) Current tree (`git archive HEAD`, `gitleaks dir`): 0 findings. (3) Full history (`gitleaks git .`, 21 commits): exactly 6 findings, all known leaks: MongoDB URI `.env.local`; GitHub PAT `repo_check/.env`; old Groq key in `test_1/.env`, `test_1/agents/check_agent.py`, `backend/api/security_agent.py`, `backend/README.md`. | CI jobs haven't run (branch not pushed). Full-history scan stays red until 0.3 (history rewrite) is done. |

## Not fixed / out of scope (yet)

### Blocked on the owner (see `docs/user-actions.md`)

| Item | Status |
|---|---|
| 0.1 Rotate the MongoDB password, check misuse, decide on network access | Open (blocked on user) |
| 0.2 Revoke the GitHub token (`ghp_caSA…`) and the old Groq key (`gsk_ySlm…`) | Open (blocked on user) |
| 0.3 Rewrite git history (commands prepared; needs force-push approval) | Open (blocked on user). Acceptance: full-history gitleaks reports 0. |
| 0.4 Clerk production instance (G2) | Open (blocked on user) |

### Phase 1: Infrastructure and platform

| Item | Audit ref | Status |
|---|---|---|
| 1.1 Lab containers can reach the host (ports 22/80/443 via gateway and internal IP) | Containment, E5 | Not fixed |
| 1.2 Lab volumes leak (6 orphaned, about 1.1 GB); reaper inside the Lab API | E6 | Not fixed. Deleting the 6 orphaned volumes needs owner approval. |
| 1.3 Critical mongodb driver advisories via mongoose; pip-audit not run; no Dependabot | G9 | Not fixed |
| 1.4 Rate limits in memory per Vercel instance | G5 | Not fixed |
| 1.5 Static shared secret between the website and the APIs | G3 | Not fixed |
| 1.6 No Content-Security-Policy | G7 | Not fixed |
| 1.7 No security.txt, privacy policy, terms, data deletion; no AI data notice or AI off switch | G12, F4 | Not fixed |
| 1.8 Cross-user access only code-reviewed | G4 | Not fixed |

### Phase 2: Benchmark

| Item | Audit ref | Status |
|---|---|---|
| Benchmark set (30+ designs, provisional labels), runner, frozen labels, baseline numbers | B1–B5 | Not started |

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
