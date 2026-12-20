"""
InsightX lab control API: runs on the lab VM behind Caddy (HTTPS).

It lets the hosted web app, on behalf of a signed-in user, start a small lab
environment of real containers built from the user's diagram, list and run
attacks against it, and tear it down.

Safety model
- Every endpoint except /health requires a short-lived token signed with LAB_SHARED_SECRET
  (X-Gateway-Token; gateway_token.py): valid for 60 seconds, once, for this exact method,
  path, user and body. The secret itself is never sent. Without the secret configured the
  API refuses everything (fail closed).
- Per-user limits: LAB_REQUESTS_PER_MINUTE on every endpoint and LAB_ATTACKS_PER_MINUTE on
  attacks, answered with 429 and Retry-After. This API is a single process, so its in-memory
  counters and nonce cache are complete (no shared store needed).
- The vulnerable containers publish no host ports (LAB_PUBLISH_PORTS=false); only this
  API is reachable, and only through Caddy.
- One environment at a time (the VM has 1 GB of RAM), owned by one user (X-User-Id,
  set by the web app from the signed-in session), removed after LAB_ENV_TTL_SECONDS.
- Attacks are real (orchestrator.execute_attack runs the insightx/attacker container on
  the environment's internal network only; read-only, targets limited to that lab).
- Containment: no lab starts unless the host firewall checker (deploy/gcp-lab/lab-firewall.sh)
  has confirmed every rule within the last few minutes (lab_runtime.firewall_status).
- Cleanup: every lab resource carries breachboard.lab_id; lab_reaper.py (systemd timer)
  removes anything older than 20 minutes even if this process has crashed.

Run: uvicorn lab_api:app --host 127.0.0.1 --port 8090
"""

import asyncio
import logging
import os
import re
import time
import uuid
from collections import deque
from typing import Any, Deque, Dict, List, Optional

os.environ.setdefault("LAB_PUBLISH_PORTS", "false")

from fastapi import FastAPI, Request  # noqa: E402
from fastapi.responses import JSONResponse  # noqa: E402

import gateway_token  # noqa: E402
import lab_runtime  # noqa: E402
from orchestrator import orchestrator  # noqa: E402

logger = logging.getLogger("insightx.lab_api")

SECRET = os.environ.get("LAB_SHARED_SECRET", "").strip()
ENV_TTL_SECONDS = int(os.environ.get("LAB_ENV_TTL_SECONDS", "900"))
CREATE_TIMEOUT_SECONDS = int(os.environ.get("LAB_CREATE_TIMEOUT_SECONDS", "150"))
ATTACKS_PER_MINUTE = int(os.environ.get("LAB_ATTACKS_PER_MINUTE", "6"))
REQUESTS_PER_MINUTE = int(os.environ.get("LAB_REQUESTS_PER_MINUTE", "60"))
MAX_BODY_BYTES = 1_000_000

# Container templates the orchestrator can run, in the order they are placed.
SUPPORTED = ("firewall", "web_server", "database_server", "user_workstation")

# Diagram types mapped onto those templates by whole-word match on the type name.
_TYPE_WORDS = (
    ("database_server", {"database", "db", "sql", "mysql", "postgres", "postgresql", "mongodb", "mongo",
                         "redis", "cache", "datastore", "warehouse", "mariadb", "cassandra", "dynamodb"}),
    ("firewall", {"firewall", "waf", "ids", "ips", "ngfw", "utm"}),
    ("user_workstation", {"workstation", "laptop", "desktop", "pc", "endpoint", "client", "user", "employee",
                          "mobile", "browser", "terminal", "kiosk"}),
    ("web_server", {"web", "server", "api", "app", "application", "service", "backend", "frontend", "gateway",
                    "proxy", "nginx", "apache", "microservice", "cms", "portal", "load", "balancer"}),
)

_SAFE_ID = re.compile(r"^[A-Za-z0-9_.:-]{1,128}$")


def lab_type(node_type: str) -> Optional[str]:
    """The container template for a diagram node type, or None when it has no lab equivalent."""
    if node_type in SUPPORTED:
        return node_type
    words = set(re.split(r"[^a-z0-9]+", node_type.lower()))
    for target, keywords in _TYPE_WORDS:
        if words & keywords:
            return target
    return None


def plan_components(nodes: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Pick at most one node per container template; report what was left out and why."""
    chosen: Dict[str, Dict[str, str]] = {}
    skipped: List[Dict[str, str]] = []
    for node in nodes[:500]:
        if not isinstance(node, dict):
            continue
        node_type = str(node.get("type") or node.get("component_type") or "")
        name = str(node.get("name") or node_type or "component")[:80]
        target = lab_type(node_type)
        if target is None:
            skipped.append({"name": name, "type": node_type, "reason": "no lab container for this type"})
        elif target in chosen:
            skipped.append({"name": name, "type": node_type, "reason": f"one {target} per lab (1 GB VM)"})
        else:
            chosen[target] = {"name": name, "type": node_type, "lab_type": target}
    components = [dict(chosen[t], id=f"c{i}") for i, t in enumerate(SUPPORTED) if t in chosen]
    return {"components": components, "skipped": skipped}


# ---------------------------------------------------------------- state

_lock = asyncio.Lock()
_env: Optional[Dict[str, Any]] = None
_attack_hits: Dict[str, Deque[float]] = {}
_request_hits: Dict[str, Deque[float]] = {}
_nonces: Dict[str, float] = {}


def _seen_before(nonce: str, ttl: int) -> bool:
    """Single-use nonces for gateway tokens (one process, so a dict is the whole store)."""
    now = _now()
    if len(_nonces) > 10_000:
        for stale in [n for n, expires in _nonces.items() if expires <= now]:
            del _nonces[stale]
    if _nonces.get(nonce, 0) > now:
        return True
    _nonces[nonce] = now + ttl
    return False


def _limit(hits_by_user: Dict[str, Deque[float]], user: str, per_minute: int) -> Optional[int]:
    """None if allowed (and counted); otherwise seconds until the oldest hit leaves the window."""
    hits = hits_by_user.setdefault(user, deque())
    now = _now()
    while hits and now - hits[0] >= 60:
        hits.popleft()
    if len(hits) >= per_minute:
        return max(1, int(60 - (now - hits[0]) + 0.999))
    hits.append(now)
    return None


def _now() -> float:
    return time.time()


def _summary(env: Dict[str, Any]) -> Dict[str, Any]:
    status = orchestrator.get_environment_status(env["id"]) if env.get("ready") else {}
    containers = status.get("containers", {})
    return {
        "environment_id": env["id"],
        "state": env["state"],
        "created_at": env["created_at"],
        "expires_in": max(0, int(env["expires_at"] - _now())),
        "components": [
            dict(component, status=containers.get(component["id"], {}).get("status", env["state"]))
            for component in env["components"]
        ],
        "skipped": env["skipped"],
        "attacks_run": env["attacks_run"],
        "error": env.get("error"),
    }


async def _destroy(env_id: str) -> None:
    global _env
    try:
        await orchestrator.cleanup_environment(env_id)
    finally:
        if _env and _env["id"] == env_id:
            _env = None


def _remove_leftovers() -> None:
    """Remove lab containers (with their volumes) and networks left by a previous run of this service."""
    client = orchestrator.client
    for label in (lab_runtime.LABEL_LAB_ID, "insightx.environment"):
        for container in client.containers.list(all=True, filters={"label": label}):
            try:
                container.remove(force=True, v=True)
            except Exception as exc:  # pragma: no cover - best effort; the reaper retries
                logger.warning("could not remove %s: %s", container.name, exc)
    for network in client.networks.list(filters={"label": lab_runtime.LABEL_LAB_ID}):
        try:
            network.remove()
        except Exception as exc:  # pragma: no cover - best effort
            logger.warning("could not remove network %s: %s", network.name, exc)


async def _reaper() -> None:
    while True:
        await asyncio.sleep(20)
        env = _env
        if env and env["state"] != "creating" and env["expires_at"] <= _now():
            logger.info("environment %s expired; removing it", env["id"])
            async with _lock:
                await _destroy(env["id"])


# ---------------------------------------------------------------- app

app = FastAPI(title="InsightX lab control API", docs_url=None, redoc_url=None, openapi_url=None)


@app.on_event("startup")
async def _startup() -> None:
    await asyncio.to_thread(_remove_leftovers)
    asyncio.create_task(_reaper())


def _error(status: int, message: str, retry_after: Optional[int] = None, **extra: Any) -> JSONResponse:
    headers = {"Retry-After": str(retry_after)} if retry_after else None
    return JSONResponse(status_code=status, content={"detail": message, **extra}, headers=headers)


@app.middleware("http")
async def _guard(request: Request, call_next):
    if request.url.path == "/health":
        return await call_next(request)
    if not SECRET:
        return _error(503, "Lab API is not configured")
    length = request.headers.get("content-length")
    if length and length.isdigit() and int(length) > MAX_BODY_BYTES:
        return _error(413, "Request body is too large")
    user = request.headers.get("X-User-Id", "")
    path = request.url.path + ("?" + request.url.query if request.url.query else "")
    ok, reason = gateway_token.verify(SECRET, request.headers.get(gateway_token.TOKEN_HEADER, ""), request.method,
                                      path, user, await request.body(), _seen_before)
    if not ok:
        logger.warning("refused %s %s: %s", request.method, request.url.path, reason)
        return _error(401, "Unauthorized")
    if not _SAFE_ID.match(user):
        return _error(400, "X-User-Id is required")
    retry_after = _limit(_request_hits, user, REQUESTS_PER_MINUTE)
    if retry_after:
        return _error(429, "Too many requests; slow down", retry_after=retry_after)
    request.state.user = user
    return await call_next(request)


def _owned(request: Request, env_id: str) -> Optional[JSONResponse]:
    if not _env or _env["id"] != env_id or _env["owner"] != request.state.user:
        return _error(404, "No such lab environment")
    return None


@app.get("/health")
async def health() -> Dict[str, Any]:
    return {"status": "ok"}


@app.get("/lab/status")
async def status(request: Request) -> Dict[str, Any]:
    env = _env
    mine = bool(env and env["owner"] == request.state.user)
    return {
        "busy": env is not None,
        "mine": mine,
        "busy_for": max(0, int(env["expires_at"] - _now())) if env and not mine else 0,
        "environment": _summary(env) if mine else None,
        "ttl_seconds": ENV_TTL_SECONDS,
        "supported_types": list(SUPPORTED),
        "attacks_simulated": False,
        "containment": dict(zip(("ok", "reason"), lab_runtime.firewall_status())),
    }


@app.post("/lab/environments")
async def create_environment(request: Request):
    global _env
    try:
        body = await request.json()
    except Exception:
        return _error(422, "Body must be JSON")
    nodes = body.get("architecture", {}).get("nodes") if isinstance(body, dict) else None
    if not isinstance(nodes, list):
        return _error(422, "architecture.nodes must be a list")
    plan = plan_components(nodes)
    if not plan["components"]:
        return _error(422, "Nothing in this diagram maps to a lab container", skipped=plan["skipped"])
    contained, reason = lab_runtime.firewall_status()
    if not contained:
        logger.error("refusing to start a lab: %s", reason)
        return _error(503, "The lab is unavailable: its host firewall is not confirmed (%s)." % reason)

    async with _lock:
        if _env is not None:
            if _env["owner"] == request.state.user:
                return _error(409, "You already have a lab running", environment=_summary(_env))
            return _error(409, "The lab is in use by someone else", busy_for=max(0, int(_env["expires_at"] - _now())))
        env_id = "e" + uuid.uuid4().hex[:12]
        _env = {
            "id": env_id,
            "owner": request.state.user,
            "state": "creating",
            "ready": False,
            "created_at": _now(),
            "expires_at": _now() + ENV_TTL_SECONDS,
            "components": plan["components"],
            "skipped": plan["skipped"],
            "attacks_run": [],
        }
        architecture = {
            "nodes": [{"id": c["id"], "type": c["lab_type"], "name": c["name"]} for c in plan["components"]],
            "connections": [],
        }
        try:
            await asyncio.wait_for(
                orchestrator.create_virtual_environment(architecture, env_id), CREATE_TIMEOUT_SECONDS
            )
        except Exception as exc:
            logger.exception("creating %s failed", env_id)
            await _destroy(env_id)
            message = "timed out" if isinstance(exc, asyncio.TimeoutError) else "failed"
            return _error(502, f"Starting the lab {message}. Try again in a minute.")
        _env["state"] = "running"
        _env["ready"] = True
        _env["expires_at"] = _now() + ENV_TTL_SECONDS
        return {"environment": _summary(_env)}


@app.get("/lab/environments/{env_id}")
async def get_environment(env_id: str, request: Request):
    return _owned(request, env_id) or {"environment": _summary(_env)}


@app.get("/lab/environments/{env_id}/attacks")
async def list_attacks(env_id: str, request: Request):
    denied = _owned(request, env_id)
    if denied:
        return denied
    return {"attacks": await orchestrator.list_available_attacks(env_id), "simulated": False}


@app.post("/lab/environments/{env_id}/attacks")
async def run_attack(env_id: str, request: Request):
    denied = _owned(request, env_id)
    if denied:
        return denied
    if _env["state"] != "running":
        return _error(409, "The lab is not running yet")
    try:
        body = await request.json()
    except Exception:
        return _error(422, "Body must be JSON")
    attack_id = body.get("attack_id") if isinstance(body, dict) else None
    available = {a["id"] for a in await orchestrator.list_available_attacks(env_id)}
    if attack_id not in available:
        return _error(422, "Unknown attack_id", available=sorted(available))

    retry_after = _limit(_attack_hits, request.state.user, ATTACKS_PER_MINUTE)
    if retry_after:
        return _error(429, "Too many attacks; wait a minute", retry_after=retry_after)
    now = _now()

    try:
        result = await orchestrator.execute_attack(env_id, attack_id)
    except FileNotFoundError:
        return _error(501, "This attack has no script in the lab yet")
    except Exception:
        logger.exception("attack %s on %s failed", attack_id, env_id)
        return _error(502, "The attack failed to run. Try again.")
    result["simulated"] = bool(result.get("results", {}).get("simulated", False))
    _env["attacks_run"].append({"attack_id": attack_id, "at": now})
    return {"result": result}


@app.delete("/lab/environments/{env_id}")
async def delete_environment(env_id: str, request: Request):
    denied = _owned(request, env_id)
    if denied:
        return denied
    async with _lock:
        await _destroy(env_id)
    return {"deleted": env_id}
