"""Unit tests for remediation 1.1 (firewall gate, subnet pool) and 1.2 (volumes, labels, reaper).

No Docker needed: the Docker SDK and client are replaced by small fakes. The real-VM checks
are lab/tests/containment_test.sh (1.1) and lab/tests/lifecycle_test.sh (1.2).
"""

import asyncio
import json
import sys
import time
import types

import pytest

import lab_runtime


def run_async(coro):
    """Run a coroutine on a private loop (asyncio.run would clear the main loop lab_api needs on 3.9)."""
    loop = asyncio.new_event_loop()
    try:
        return loop.run_until_complete(coro)
    finally:
        loop.close()


# ------------------------------------------------------------------ fakes

class FakeContainer:
    def __init__(self, name, labels=None, created=None):
        self.name = name
        self.labels = labels or {}
        self.removed_with = None
        self.status = "running"
        self.attrs = {"Config": {"Labels": self.labels}, "NetworkSettings": {"Networks": {}}}

    def remove(self, **kwargs):
        self.removed_with = kwargs

    def stop(self, timeout=None):
        self.status = "exited"

    def reload(self):
        pass

    def wait(self, timeout=None):
        return {"StatusCode": 0}

    def logs(self, stdout=True, stderr=True):
        return b'{"attack_id": "port_scan", "simulated": false}' if stdout else b""


class FakeNetwork:
    def __init__(self, name, labels=None, subnet=None):
        self.name = name
        self.labels = labels or {}
        self.removed = False
        self.attrs = {"Labels": self.labels, "IPAM": {"Config": [{"Subnet": subnet}] if subnet else []}}

    def remove(self):
        self.removed = True


class FakeVolume:
    def __init__(self, name, labels=None):
        self.name = name
        self.attrs = {"Labels": labels or {}}
        self.removed = False

    def remove(self, force=False):
        self.removed = True


def _label_match(labels, filters):
    for f in (filters or {}).get("label", []) if isinstance((filters or {}).get("label"), list) else \
            ([filters["label"]] if filters and "label" in filters else []):
        key, _, value = f.partition("=")
        if key not in labels or (value and labels[key] != value):
            return False
    return True


class FakeCollection:
    def __init__(self, items):
        self.items = items
        self.run_calls = []
        self.created = []

    def list(self, all=False, filters=None):
        return [i for i in self.items if _label_match(getattr(i, "labels", i.attrs.get("Labels", {})), filters)]

    def run(self, image, command=None, **kwargs):
        self.run_calls.append(dict(kwargs, image=image, command=command))
        container = FakeContainer(kwargs.get("name", "c%d" % len(self.run_calls)), kwargs.get("labels"))
        self.items.append(container)
        return container

    def create(self, name, **kwargs):
        net = FakeNetwork(name, kwargs.get("labels"), subnet=str(kwargs["ipam"]["subnet"]))
        net.kwargs = kwargs
        self.created.append(net)
        self.items.append(net)
        return net

    def get(self, name):
        raise FakeNotFound()


class FakeNotFound(Exception):
    pass


def fake_client(containers=(), networks=(), volumes=()):
    return types.SimpleNamespace(
        containers=FakeCollection(list(containers)),
        networks=FakeCollection(list(networks)),
        volumes=FakeCollection(list(volumes)),
        images=types.SimpleNamespace(get=lambda name: object()),
    )


def fake_docker_module():
    errors = types.SimpleNamespace(NotFound=FakeNotFound, ImageNotFound=FakeNotFound)
    docker_types = types.SimpleNamespace(
        IPAMConfig=lambda pool_configs: {"subnet": pool_configs[0]["subnet"], "gateway": pool_configs[0]["gateway"]},
        IPAMPool=lambda subnet, gateway: {"subnet": subnet, "gateway": gateway},
    )
    return types.SimpleNamespace(errors=errors, types=docker_types, from_env=lambda: fake_client())


# ------------------------------------------------------------------ 1.1 subnet pool and firewall gate

def test_free_subnet_takes_first_unused_24_in_the_pool():
    assert str(lab_runtime.free_subnet([])) == "10.213.0.0/24"
    assert str(lab_runtime.free_subnet(["10.213.0.0/24", "172.17.0.0/16"])) == "10.213.1.0/24"


def test_free_subnet_refuses_when_pool_is_full():
    used = [str(n) for n in lab_runtime.LAB_SUBNET_POOL.subnets(new_prefix=24)]
    with pytest.raises(RuntimeError):
        lab_runtime.free_subnet(used)


def test_lab_networks_are_internal_on_the_pool_and_labelled(monkeypatch):
    monkeypatch.setitem(sys.modules, "docker", fake_docker_module())
    client = fake_client(networks=[FakeNetwork("other", subnet="10.213.0.0/24")])
    net = lab_runtime.create_lab_network(client, "bb_x", "lab1")
    assert net.kwargs["internal"] is True
    assert net.kwargs["ipam"]["subnet"] == "10.213.1.0/24"
    assert net.kwargs["labels"][lab_runtime.LABEL_LAB_ID] == "lab1"
    assert net.kwargs["options"]["com.docker.network.bridge.enable_ip_masquerade"] == "false"


def _status(tmp_path, **fields):
    path = tmp_path / "firewall.json"
    path.write_text(json.dumps(fields))
    return str(path)


def test_firewall_status_missing_file_is_not_ok(tmp_path):
    ok, reason = lab_runtime.firewall_status(str(tmp_path / "absent.json"))
    assert not ok and "missing" in reason


def test_firewall_status_stale_is_not_ok(tmp_path):
    path = _status(tmp_path, ok=True, pool="10.213.0.0/20", missing=[], checked_at=time.time() - 3600)
    ok, reason = lab_runtime.firewall_status(path)
    assert not ok and "stale" in reason


def test_firewall_status_reports_missing_rules(tmp_path):
    path = _status(tmp_path, ok=False, pool="10.213.0.0/20", missing=["INPUT rule"], checked_at=time.time())
    ok, reason = lab_runtime.firewall_status(path)
    assert not ok and "INPUT rule" in reason


def test_firewall_status_wrong_pool_is_not_ok(tmp_path):
    path = _status(tmp_path, ok=True, pool="10.99.0.0/20", missing=[], checked_at=time.time())
    assert lab_runtime.firewall_status(path)[0] is False


def test_firewall_status_fresh_and_complete_is_ok(tmp_path):
    path = _status(tmp_path, ok=True, pool="10.213.0.0/20", missing=[], checked_at=time.time())
    assert lab_runtime.firewall_status(path) == (True, "ok")


# ------------------------------------------------------------------ orchestrator: volumes and labels

@pytest.fixture()
def orch(monkeypatch):
    monkeypatch.setitem(sys.modules, "docker", fake_docker_module())
    sys.modules.pop("orchestrator", None)
    import orchestrator as module

    instance = module.VirtualEnvironmentOrchestrator()
    instance.client = fake_client()

    async def ready(container, timeout=30):
        return True

    instance._wait_for_container_ready = ready
    return module, instance


def test_database_runs_on_tmpfs_so_no_volume_is_created(orch):
    _, instance = orch
    run_async(instance._deploy_component({"id": "c1", "type": "database_server"}, "net", "lab1"))
    run = instance.client.containers.run_calls[-1]
    assert "/var/lib/mysql" in run["tmpfs"]
    assert run["labels"][lab_runtime.LABEL_LAB_ID] == "lab1"
    assert lab_runtime.LABEL_CREATED_AT in run["labels"]


def test_cleanup_removes_containers_with_their_volumes(orch):
    _, instance = orch
    container = FakeContainer("c")
    network = FakeNetwork("n")
    instance.active_environments["lab1"] = {"containers": {"c1": container}, "network": network}
    run_async(instance.cleanup_environment("lab1"))
    assert container.removed_with.get("v") is True
    assert network.removed


def test_attacker_runs_with_shared_restrictions_and_is_removed_with_volumes(orch):
    _, instance = orch
    env = {"id": "lab1", "network": FakeNetwork("n"), "containers": {}}
    instance._run_attacker(env, "port_scan")
    run = instance.client.containers.run_calls[-1]
    for key, value in lab_runtime.ATTACKER_RESTRICTIONS.items():
        assert run[key] == value
    assert run["labels"][lab_runtime.LABEL_LAB_ID] == "lab1"
    assert instance.client.containers.items[-1].removed_with.get("v") is True


# ------------------------------------------------------------------ 1.2 reaper

def test_reaper_removes_only_old_labelled_resources():
    import lab_reaper

    now = 1_000_000
    old = {lab_runtime.LABEL_LAB_ID: "a", lab_runtime.LABEL_CREATED_AT: str(now - 21 * 60)}
    young = {lab_runtime.LABEL_LAB_ID: "b", lab_runtime.LABEL_CREATED_AT: str(now - 5 * 60)}
    c_old, c_young, c_foreign = FakeContainer("old", old), FakeContainer("young", young), FakeContainer("x", {})
    n_old, n_young, n_foreign = FakeNetwork("old", old), FakeNetwork("young", young), FakeNetwork("bridge", {})
    v_old, v_foreign = FakeVolume("vold", old), FakeVolume("vx", {})
    client = fake_client([c_old, c_young, c_foreign], [n_old, n_young, n_foreign], [v_old, v_foreign])

    report = lab_reaper.reap(client, now=now, max_age=20 * 60)

    assert c_old.removed_with == {"force": True, "v": True}
    assert c_young.removed_with is None and c_foreign.removed_with is None
    assert n_old.removed and not n_young.removed and not n_foreign.removed
    assert v_old.removed and not v_foreign.removed
    assert report == {"containers": ["old"], "networks": ["old"], "volumes": ["vold"], "errors": []}


def test_reaper_treats_missing_or_bad_timestamp_as_old():
    import lab_reaper

    bad = FakeContainer("bad", {lab_runtime.LABEL_LAB_ID: "a", lab_runtime.LABEL_CREATED_AT: "nonsense"})
    client = fake_client([bad])
    lab_reaper.reap(client, now=1_000_000, max_age=1200)
    assert bad.removed_with == {"force": True, "v": True}
