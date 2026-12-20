"""Tests for lab_api.py with a stand-in orchestrator: no Docker needed."""

import json
import sys
import time
import types

import pytest

import gateway_token
import lab_runtime


class FakeOrchestrator:
    def __init__(self):
        self.created, self.cleaned = [], []
        self.client = types.SimpleNamespace(
            containers=types.SimpleNamespace(list=lambda **_: []),
            networks=types.SimpleNamespace(list=lambda **_: []),
        )

    async def create_virtual_environment(self, architecture, env_id):
        self.created.append((env_id, architecture))
        return {"status": "success"}

    def get_environment_status(self, env_id):
        return {"containers": {"c1": {"status": "running"}}}

    async def list_available_attacks(self, env_id):
        return [{"id": "port_scan"}, {"id": "sql_injection"}]

    async def execute_attack(self, env_id, attack_id, target_components=None):
        return {"attack_id": attack_id, "results": {"simulated": False}}

    async def cleanup_environment(self, env_id):
        self.cleaned.append(env_id)
        return True


@pytest.fixture()
def firewall_file(tmp_path, monkeypatch):
    """A fresh, complete firewall status file, as written by breachboard-lab-firewall check."""
    path = tmp_path / "firewall.json"
    path.write_text(json.dumps({"ok": True, "pool": str(lab_runtime.LAB_SUBNET_POOL), "missing": [],
                                "checked_at": time.time()}))
    monkeypatch.setattr(lab_runtime, "FIREWALL_STATUS_FILE", str(path))
    return path


@pytest.fixture()
def lab(monkeypatch, firewall_file):
    fake = FakeOrchestrator()
    monkeypatch.setitem(sys.modules, "orchestrator", types.SimpleNamespace(orchestrator=fake))
    monkeypatch.setenv("LAB_SHARED_SECRET", "s3cret")
    sys.modules.pop("lab_api", None)
    import lab_api

    from fastapi.testclient import TestClient

    return lab_api, fake, TestClient(lab_api.app)


def headers(user="alice", key="s3cret", method="GET", path="/lab/status", body=b""):
    """Headers the web app sends: user id and a token signed for this exact request."""
    return {"X-User-Id": user, gateway_token.TOKEN_HEADER: gateway_token.make_token(key, method, path, user, body)}


def call(client, method, path, body=None, user="alice", key="s3cret"):
    raw = json.dumps(body).encode() if body is not None else b""
    hdrs = headers(user, key, method, path, raw)
    if body is not None:
        hdrs["Content-Type"] = "application/json"
    return client.request(method, path, content=raw or None, headers=hdrs)


ARCH = {"architecture": {"nodes": [
    {"id": "a", "type": "web_server", "name": "Web"},
    {"id": "b", "type": "postgresql_database", "name": "Orders DB"},
    {"id": "c", "type": "api_gateway", "name": "Gateway"},
    {"id": "d", "type": "message_queue", "name": "Queue"},
]}}


def test_type_mapping(lab):
    lab_api = lab[0]
    assert lab_api.lab_type("web_server") == "web_server"
    assert lab_api.lab_type("postgresql_database") == "database_server"
    assert lab_api.lab_type("web_application_firewall") == "firewall"
    assert lab_api.lab_type("employee_laptop") == "user_workstation"
    assert lab_api.lab_type("message_queue") is None


def test_secret_and_user_required(lab):
    _, _, client = lab
    assert client.get("/health").status_code == 200
    assert client.get("/lab/status").status_code == 401
    assert call(client, "GET", "/lab/status", key="nope").status_code == 401
    # The old static secret header is no longer accepted.
    assert client.get("/lab/status", headers={"X-Lab-Key": "s3cret", "X-User-Id": "alice"}).status_code == 401
    assert client.get("/lab/status", headers={gateway_token.TOKEN_HEADER: gateway_token.make_token(
        "s3cret", "GET", "/lab/status", "", b"")}).status_code == 400
    assert call(client, "GET", "/lab/status").status_code == 200


def test_one_environment_owned_by_one_user(lab):
    lab_api, fake, client = lab
    created = call(client, "POST", "/lab/environments", ARCH)
    assert created.status_code == 200, created.text
    env = created.json()["environment"]
    assert [c["lab_type"] for c in env["components"]] == ["web_server", "database_server"]
    reasons = {s["name"]: s["reason"] for s in env["skipped"]}
    assert "one web_server" in reasons["Gateway"] and "no lab container" in reasons["Queue"]

    # Another user can neither create a second one nor touch this one.
    assert call(client, "POST", "/lab/environments", ARCH, user="bob").status_code == 409
    env_id = env["environment_id"]
    assert call(client, "GET", f"/lab/environments/{env_id}", user="bob").status_code == 404
    assert call(client, "DELETE", f"/lab/environments/{env_id}", user="bob").status_code == 404

    attack = call(client, "POST", f"/lab/environments/{env_id}/attacks", {"attack_id": "port_scan"})
    assert attack.status_code == 200 and attack.json()["result"]["simulated"] is False
    bad = call(client, "POST", f"/lab/environments/{env_id}/attacks", {"attack_id": "rm -rf"})
    assert bad.status_code == 422

    assert call(client, "DELETE", f"/lab/environments/{env_id}").status_code == 200
    assert fake.cleaned == [env_id]
    assert call(client, "GET", "/lab/status").json()["busy"] is False


def test_diagram_with_nothing_runnable(lab):
    _, _, client = lab
    body = {"architecture": {"nodes": [{"id": "q", "type": "message_queue"}]}}
    assert call(client, "POST", "/lab/environments", body).status_code == 422


def test_fails_closed_without_secret(monkeypatch):
    monkeypatch.setitem(sys.modules, "orchestrator", types.SimpleNamespace(orchestrator=FakeOrchestrator()))
    monkeypatch.delenv("LAB_SHARED_SECRET", raising=False)
    sys.modules.pop("lab_api", None)
    import lab_api
    from fastapi.testclient import TestClient

    assert call(TestClient(lab_api.app), "GET", "/lab/status").status_code == 503


def test_refuses_to_start_a_lab_without_confirmed_firewall_rules(lab, firewall_file):
    _, fake, client = lab
    firewall_file.unlink()
    response = call(client, "POST", "/lab/environments", ARCH)
    assert response.status_code == 503
    assert "firewall" in response.json()["detail"].lower()
    assert fake.created == []


def test_refuses_to_start_a_lab_when_a_rule_is_missing(lab, firewall_file):
    _, fake, client = lab
    firewall_file.write_text(json.dumps({"ok": False, "pool": str(lab_runtime.LAB_SUBNET_POOL),
                                         "missing": ["INPUT -s 10.213.0.0/20"], "checked_at": time.time()}))
    assert call(client, "POST", "/lab/environments", ARCH).status_code == 503
    assert fake.created == []


def test_status_reports_firewall_state(lab, firewall_file):
    _, _, client = lab
    assert call(client, "GET", "/lab/status").json()["containment"] == {"ok": True, "reason": "ok"}
    firewall_file.unlink()
    assert call(client, "GET", "/lab/status").json()["containment"]["ok"] is False


def test_expired_and_replayed_tokens_are_refused(lab):
    _, _, client = lab
    import time as _time

    old = {"X-User-Id": "alice", gateway_token.TOKEN_HEADER: gateway_token.make_token(
        "s3cret", "GET", "/lab/status", "alice", b"", now=_time.time() - 120)}
    assert client.get("/lab/status", headers=old).status_code == 401
    once = headers()
    assert client.get("/lab/status", headers=once).status_code == 200
    assert client.get("/lab/status", headers=once).status_code == 401


def test_token_bound_to_user(lab):
    _, _, client = lab
    hdrs = headers("alice")
    hdrs["X-User-Id"] = "bob"
    assert client.get("/lab/status", headers=hdrs).status_code == 401


def test_requests_per_user_are_limited_with_retry_after(lab, monkeypatch):
    lab_api, _, client = lab
    monkeypatch.setattr(lab_api, "REQUESTS_PER_MINUTE", 5)
    codes = [call(client, "GET", "/lab/status").status_code for _ in range(8)]
    assert codes == [200] * 5 + [429] * 3
    limited = call(client, "GET", "/lab/status")
    assert 1 <= int(limited.headers["Retry-After"]) <= 60
    assert call(client, "GET", "/lab/status", user="bob").status_code == 200


def test_attack_limit_sends_retry_after(lab, monkeypatch):
    lab_api, _, client = lab
    monkeypatch.setattr(lab_api, "ATTACKS_PER_MINUTE", 1)
    env_id = call(client, "POST", "/lab/environments", ARCH).json()["environment"]["environment_id"]
    url = f"/lab/environments/{env_id}/attacks"
    assert call(client, "POST", url, {"attack_id": "port_scan"}).status_code == 200
    limited = call(client, "POST", url, {"attack_id": "port_scan"})
    assert limited.status_code == 429 and int(limited.headers["Retry-After"]) >= 1
