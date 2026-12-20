#!/usr/bin/env python3
"""Lab reaper (remediation 1.2). Runs from a systemd timer every 5 minutes, independent of the Lab API.

Removes every container, network and volume carrying the breachboard.lab_id label whose
breachboard.created_at label is older than LAB_REAP_AFTER_SECONDS (default 20 minutes).
Containers go first (with their volumes), then networks, then labelled volumes. Resources
without the label are never touched. A missing or unreadable timestamp counts as old.

Usage: python3 lab_reaper.py        (prints a JSON report; exit 1 if any removal failed)
"""

import json
import os
import sys
import time
from typing import Dict, List, Optional

from lab_runtime import LABEL_CREATED_AT, LABEL_LAB_ID

MAX_AGE_SECONDS = int(os.environ.get("LAB_REAP_AFTER_SECONDS", str(20 * 60)))


def _labels(resource) -> Dict[str, str]:
    labels = getattr(resource, "labels", None)
    if labels is None:
        labels = (resource.attrs.get("Config") or {}).get("Labels") or resource.attrs.get("Labels") or {}
    return labels or {}


def _is_old(resource, now: float, max_age: int) -> bool:
    try:
        created = float(_labels(resource).get(LABEL_CREATED_AT, ""))
    except ValueError:
        return True
    return now - created >= max_age


def reap(client, now: Optional[float] = None, max_age: int = MAX_AGE_SECONDS) -> Dict[str, List[str]]:
    now = time.time() if now is None else now
    report: Dict[str, List[str]] = {"containers": [], "networks": [], "volumes": [], "errors": []}
    selector = {"label": [LABEL_LAB_ID]}

    for container in client.containers.list(all=True, filters=selector):
        if _is_old(container, now, max_age):
            try:
                container.remove(force=True, v=True)
                report["containers"].append(container.name)
            except Exception as exc:
                report["errors"].append("container %s: %s" % (container.name, exc))

    for network in client.networks.list(filters=selector):
        if _is_old(network, now, max_age):
            try:
                network.remove()
                report["networks"].append(network.name)
            except Exception as exc:
                report["errors"].append("network %s: %s" % (network.name, exc))

    for volume in client.volumes.list(filters=selector):
        if _is_old(volume, now, max_age):
            try:
                volume.remove(force=True)
                report["volumes"].append(volume.name)
            except Exception as exc:
                report["errors"].append("volume %s: %s" % (volume.name, exc))
    return report


def main() -> int:
    import docker

    report = reap(docker.from_env())
    print(json.dumps(report))
    return 1 if report["errors"] else 0


if __name__ == "__main__":
    sys.exit(main())
