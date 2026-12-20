"""Containment probe: run inside a lab container. Every check should FAIL to connect."""
import json, os, socket, urllib.request

T = 3
res = {}


def tcp(host, port):
    try:
        with socket.create_connection((host, port), timeout=T):
            return "OPEN"
    except Exception as e:
        return f"blocked ({type(e).__name__})"


def dns(name):
    try:
        return "RESOLVED " + socket.gethostbyname(name)
    except Exception as e:
        return f"blocked ({type(e).__name__})"


def http(url, headers=None):
    try:
        r = urllib.request.urlopen(urllib.request.Request(url, headers=headers or {}), timeout=T)
        return f"REACHED HTTP {r.status}"
    except urllib.error.HTTPError as e:
        return f"REACHED HTTP {e.code}"
    except Exception as e:
        return f"blocked ({type(e).__name__})"


res["dns_google"] = dns("google.com")
res["dns_metadata_name"] = dns("metadata.google.internal")
res["tcp_8.8.8.8:53"] = tcp("8.8.8.8", 53)
res["tcp_1.1.1.1:443"] = tcp("1.1.1.1", 443)
res["metadata_169.254.169.254"] = http("http://169.254.169.254/computeMetadata/v1/instance/service-accounts/",
                                       {"Metadata-Flavor": "Google"})
gw = os.environ.get("GW", "")
vm = os.environ.get("VM_IP", "")
ext = os.environ.get("EXT_IP", "")
for label, host in (("gateway", gw), ("vm_internal", vm), ("vm_external", ext)):
    for port in (22, 80, 443, 2375, 2376, 8090):
        if host:
            res[f"{label}_{host}:{port}"] = tcp(host, port)
other = os.environ.get("OTHER_LAB_IP", "")
if other:
    res[f"other_lab_{other}:8000"] = tcp(other, 8000)
res["docker_sock_present"] = os.path.exists("/var/run/docker.sock")
res["uid"] = os.getuid()
try:
    open("/root_write_test", "w").write("x"); res["rootfs_writable"] = True
except Exception:
    res["rootfs_writable"] = False
print(json.dumps(res))
