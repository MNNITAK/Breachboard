import copy
import os
import sys

import pytest

BACKEND = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
for path in (os.path.join(BACKEND, "api"), os.path.join(BACKEND, "rules")):
    if path not in sys.path:
        sys.path.insert(0, path)

# The suite sends far more than 120 requests a minute from one address.
os.environ.setdefault("RATE_LIMIT_PER_MINUTE", "0")

# Tests never use real AI credentials from backend/.env: set (empty) values first,
# which the .env loader does not override. AI tests inject fake settings explicitly.
for _name in ("AZURE_OPENAI_ENDPOINT", "AZURE_OPENAI_API_KEY", "AZURE_OPENAI_DEPLOYMENT", "GROQ_API_KEY", "AI_PROVIDER"):
    os.environ[_name] = ""

from fastapi.testclient import TestClient  # noqa: E402

import security_agent_rulebased as api  # noqa: E402

WEAK_ARCH = {
    "metadata": {"company_name": "Acme", "security_level": "low"},
    "nodes": [
        {"id": "lb", "type": "load_balancer", "name": "Load Balancer", "properties": {}},
        {"id": "web", "type": "web_server", "name": "Web Server", "properties": {}},
        {"id": "db", "type": "database", "name": "Orders DB", "properties": {}},
    ],
    "connections": [
        {"id": "c1", "source": "lb", "target": "web", "type": "network", "properties": {"protocol": "HTTP", "encrypted": False}},
        {"id": "c2", "source": "web", "target": "db", "type": "network", "properties": {"protocol": "TCP", "encrypted": False}},
    ],
    "network_zones": [],
}


@pytest.fixture()
def arch():
    return copy.deepcopy(WEAK_ARCH)


@pytest.fixture()
def client():
    return TestClient(api.app, raise_server_exceptions=False)


@pytest.fixture()
def api_module():
    return api


def attack(name, attack_id="ATK"):
    return {"attack_id": attack_id, "attack_name": name, "category": "test", "configured_at": "now", "parameters": {}}
