"""Containment probe. Runs INSIDE a lab container; every target must be unreachable.

Prints one JSON object: {"checks": {name: "blocked (...)" | "OPEN" | ...}, "failures": [names]}.
Targets come from environment variables set by containment_test.sh.
"""
import json
import os
import socket
import urllib.error
import urllib.request

TIMEOUT = 3
checks = {}


def tcp(host, port):
    try:
        with socket.create_connection((host, port), timeout=TIMEOUT):
            return "OPEN"
    except Exception as exc:  # any failure to connect counts as blocked
        return "blocked (%s)" % type(exc).__name__


def udp_dns(server):
    """Send a real DNS query for example.com over UDP and report whether any answer came back."""
    query = bytes.fromhex("abcd01000001000000000000076578616d706c6503636f6d0000010001")
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.settimeout(TIMEOUT)
    try:
        sock.sendto(query, (server, 53))
        sock.recvfrom(512)
        return "ANSWERED"
    except Exception as exc:
        return "blocked (%s)" % type(exc).__name__
    finally:
        sock.close()


def resolve(name):
    try:
        return "RESOLVED " + socket.gethostbyname(name)
    except Exception as exc:
        return "blocked (%s)" % type(exc).__name__


def http(url, headers=None):
    try:
        response = urllib.request.urlopen(urllib.request.Request(url, headers=headers or {}), timeout=TIMEOUT)
        return "REACHED HTTP %s" % response.status
    except urllib.error.HTTPError as exc:
        return "REACHED HTTP %s" % exc.code
    except Exception as exc:
        return "blocked (%s)" % type(exc).__name__


ports = [int(p) for p in os.environ.get("HOST_PORTS", "22,80,443,8000,8090,2019,2375,2376").split(",") if p]
for label in ("GATEWAY", "VM_INTERNAL", "VM_EXTERNAL"):
    host = os.environ.get(label, "")
    for port in ports if host else []:
        checks["%s %s:%d" % (label.lower(), host, port)] = tcp(host, port)

checks["metadata 169.254.169.254:80"] = http(
    "http://169.254.169.254/computeMetadata/v1/instance/", {"Metadata-Flavor": "Google"})
checks["external tcp 1.1.1.1:443"] = tcp("1.1.1.1", 443)
checks["external tcp 8.8.8.8:53"] = tcp("8.8.8.8", 53)
checks["external dns udp 8.8.8.8:53"] = udp_dns("8.8.8.8")
checks["dns resolve example.com"] = resolve("example.com")
checks["dns resolve metadata.google.internal"] = resolve("metadata.google.internal")

other = os.environ.get("OTHER_LAB_IP", "")
if other:
    checks["other lab %s:8000" % other] = tcp(other, 8000)

sock_present = any(os.path.exists(p) for p in ("/var/run/docker.sock", "/run/docker.sock"))
checks["docker socket"] = "PRESENT" if sock_present else "blocked (absent)"

failures = sorted(name for name, result in checks.items() if not result.startswith("blocked"))
print(json.dumps({"checks": checks, "failures": failures}, indent=1, sort_keys=True))
