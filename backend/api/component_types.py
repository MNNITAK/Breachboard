"""
Component types known to the UI's component library.

The list comes from the shared catalog in rules/taxonomy.py, which the web app
also uses (generated into app/catalog/taxonomy.ts). AI-generated diagrams may
only use these types, so every generated node opens with a real properties
form. tests/test_catalog.py fails if the UI library drifts from the catalog.
"""

import os
import sys

_RULES = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "rules")
if _RULES not in sys.path:
    sys.path.insert(0, _RULES)

from taxonomy import TAXONOMY  # noqa: E402

COMPONENT_TYPES = frozenset(TAXONOMY)
