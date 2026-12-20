"""Shared lab runtime settings: network layout, labels, attacker restrictions, firewall status.

Everything that creates lab resources goes through here, so the containment test
(lab/tests/containment_test.py) exercises exactly what the Lab API does.

Containment model (see deploy/gcp-lab/lab-firewall.sh):
- Every lab network is a Docker *internal* bridge with a /24 taken from LAB_SUBNET_POOL.
- The host firewall drops all traffic from that pool to the VM itself (INPUT chain) and
  all forwarded traffic into or out of the pool except within one /24 (DOCKER-USER chain).
- A root-owned checker writes FIREWALL_STATUS_FILE; the Lab API refuses to start a lab
  when that file is missing, stale, or reports a missing rule.
"""

import ipaddress
import json
import os
import time
from typing import Any, Dict, Iterable, Optional, Tuple

LAB_SUBNET_POOL = ipaddress.ip_network(os.environ.get("LAB_SUBNET_POOL", "10.213.0.0/20"))
LAB_SUBNET_PREFIX = 24
FIREWALL_STATUS_FILE = os.environ.get("LAB_FIREWALL_STATUS_FILE", "/run/breachboard-lab/firewall.json")
FIREWALL_STATUS_MAX_AGE = int(os.environ.get("LAB_FIREWALL_STATUS_MAX_AGE", "180"))
REQUIRE_FIREWALL = os.environ.get("LAB_REQUIRE_FIREWALL", "true").strip().lower() not in ("0", "false", "no")

LABEL_LAB_ID = "breachboard.lab_id"
LABEL_CREATED_AT = "breachboard.created_at"
LABEL_ROLE = "breachboard.role"

# Restrictions for the attacker container. The containment test uses this same dict.
ATTACKER_RESTRICTIONS: Dict[str, Any] = {
    "mem_limit": "160m",
    "memswap_limit": "320m",
    "pids_limit": 64,
    "cap_drop": ["ALL"],
    "security_opt": ["no-new-privileges"],
    "read_only": True,
    "tmpfs": {"/tmp": "size=16m"},
}


def lab_labels(lab_id: str, role: str, now: Optional[float] = None) -> Dict[str, str]:
    """Labels put on every lab container and network (the reaper selects on these)."""
    return {
        LABEL_LAB_ID: lab_id,
        LABEL_CREATED_AT: str(int(now if now is not None else time.time())),
        LABEL_ROLE: role,
    }


def free_subnet(used: Iterable[str]) -> ipaddress.IPv4Network:
    """First /24 in the pool not in `used` (CIDR strings). Raises RuntimeError when the pool is full."""
    taken = set()
    for cidr in used:
        try:
            taken.add(ipaddress.ip_network(cidr))
        except ValueError:
            continue
    for candidate in LAB_SUBNET_POOL.subnets(new_prefix=LAB_SUBNET_PREFIX):
        if not any(candidate.overlaps(t) for t in taken):
            return candidate
    raise RuntimeError("No free lab subnet in %s" % LAB_SUBNET_POOL)


def _network_subnets(network) -> Iterable[str]:
    for config in (network.attrs.get("IPAM") or {}).get("Config") or []:
        if config.get("Subnet"):
            yield config["Subnet"]


def create_lab_network(client, name: str, lab_id: str, role: str = "lab-network"):
    """Create an internal bridge network on a free /24 of the lab pool, labelled for the reaper."""
    import docker  # imported here so tests that stub Docker do not need the SDK

    used = [s for n in client.networks.list() for s in _network_subnets(n)]
    subnet = free_subnet(used)
    hosts = list(subnet.hosts())
    ipam = docker.types.IPAMConfig(pool_configs=[
        docker.types.IPAMPool(subnet=str(subnet), gateway=str(hosts[0]))
    ])
    return client.networks.create(
        name=name,
        driver="bridge",
        internal=True,
        ipam=ipam,
        options={
            "com.docker.network.bridge.enable_icc": "true",
            "com.docker.network.bridge.enable_ip_masquerade": "false",
        },
        labels=lab_labels(lab_id, role),
    )


def firewall_status(path: Optional[str] = None, now: Optional[float] = None) -> Tuple[bool, str]:
    """(ok, reason). ok only if the checker confirmed every rule within FIREWALL_STATUS_MAX_AGE seconds."""
    path = path or FIREWALL_STATUS_FILE
    if not REQUIRE_FIREWALL:
        return True, "firewall check disabled (LAB_REQUIRE_FIREWALL=false)"
    try:
        with open(path) as handle:
            status = json.load(handle)
    except FileNotFoundError:
        return False, "firewall status file is missing"
    except (OSError, ValueError):
        return False, "firewall status file is unreadable"
    now = time.time() if now is None else now
    checked = status.get("checked_at")
    if not isinstance(checked, (int, float)) or now - checked > FIREWALL_STATUS_MAX_AGE:
        return False, "firewall status is stale"
    if status.get("ok") is not True:
        missing = ", ".join(status.get("missing") or []) or "unknown"
        return False, "firewall rules missing: %s" % missing
    if status.get("pool") != str(LAB_SUBNET_POOL):
        return False, "firewall protects %s, labs use %s" % (status.get("pool"), LAB_SUBNET_POOL)
    return True, "ok"
