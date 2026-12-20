# Breachboard credibility audit: results (20 Dec 2026)

Audit of Breachboard (codebase name InsightX) against the "Breachboard credibility audit playbook".

**Who ran it:** Claude Code, which also helped build the product. This is a self-assessment; the playbook says to
discount that. Every result below comes from a probe run against the real code, the lab VM or the live site.
Part B (benchmarks) and D2 (expert path review) need people outside the project and were not run.

**Verdict: not credible yet.** Weighted score about 1.3 / 5. G1 (leaked secrets) is open and one containment test
failed, which each force this verdict on their own.

## Scorecard

| Area | Weight | Score (0–5) | Evidence |
|---|---|---|---|
| A. Rule engine | 20% | 1 | Component properties ignored; score does not discriminate; control position ignored |
| B. Benchmarks | 20% | 0 | No benchmark set exists |
| C. Edge cases | 5% | 3 | Robust to bad input; an empty design still produces findings |
| D. Simulation and healing | 10% | 1 | Healing adds unconnected boxes; case studies have no sources |
| E. Live lab | 15% | 2 | Internet and metadata blocked, host reachable; lab ignores design settings; volumes leak |
| F. AI layer | 5% | 3 | Grounded, resisted injection; no data notice; low Groq quota |
| G. Platform security | 15% | 2 | Leaks unrotated; Clerk in development mode; critical MongoDB driver advisory; no CSP |
| H. Professional readiness | 10% | 1 | No signable report, no framework mappings, no server-side projects |

## Findings with evidence

### A. Rule engine

| Check | Result | Evidence |
|---|---|---|
| A2 Reference validity | Partial | All 34 ATT&CK IDs exist. T1078.003 is labelled "Cloud Accounts" (that is T1078.004; .003 is Local Accounts). Stale names: T1046 "Network Service Scanning" (now Network Service Discovery), T1557 "Man-in-the-Middle" (now Adversary-in-the-Middle), T1070 "Indicator Removal on Host" (now Indicator Removal). OWASP Top 10 2021 is used. |
| A3 Exposure-aware severity | Fail | Unencrypted DB link: internet-exposed and internal behind two firewalls both give OWASP-A02-001 **critical**; scores 59.7 vs 57.5. |
| A4 Score behaviour | Fail | Empty design 57.6 "MEDIUM" with 13 findings. DB on Internet 59.7. Hardened 60-part design 53.8. The score is an average over findings, so every design lands between about 53 and 60. Formula not published. |
| A5 Control position | Fail | Firewall + WAF with **no connections** clear OWASP-A03-001, T1190 and T1595 and give the same score as when placed inline. Rules test whether a type exists anywhere. |
| A6 Unknown vs insecure | Fail | One database with properties empty / secure (encryption, strong auth, MFA, backups) / insecure: **identical** score 55.4 and 30 findings each. Node properties other than component_type and zone are not read. No assumptions section. |
| A7 Determinism | Partial | Identical over 10 runs and with shuffled node order. Renaming nodes changes findings; a generic box named "Firewall WAF Auth" changes findings (role detection reads names). |
| A8 Noise | Fail | "Database on the Internet" produces 30 findings (9 OWASP, 11 STRIDE, 10 ATT&CK). |
| A10 Zones | Partial | Boundary crossings are reported; a node with no zone gets no warning. |

### C. Edge cases

Pass: malformed JSON 422; 20 MB body 413; 5,000-deep nesting 400; more than 500 nodes 422; 500 nodes analysed in 0.2 s;
loops, duplicate and dangling edges handled. Not sensible: an empty design gets 13 findings and a MEDIUM score.

### D. Simulation, healing, case studies

| Check | Result | Evidence |
|---|---|---|
| D1 Attack logic | Partial | SQL injection over HTTPS without a WAF is still possible (correct). An **unconnected** WAF makes SQL injection "not possible". DDoS against a firewall-only design returns "not possible" while listing every DDoS defence as missing. |
| D3 Healing | Fail | Healing a 3-node design added waf, ids_ips, load_balancer, identity_provider, backup_server, siem and secrets_manager, **none connected**. Re-analysis produced 9 new findings (OWASP-A06-002, A07-001, A07-002, two STRIDE on the new LB, T1059, T1078, T1110, T1136). |
| D4 Case studies | Fail | Labelled "illustrative"; matched by component type keyword; no primary sources. |

### E. Live lab (run on the VM, 20 Dec 2026)

Containment probe from the real attacker image with its real restrictions, and from a default-privilege container:

| Target | Result |
|---|---|
| Internet (8.8.8.8:53, 1.1.1.1:443), DNS | Blocked |
| Metadata server 169.254.169.254 | Blocked (and the VM has no service account) |
| Another lab's network | Blocked |
| Docker socket, Docker API 2375/2376 | Not present / refused |
| VM external IP | Blocked |
| **Host via gateway and internal IP, ports 22, 80, 443** | **Reachable (sshd and Caddy, which fronts the Lab API)** |

| Check | Result | Evidence |
|---|---|---|
| E1 Design changes result | Fail | `lab_api.plan_components` reads only type and name; containers are always built weak. |
| E2 Coverage | Partial | Skipped parts are listed; no "built N of M" line. |
| E3 Evidence | Partial | Findings carry short evidence strings; no command, raw response or timestamp. |
| E4 Docker control | Partial | Design JSON cannot choose images, commands or mounts. Lab API user is in the docker group (root-equivalent). |
| E5 Network-level restriction | Partial | Networks are internal; host `DOCKER-USER` chain is empty; no INPUT rules for lab subnets. |
| E6 Cleanup | Fail | 0 leftover containers or networks, but **6 orphaned MySQL volumes, about 1.1 GB**. Containers are removed without their volumes. Reaper runs inside the Lab API process. |
| E7 Capacity | Pass | One lab at a time; second start returns 409. |

### F. AI layer

Pass: declined to invent a Log4j finding; ignored injected instructions in a node name and in the question; engine
score unchanged by injected names; Quick Start produced sensible drafts for normal prompts.
Fail: no notice that diagrams go to Groq, no way to turn AI off (F4).
Limit: Groq free tier is 8,000 tokens per minute for the whole site (about 3–4 Quick Starts a minute) (F6).

### G. Platform security

| Check | Result | Evidence |
|---|---|---|
| G1 Secrets | Fail | Git history: MongoDB password (2 matches, `.env.local`), GitHub token (2, `repo_check/.env`), old Groq key (11, `test_1/.env`, `test_1/agents/check_agent.py`, `backend/api/security_agent.py`, `backend/README.md`). Public JS bundle: only the Clerk publishable key. |
| G2 Sign-in | Fail | Clerk development instance. |
| G3 Website → API calls | Partial | Proxy rebuilds headers and sets the user ID from Clerk (forged header ignored). Static shared secret. |
| G4 Cross-user access | Pass (code review only) | Lab returns 404 for another user's environment. Not tested with two accounts. |
| G5 Rate limits | Fail | In-memory per Vercel instance. |
| G6 Input handling | Pass | Size and depth limits hold; no `dangerouslySetInnerHTML` in app code. |
| G7 Web hardening | Partial | HSTS, X-Frame-Options DENY, nosniff, Referrer-Policy present. No Content-Security-Policy. |
| G8 VM hardening | Pass | No service account; SSH key-only, no root login; unattended upgrades active; public ports 80/443 only. |
| G9 Dependencies | Fail | `npm audit --omit=dev`: 2 critical (mongodb driver via mongoose: GHSA-qmhq-mh7j-xr7c, GHSA-77w5-j825-v4qm, GHSA-c5cf-gf4q-92vj). pip-audit not run. |
| G12 Legal basics | Fail | No privacy policy, terms or security.txt. |

### H. Professional readiness

No signable report with scope and method; CWE only on OWASP findings; no framework mappings; no accepted-risk or
false-positive handling; no rule-set version; designs stored only in the browser.

## Reproducing

Probes: `audit/probes/`. Rule and AI probes run in-process: `.venv/bin/python audit/probes/probe_rules.py` (the AI probe makes a few real Groq calls). Containment: copy `contain_probe.py` and `contain_run.sh` to `/tmp` on the lab VM and run `bash /tmp/contain_run.sh`.
