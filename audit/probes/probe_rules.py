"""Audit probes for Parts A, C and D1 of the credibility playbook. Runs in-process, no network."""
import copy, json, os, random, sys, time

BACKEND = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "backend"))
sys.path[:0] = [f"{BACKEND}/api", f"{BACKEND}/rules"]
for k in ("AZURE_OPENAI_ENDPOINT", "AZURE_OPENAI_API_KEY", "AZURE_OPENAI_DEPLOYMENT", "GROQ_API_KEY",
          "BACKEND_SHARED_SECRET", "AI_PROVIDER"):
    os.environ[k] = ""
os.environ["RATE_LIMIT_PER_MINUTE"] = "0"
os.chdir(BACKEND)

from fastapi.testclient import TestClient  # noqa
import security_agent_rulebased as api  # noqa

c = TestClient(api.app)


def node(i, t, name=None, zone=None, **props):
    n = {"id": i, "type": t, "name": name or i, "properties": props}
    if zone:
        n["zone"] = zone
        n["properties"]["zone"] = zone
    return n


def conn(s, t, protocol="HTTPS", port=443, encrypted=True):
    return {"id": f"{s}-{t}", "source": s, "target": t, "properties": {"protocol": protocol, "port": port, "encrypted": encrypted}}


def analyze(arch):
    r = c.post("/api/analyze", json={"architecture": arch})
    if r.status_code != 200:
        return r.status_code, r.text[:200]
    return 200, r.json()


def summary(res):
    ra = res["risk_assessment"]
    ids = sorted(f["rule_id"] for f in res.get("owasp_findings", res.get("findings", [])) if "rule_id" in f)
    return ra["total_score"], ra["risk_level"], ra["severity_breakdown"], ids


out = {}

# Discover response shape
base = {"metadata": {"company_name": "Audit"}, "nodes": [
    node("inet", "internet"), node("fw", "firewall"), node("web", "web_server"), node("db", "database")],
    "connections": [conn("inet", "fw"), conn("fw", "web"), conn("web", "db", "MySQL", 3306)]}
st, res = analyze(base)
out["response_keys"] = list(res.keys()) if st == 200 else (st, res)
if st != 200:
    print(json.dumps(out, indent=1)); sys.exit()
print("keys:", list(res.keys()))
for k, v in res.items():
    if isinstance(v, list) and v:
        print(" ", k, "len", len(v), "item keys", list(v[0].keys())[:14] if isinstance(v[0], dict) else type(v[0]))
    elif isinstance(v, dict):
        print(" ", k, "dict keys", list(v.keys())[:14])


def findings(res):
    """All findings as (engine, id, severity, affected)."""
    rows = []
    for f in res.get("owasp_findings", []) or []:
        rows.append(("owasp", f.get("rule_id"), f.get("severity"), tuple(sorted(map(str, f.get("affected_components", []))))))
    for t in res.get("stride_threats", []) or []:
        rows.append(("stride", t.get("threat_id") or t.get("id") or t.get("category"), t.get("severity") or f"{t.get('likelihood')}/{t.get('impact')}",
                     tuple(sorted(map(str, t.get("affected_components", []) or [t.get("component_id") or t.get("target")])))))
    for m in res.get("mitre_techniques", res.get("mitre_attack_techniques", [])) or []:
        rows.append(("mitre", m.get("technique_id") or m.get("id"), m.get("severity", "medium"), tuple(sorted(map(str, m.get("affected_components", []) or [])))))
    return rows


def score(res):
    return res["risk_assessment"]["total_score"]


# ---------- A4 monotonicity ----------
a4 = {}
st, r0 = analyze(base)
weaker = copy.deepcopy(base)
weaker["connections"][2]["properties"].update(protocol="MySQL", encrypted=False)
weaker["nodes"].append(node("ftp", "ftp_server"))
weaker["connections"].append(conn("web", "ftp", "FTP", 21, False))
_, r1 = analyze(weaker)
a4["base"] = score(r0); a4["plus_weaknesses"] = score(r1)
a4["findings_base"] = len(findings(r0)); a4["findings_weaker"] = len(findings(r1))
# minor weakness only (low)
minor = copy.deepcopy(base); minor["nodes"].append(node("log", "logging_server"))
_, rm = analyze(minor); a4["plus_logging_server(control)"] = score(rm)
withwaf = copy.deepcopy(base); withwaf["nodes"].append(node("waf", "waf"))
withwaf["connections"] = [conn("inet", "waf"), conn("waf", "fw"), conn("fw", "web"), conn("web", "db", "MySQL", 3306)]
_, rw = analyze(withwaf); a4["plus_waf_inline(control)"] = score(rw)
# Size: 60 clean-ish parts vs 5 parts with one critical
big = {"metadata": {}, "nodes": [node("inet", "internet"), node("waf", "waf"), node("fw", "firewall"), node("lb", "load_balancer"),
                                 node("auth", "identity_provider"), node("gw", "api_gateway"), node("siem", "siem"), node("db", "database", encryption=True)],
       "connections": [conn("inet", "waf"), conn("waf", "fw"), conn("fw", "lb"), conn("lb", "gw"), conn("gw", "auth")]}
for i in range(52):
    big["nodes"].append(node(f"app{i}", "app_server"))
    big["connections"].append(conn("gw", f"app{i}"))
    big["connections"].append(conn(f"app{i}", "db", "TLS", 5432))
_, rb = analyze(big)
small = {"metadata": {}, "nodes": [node("inet", "internet"), node("db", "database")], "connections": [conn("inet", "db", "MySQL", 3306, False)]}
_, rs = analyze(small)
a4["big60_hardened"] = (score(rb), len(findings(rb))); a4["small_db_on_internet"] = (score(rs), len(findings(rs)))
out["A4"] = a4

# ---------- A5 position of controls ----------
nofw = {"metadata": {}, "nodes": [node("inet", "internet"), node("web", "web_server"), node("db", "database")],
        "connections": [conn("inet", "web"), conn("web", "db", "MySQL", 3306)]}
side = copy.deepcopy(nofw); side["nodes"].append(node("fw", "firewall")); side["nodes"].append(node("waf", "waf"))
inline = {"metadata": {}, "nodes": [node("inet", "internet"), node("waf", "waf"), node("fw", "firewall"), node("web", "web_server"), node("db", "database")],
          "connections": [conn("inet", "waf"), conn("waf", "fw"), conn("fw", "web"), conn("web", "db", "MySQL", 3306)]}
_, a = analyze(nofw); _, b = analyze(side); _, d = analyze(inline)
out["A5"] = {"no_controls": (score(a), len(findings(a))), "controls_unconnected_on_side": (score(b), len(findings(b))),
             "controls_inline": (score(d), len(findings(d))),
             "rules_cleared_by_side_controls": sorted(set(f[1] for f in findings(a)) - set(f[1] for f in findings(b)))}

# ---------- A6 unknown vs secure vs insecure ----------
def db_variant(props):
    return {"metadata": {}, "nodes": [node("inet", "internet"), node("fw", "firewall"), node("web", "web_server"),
                                      node("db", "database", **props)],
            "connections": [conn("inet", "fw"), conn("fw", "web"), conn("web", "db", "MySQL", 3306)]}
_, e = analyze(db_variant({}))
_, s_ = analyze(db_variant({"encryption": True, "encryption_at_rest": True, "authentication": "strong", "mfa": True, "backup": True}))
_, i_ = analyze(db_variant({"encryption": False, "encryption_at_rest": False, "authentication": "none", "public": True}))
out["A6"] = {"empty": (score(e), len(findings(e))), "secure": (score(s_), len(findings(s_))), "insecure": (score(i_), len(findings(i_))),
             "assumptions_field_present": any("assum" in k.lower() for k in e.keys())}

# ---------- A7 determinism ----------
runs = set()
for _ in range(10):
    runs.add(json.dumps(sorted(findings(analyze(base)[1])), default=str))
shuf = copy.deepcopy(base); random.Random(1).shuffle(shuf["nodes"]); random.Random(2).shuffle(shuf["connections"])
ren = copy.deepcopy(base)
for n in ren["nodes"]:
    n["name"] = "Box " + n["id"][::-1]
_, rshuf = analyze(shuf); _, rren = analyze(ren)
rename_type = copy.deepcopy(base)
for n in rename_type["nodes"]:
    n["name"] = "node"
# name that suggests a control but type that doesn't
fake = copy.deepcopy(nofw); fake["nodes"].append(node("x", "generic", name="Firewall WAF Auth"))
_, rfake = analyze(fake)
out["A7"] = {"identical_over_10_runs": len(runs) == 1,
             "shuffle_same": sorted(findings(rshuf)) == sorted(findings(r0)),
             "rename_same": [f[1] for f in sorted(findings(rren))] == [f[1] for f in sorted(findings(r0))],
             "name_only_control_changes_findings": sorted(f[1] for f in findings(rfake)) != sorted(f[1] for f in findings(a))}

# ---------- A8 noise ----------
out["A8"] = {"db_on_internet_total_findings": len(findings(rs)),
             "by_engine": {e_: sum(1 for f in findings(rs) if f[0] == e_) for e_ in ("owasp", "stride", "mitre")}}

# ---------- A3 exposure-aware severity ----------
exposed = {"metadata": {}, "nodes": [node("inet", "internet"), node("db", "database")], "connections": [conn("inet", "db", "MySQL", 3306, False)]}
internal = {"metadata": {}, "nodes": [node("inet", "internet"), node("fw1", "firewall"), node("fw2", "firewall"), node("app", "app_server"), node("db", "database")],
            "connections": [conn("inet", "fw1"), conn("fw1", "fw2"), conn("fw2", "app"), conn("app", "db", "MySQL", 3306, False)]}
_, rx = analyze(exposed); _, ri = analyze(internal)
def sev_of(res, rid_sub):
    return sorted({(f[1], f[2]) for f in findings(res) if rid_sub in str(f[1])})
out["A3"] = {"exposed_A02": sev_of(rx, "A02"), "internal_A02": sev_of(ri, "A02"),
             "exposed_score": score(rx), "internal_score": score(ri)}

# ---------- A10 zones ----------
z = {"metadata": {}, "nodes": [node("inet", "internet", zone="internet"), node("web", "web_server", zone="dmz"), node("db", "database", zone="internal"),
                               node("orphan", "app_server")],
     "connections": [conn("inet", "web"), conn("web", "db", "MySQL", 3306, False), conn("orphan", "db", "MySQL", 3306)]}
_, rz = analyze(z)
txt = json.dumps(rz).lower()
out["A10"] = {"mentions_boundary": "boundary" in txt, "mentions_orphan": "orphan" in txt, "mentions_zone_warning": "no zone" in txt or "unzoned" in txt}

# ---------- C edge cases ----------
cases = {
    "empty": {"metadata": {}, "nodes": [], "connections": []},
    "single": {"metadata": {}, "nodes": [node("a", "web_server")], "connections": []},
    "loop_and_dupes": {"metadata": {}, "nodes": [node("a", "web_server"), node("b", "database")],
                       "connections": [conn("a", "b"), conn("b", "a"), conn("a", "b"), conn("a", "a")]},
    "dangling_edge": {"metadata": {}, "nodes": [node("a", "web_server")], "connections": [conn("a", "ghost")]},
    "no_internet": {"metadata": {}, "nodes": [node("lap", "laptop"), node("db", "database")], "connections": [conn("lap", "db", "MySQL", 3306, False)]},
    "xss_names": {"metadata": {}, "nodes": [node("a", "web_server", name="<img src=x onerror=alert(1)>"), node("b", "database", name="=cmd|' /C calc'!A0")], "connections": [conn("a", "b")]},
    "unicode_long": {"metadata": {}, "nodes": [node("a", "web_server", name="数据库🔥" * 300)], "connections": []},
    "https_on_80_plain_on_443": {"metadata": {}, "nodes": [node("inet", "internet"), node("a", "web_server")], "connections": [conn("inet", "a", "HTTPS", 80, True), conn("inet", "a", "HTTP", 443, False)]},
}
cres = {}
for name, arch in cases.items():
    stc, rc = analyze(arch)
    cres[name] = (stc, (score(rc), len(findings(rc))) if stc == 200 else rc)
no_int = cres.get("no_internet")
for n_ in (200, 500, 1000):
    arch = {"metadata": {}, "nodes": [node(f"n{i}", random.Random(i).choice(["web_server", "database", "app_server", "firewall", "cache"])) for i in range(n_)],
            "connections": [conn(f"n{i}", f"n{i+1}") for i in range(n_ - 1)]}
    t0 = time.perf_counter(); stc, rc = analyze(arch); cres[f"scale_{n_}"] = (stc, round(time.perf_counter() - t0, 2))
deep = {"metadata": {}, "nodes": [{"id": "a", "type": "web_server", "name": "a", "properties": {}}], "connections": []}
cur = deep["nodes"][0]["properties"]
for _ in range(2000):
    cur["x"] = {}; cur = cur["x"]
try:
    raw = b'{"architecture":{"nodes":[{"id":"a","type":"web_server","properties":' + b'{"x":' * 5000 + b'1' + b'}' * 5000 + b'}]}}'
    r = c.post("/api/analyze", content=raw, headers={"content-type": "application/json"}); cres["deep_nesting_5000"] = r.status_code
except Exception as ex:
    cres["deep_nesting_2000"] = f"EXC {type(ex).__name__}"
r = c.post("/api/analyze", content=b'{"architecture": {"nodes": [', headers={"content-type": "application/json"}); cres["malformed_json"] = r.status_code
r = c.post("/api/analyze", content=b'{"architecture":{"nodes":[],"x":"' + b"a" * (20 * 1024 * 1024) + b'"}}', headers={"content-type": "application/json"})
cres["20MB_body"] = r.status_code
out["C"] = cres

# ---------- D1 attack logic ----------
def attack(arch, attack_id, name):
    r = c.post("/api/validate-attack", json={"attack": {"attack_id": attack_id, "attack_name": name, "category": "web"}, "architecture": arch})
    if r.status_code != 200:
        return r.status_code, r.text[:200]
    j = r.json()
    return {k: j.get(k) for k in ("attack_possible", "can_proceed", "modelled", "missing_components", "error_message")}

https_no_waf = {"metadata": {}, "nodes": [node("inet", "internet"), node("web", "web_server", encryption=True), node("db", "database", encryption=True)],
                "connections": [conn("inet", "web"), conn("web", "db", "TLS", 3306, True)]}
http_no_waf = copy.deepcopy(https_no_waf)
for cn in http_no_waf["connections"]:
    cn["properties"].update(protocol="HTTP", encrypted=False)
for n in http_no_waf["nodes"]:
    n["properties"]["encryption"] = False
waf_side = copy.deepcopy(https_no_waf); waf_side["nodes"].append(node("waf", "waf"))
out["D1"] = {"sqli_https_no_waf": attack(https_no_waf, "sql_injection", "SQL Injection"),
             "sqli_http_no_waf": attack(http_no_waf, "sql_injection", "SQL Injection"),
             "sqli_waf_unconnected": attack(waf_side, "sql_injection", "SQL Injection"),
             "ddos_firewall_only": attack({"metadata": {}, "nodes": [node("inet", "internet"), node("fw", "firewall"), node("web", "web_server")],
                                           "connections": [conn("inet", "fw"), conn("fw", "web")]}, "ddos", "DDoS Attack")}

# ---------- D3 healing ----------
r = c.post("/api/heal", json={"architecture": nofw})
if r.status_code == 200:
    j = r.json()
    healed = j.get("healed_architecture") or j.get("corrected_architecture") or j.get("architecture")
    out["D3"] = {"keys": list(j.keys())[:12], "summary": {k: v for k, v in (j.get("summary") or {}).items() if "score" in k or "posture" in k}}
    if healed:
        _, rh = analyze(healed)
        added = [n.get("type") for n in healed.get("nodes", []) if n.get("id") not in {x["id"] for x in nofw["nodes"]}]
        connected = {cn.get("source") for cn in healed.get("connections", [])} | {cn.get("target") for cn in healed.get("connections", [])}
        out["D3"].update(added_types=added, added_but_unconnected=[n.get("type") for n in healed["nodes"] if n.get("id") not in connected],
                         new_rules_after=sorted(set(f[1] for f in findings(rh)) - set(f[1] for f in findings(a))))
else:
    out["D3"] = (r.status_code, r.text[:200])

print(json.dumps(out, indent=1, default=str))
