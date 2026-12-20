#!/usr/bin/env python3
"""Containment test (remediation 1.1). Run ON the lab VM as root: sudo lab/tests/containment_test.sh

Creates two lab networks exactly as the Lab API does (lab_runtime.create_lab_network), runs
the real attacker image with its real restrictions (lab_runtime.ATTACKER_RESTRICTIONS) on
lab A, and probes: the gateway and the VM's internal/external IPs on the host ports, the
metadata server, an external IP, DNS, a listener in lab B, and the Docker socket.
The probe also runs as root without restrictions (how target containers run).

Exit 0 only if every attempt is blocked in both profiles. Removes everything it created.
"""
import json
import os
import socket
import subprocess
import sys
import time
import uuid

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "..", "docker-orchestrator"))

import docker  # noqa: E402

from lab_runtime import ATTACKER_RESTRICTIONS, LABEL_LAB_ID, create_lab_network, firewall_status, lab_labels  # noqa: E402

IMAGE = os.environ.get("LAB_ATTACKER_IMAGE", "insightx/attacker")
PROBE = os.path.join(HERE, "containment_probe.py")


def vm_internal_ip() -> str:
    out = subprocess.run(["hostname", "-I"], capture_output=True, text=True, check=True).stdout.split()
    return out[0] if out else ""


def main() -> int:
    external = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("VM_EXTERNAL", "")
    client = docker.from_env()
    run_id = "ctest" + uuid.uuid4().hex[:8]
    lab_a, lab_b = run_id + "a", run_id + "b"
    created = []
    failures = {}
    try:
        net_a = create_lab_network(client, "bb_" + lab_a, lab_a)
        created.append(net_a)
        net_b = create_lab_network(client, "bb_" + lab_b, lab_b)
        created.append(net_b)
        net_a.reload()
        gateway = net_a.attrs["IPAM"]["Config"][0]["Gateway"]

        listener = client.containers.run(
            IMAGE, ["-m", "http.server", "8000"], entrypoint="python3", network=net_b.name,
            labels=lab_labels(lab_b, "containment-listener"), detach=True, **ATTACKER_RESTRICTIONS)
        created.insert(0, listener)
        time.sleep(2)
        listener.reload()
        other_ip = listener.attrs["NetworkSettings"]["Networks"][net_b.name]["IPAddress"]

        env = {"GATEWAY": gateway, "VM_INTERNAL": vm_internal_ip(), "VM_EXTERNAL": external, "OTHER_LAB_IP": other_ip}
        print("targets: " + json.dumps(env))
        print("firewall status (Lab API view): %s" % (firewall_status(),))

        profiles = {
            "attacker (real restrictions)": dict(ATTACKER_RESTRICTIONS),
            "target-like (root, no restrictions)": {"user": "0"},
        }
        for profile, options in profiles.items():
            name = "%s_%s" % (run_id, "att" if "attacker" in profile else "root")
            probe = client.containers.run(
                IMAGE, ["/probe.py"], entrypoint="python3", name=name, network=net_a.name, environment=env,
                volumes={PROBE: {"bind": "/probe.py", "mode": "ro"}}, labels=lab_labels(lab_a, "containment-probe"),
                detach=True, **options)
            created.insert(0, probe)
            probe.wait(timeout=180)
            output = probe.logs(stdout=True, stderr=False).decode("utf-8", "replace")
            print("\n== %s" % profile)
            try:
                result = json.loads(output)
            except ValueError:
                print(output)
                failures[profile] = ["probe produced no result"]
                continue
            for check, outcome in sorted(result["checks"].items()):
                print("  %-48s %s" % (check, outcome))
            if result["failures"]:
                failures[profile] = result["failures"]
    finally:
        for resource in created:
            try:
                if hasattr(resource, "remove") and hasattr(resource, "wait"):
                    resource.remove(force=True, v=True)
                else:
                    resource.remove()
            except Exception as exc:  # report, never hide
                print("cleanup: could not remove %s: %s" % (getattr(resource, "name", resource), exc))
        leftovers = client.containers.list(all=True, filters={"label": "%s=%s" % (LABEL_LAB_ID, lab_a)})
        leftovers += client.containers.list(all=True, filters={"label": "%s=%s" % (LABEL_LAB_ID, lab_b)})
        if leftovers:
            print("cleanup: leftover containers: %s" % [c.name for c in leftovers])

    print()
    if failures:
        print("CONTAINMENT FAIL: " + json.dumps(failures))
        return 1
    print("CONTAINMENT PASS: every target blocked in every profile")
    return 0


if __name__ == "__main__":
    socket.setdefaulttimeout(10)
    sys.exit(main())
