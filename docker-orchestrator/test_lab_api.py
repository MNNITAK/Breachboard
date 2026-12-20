"""Tests for lab_api.py with a stand-in orchestrator: no Docker needed."""

import json
import sys
import time
import types

import pytest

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


def headers(user="alice", key="s3cret"):
    return {"X-Lab-Key": key, "X-User-Id": user}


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
    assert client.get("/lab/status", headers=headers(key="nope")).status_code == 401
    assert client.get("/lab/status", headers={"X-Lab-Key": "s3cret"}).status_code == 400
    assert client.get("/lab/status", headers=headers()).status_code == 200


def test_one_environment_owned_by_one_user(lab):
    lab_api, fake, client = lab
    created = client.post("/lab/environments", json=ARCH, headers=headers())
    assert created.status_code == 200, created.text
    env = created.json()["environment"]
    assert [c["lab_type"] for c in env["components"]] == ["web_server", "database_server"]
    reasons = {s["name"]: s["reason"] for s in env["skipped"]}
    assert "one web_server" in reasons["Gateway"] and "no lab container" in reasons["Queue"]

    # Another user can neither create a second one nor touch this one.
    assert client.post("/lab/environments", json=ARCH, headers=headers("bob")).status_code == 409
    env_id = env["environment_id"]
    assert client.get(f"/lab/environments/{env_id}", headers=headers("bob")).status_code == 404
    assert client.delete(f"/lab/environments/{env_id}", headers=headers("bob")).status_code == 404

    attack = client.post(f"/lab/environments/{env_id}/attacks", json={"attack_id": "port_scan"}, headers=headers())
    assert attack.status_code == 200 and attack.json()["result"]["simulated"] is False
    bad = client.post(f"/lab/environments/{env_id}/attacks", json={"attack_id": "rm -rf"}, headers=headers())
    assert bad.status_code == 422

    assert client.delete(f"/lab/environments/{env_id}", headers=headers()).status_code == 200
    assert fake.cleaned == [env_id]
    assert client.get("/lab/status", headers=headers()).json()["busy"] is False


def test_diagram_with_nothing_runnable(lab):
    _, _, client = lab
    body = {"architecture": {"nodes": [{"id": "q", "type": "message_queue"}]}}
    assert client.post("/lab/environments", json=body, headers=headers()).status_code == 422


def test_attack_rate_limit(lab, monkeypatch):
    lab_api, _, client = lab
    monkeypatch.setattr(lab_api, "ATTACKS_PER_MINUTE", 1)
    env_id = client.post("/lab/environments", json=ARCH, headers=headers()).json()["environment"]["environment_id"]
    url = f"/lab/environments/{env_id}/attacks"
    assert client.post(url, json={"attack_id": "port_scan"}, headers=headers()).status_code == 200
    assert client.post(url, json={"attack_id": "port_scan"}, headers=headers()).status_code == 429


def test_fails_closed_without_secret(monkeypatch):
    monkeypatch.setitem(sys.modules, "orchestrator", types.SimpleNamespace(orchestrator=FakeOrchestrator()))
    monkeypatch.delenv("LAB_SHARED_SECRET", raising=False)
    sys.modules.pop("lab_api", None)
    import lab_api
    from fastapi.testclient import TestClient

    assert TestClient(lab_api.app).get("/lab/status", headers=headers()).status_code == 503


def test_refuses_to_start_a_lab_without_confirmed_firewall_rules(lab, firewall_file):
    _, fake, client = lab
    firewall_file.unlink()
    response = client.post("/lab/environments", json=ARCH, headers=headers())
    assert response.status_code == 503
    assert "firewall" in response.json()["detail"].lower()
    assert fake.created == []


def test_refuses_to_start_a_lab_when_a_rule_is_missing(lab, firewall_file):
    _, fake, client = lab
    firewall_file.write_text(json.dumps({"ok": False, "pool": str(lab_runtime.LAB_SUBNET_POOL),
                                         "missing": ["INPUT -s 10.213.0.0/20"], "checked_at": time.time()}))
    assert client.post("/lab/environments", json=ARCH, headers=headers()).status_code == 503
    assert fake.created == []


def test_status_reports_firewall_state(lab, firewall_file):
    _, _, client = lab
    assert client.get("/lab/status", headers=headers()).json()["containment"] == {"ok": True, "reason": "ok"}
    firewall_file.unlink()
    assert client.get("/lab/status", headers=headers()).json()["containment"]["ok"] is False
