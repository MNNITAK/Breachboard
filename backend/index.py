"""Vercel entry point: exposes the FastAPI app from api/security_agent_rulebased.py."""

import os
import sys

_HERE = os.path.dirname(os.path.abspath(__file__))
for _path in (os.path.join(_HERE, "api"), os.path.join(_HERE, "rules")):
    if _path not in sys.path:
        sys.path.insert(0, _path)

from security_agent_rulebased import app  # noqa: E402,F401
