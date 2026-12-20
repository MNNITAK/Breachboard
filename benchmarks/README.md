# Breachboard benchmark

A fixed set of architecture designs with expected findings, used to measure the analysis engine
before and after changes. It measures what a user sees: each design is sent to `POST /api/analyze`.

**All labels are provisional and need external review.** They were written by the remediation
team (an AI coding assistant working for the project owner), not by independent security
professionals. Numbers from this benchmark are only as good as these labels.

## Frozen labels

| | |
|---|---|
| Freeze commit | `661c7ba` (20 Dec 2026, "Benchmark labels, frozen (Phase 2)"; was `e93bddf` before the author rewrite below) |
| Label hash | `6fe6ac98cd35e510ea18a8ae53388221828f51196b324cb4bd52b5e6bceefd92` (`labels.lock`) |
| Adapter for the current engine | `adapters/engine-v0.yaml` (same commit) |

Every run records the label hash and whether it matches `labels.lock`. A mismatch is shown in bold
in the summary.

### Rules for changing labels

- Never change a design, a label, an issue class, the adapter or a target to make the engine pass.
- If a label looks wrong, write the case in `docs/disputed-expectations.md` and leave the label as it
  is until the owner (or an external reviewer) decides.
- An approved change goes in its own commit that updates `labels.lock`, explains why, and is listed
  in the table above. Results before and after the change can't be compared directly.
- A new engine version may get a new adapter file, written and committed **before** its first run.
  Better still, the engine reports an `issue_class` for each finding itself, and the adapter is not needed.

### Commit hashes rewritten on 20 Dec 2026

Before anything was pushed, the author email on the Phase 1 and 2 commits was corrected (Vercel refuses
deployments from unknown commit authors). File contents did not change (`git diff` between old and new
tips is empty), and the label hash above is a content hash, so it is unaffected. Old → new:
`e93bddf` → `661c7ba` (labels), `4febf45` → `4315be9` (runner), `f1cff06` → `2ae5918` (adapter fix; the
baseline in `results/2026-12-20-f1cff06.*` was run on this commit), `c32a245` → `f009343` (baseline).

## Layout

```
issue_classes.yaml          root-cause classes used by every label, with references
designs/<id>/design.yaml    the design, in the web app's /api/analyze shape (flat `section.field`
                            property keys and protocols from the app's catalogue)
designs/<id>/expected.yaml  the labels: issues (class, severity, components, reason, sources),
                            acceptable_extra (reasonable extra findings, neither credited nor
                            penalised), notes, and sources for breaches
adapters/engine-v0.yaml     current engine rule id -> issue class (null = not a defect)
run.py                      runs and scores the benchmark
test_run.py                 tests for the scoring itself
results/                    one JSON + Markdown file per run: <date>-<commit>
labels.lock                 sha256 of all label inputs
```

## The designs (31)

| Group | Count | Designs |
|---|---|---|
| Known good | 8 | three-tier web, static site, internal HR app behind zero-trust access, serverless API, bastion admin access, Kubernetes, internal data pipeline, retail payments with P2PE |
| Known bad | 10 | public database, public bucket, RDP open to the Internet, login over HTTP, admin API without authentication, flat network, cameras with default passwords, hard-coded secrets in a public repo, no backups, unpatched Internet-facing server |
| Real breaches | 4 | Capital One 2019, Equifax 2017, Target 2013, MOVEit 2023 |
| Modern / awkward | 9 | serverless function URL with no auth, privileged Kubernetes pod, CI/CD with production keys on fork-PR runners, SaaS-heavy company, hybrid on-prem AD, factory OT, air-gapped network (counted as good), empty design, design with no properties filled in |

### Breach sources and how far they were checked

| Breach | Sources | Checked on 20 Dec 2026 |
|---|---|---|
| Capital One 2019 | Capital One "2019 Capital One Cyber Incident" FAQ; OCC news release 2020-101; DOJ criminal complaint, US v. Paige Thompson | FAQ and OCC release fetched and confirmed. **DOJ complaint not fetched** (bot challenge): the SSRF / instance-role / bucket details must be checked by a person. |
| Equifax 2017 | House Oversight Committee majority staff report (Dec 2018); NVD CVE-2017-5638; GAO-18-559 | House report text and NVD record confirmed. GAO site unreachable from this environment. |
| Target 2013 | Senate Commerce Committee staff report "A 'Kill Chain' Analysis of the 2013 Target Data Breach" (26 Mar 2014) | **Not fetched** (HTTP 403). Every Target label must be checked against the report by a person. |
| MOVEit 2023 | CISA/FBI advisory AA23-158A; NVD CVE-2023-34362 | Both confirmed. |

The breach designs are reconstructions from public reports, simplified to what a design diagram can
show. Labels cover only what a design tool could see; for example, the MOVEit zero-day itself is not
labelled, only the design weakness it exploited.

## Scoring

1. Each finding (OWASP finding, STRIDE threat, MITRE technique) gets a class: the engine's own
   `issue_class` if it gives one, otherwise the adapter's mapping for its rule id.
2. Its components are the design node ids it names (connection ids count as both ends; node names
   are resolved to ids). A finding that names no node is **design-wide**.
3. A finding is a **true positive** if an expected issue has the same class and shares a component
   with it, or the finding is design-wide. Design-wide matches count for recall but are also
   reported separately ("localised" recall counts only findings that name the right component).
4. A finding matching an `acceptable_extra` entry is neither credited nor penalised. Anything else is
   a **false positive**, including every finding the adapter maps to `null`.
5. Severity: the finding's `severity`. STRIDE threats without one use the engine's own
   likelihood × impact rating (`backend/rules/security_scanner.py`); MITRE techniques without one
   count as medium, as the engine's score does.

| Measure | Definition | Target |
|---|---|---|
| Recall (critical/high) | share of critical/high expected issues matched by at least one finding | ≥ 85% |
| Precision | true positives ÷ (true + false positives), all designs | ≥ 70% |
| Severity agreement | share of matched issues whose highest matching finding is within one level of the label | ≥ 80% |
| False alarms on good designs | critical findings on designs in the "good" category | 0 |
| Findings per root cause | findings matched to the same expected issue | ≤ 2 |

Also reported: critical/high claims on the design with no properties set (should be 0: unknown is
not insecure) and any findings on the empty design (should be 0).

## Running

Needs Python 3.11+ with `backend/requirements.txt` installed.

```bash
python benchmarks/run.py                       # writes benchmarks/results/<date>-<commit>.{json,md}
python benchmarks/run.py --design bad-03-rdp-exposed --no-write
python -m pytest benchmarks/test_run.py        # tests for the scoring
```

## Known limitations

- One author wrote the labels; there is no inter-rater agreement yet. External review is required
  before any number from here is quoted outside the team.
- 31 designs is small; each one moves the percentages by several points.
- The catalogue has no field for an application's software version or patch state
  (`application_server`), so the Equifax portal is modelled as a `web_server` (which has `patch_level`).
- Matching by class and component can't tell whether a finding's explanation is correct, only
  whether it points at the right problem in the right place.
