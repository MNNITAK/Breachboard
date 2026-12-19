"""
PDF report for a hardening (heal) result.

Built with reportlab from the deterministic rule-engine output only: every
number in the report comes from the scanner, none is generated text.
"""

import io
from datetime import datetime, timezone
from typing import Any, Dict, List
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

_SEVERITY_COLOURS = {
    "CRITICAL": colors.HexColor("#b91c1c"),
    "HIGH": colors.HexColor("#c2410c"),
    "MEDIUM": colors.HexColor("#a16207"),
    "LOW": colors.HexColor("#15803d"),
}


def _p(text: Any, style: ParagraphStyle) -> Paragraph:
    return Paragraph(escape(str(text)), style)


def _table(rows: List[List[Any]], widths: List[float], header: bool = True) -> Table:
    table = Table(rows, colWidths=widths, repeatRows=1 if header else 0)
    style = [
        ("FONTSIZE", (0, 0), (-1, -1), 8.5),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#cbd5e1")),
        ("LEFTPADDING", (0, 0), (-1, -1), 5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]
    if header:
        style += [
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1e293b")),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ]
    table.setStyle(TableStyle(style))
    return table


def build_healing_report(architecture: Dict[str, Any], heal: Dict[str, Any]) -> bytes:
    """Render the heal response for an architecture as a PDF and return the bytes."""
    styles = getSampleStyleSheet()
    body = ParagraphStyle("body", parent=styles["BodyText"], fontSize=9.5, leading=13)
    small = ParagraphStyle("small", parent=body, fontSize=8.5, leading=11)
    cell = ParagraphStyle("cell", parent=body, fontSize=8.5, leading=10.5)
    h1 = ParagraphStyle("h1", parent=styles["Heading1"], fontSize=18, spaceAfter=4)
    h2 = ParagraphStyle("h2", parent=styles["Heading2"], fontSize=12.5, spaceBefore=12, spaceAfter=5)

    metadata = architecture.get("metadata", {}) or {}
    summary = heal.get("healing_summary", {})
    analysis = heal.get("vulnerability_analysis", {})
    healed = heal.get("healed_architecture", {})
    changes = heal.get("changes_summary", {})
    recs = heal.get("recommendations", {})
    name = metadata.get("company_name") or "Untitled architecture"

    story: List[Any] = []
    story.append(_p("InsightX Security Hardening Report", h1))
    story.append(_p(f"Architecture: {name}", body))
    story.append(_p(f"Generated: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}", small))
    story.append(Spacer(1, 6))
    story.append(_p(
        "This report is produced by deterministic rules (OWASP Top 10, STRIDE, MITRE ATT&CK) applied to "
        "the architecture diagram. It reflects what the diagram shows, not a test of running systems. "
        "Cost and timeline figures are rough planning estimates.", small))

    # Summary
    story.append(_p("Summary", h2))
    risk_after = summary.get("risk_score_after")
    rows = [
        ["Measure", "Value"],
        ["Risk score before hardening", f"{summary.get('overall_risk_score', 'n/a')} / 100 ({summary.get('security_posture', 'n/a')})"],
        ["Risk score after proposed changes", f"{risk_after} / 100" if risk_after is not None else "n/a"],
        ["Findings (OWASP + STRIDE)", str(summary.get("total_vulnerabilities_found", "n/a"))],
        ["Components in diagram", str(len(architecture.get("nodes", [])))],
        ["Connections in diagram", str(len(architecture.get("connections", [])))],
        ["Security components proposed", str(changes.get("components_added", 0))],
        ["Connections to encrypt", str(changes.get("connections_modified", 0))],
    ]
    story.append(_table(rows, [75 * mm, 95 * mm]))

    # Severity breakdown
    breakdown = analysis.get("severity_breakdown") or {}
    if breakdown:
        story.append(_p("Findings by severity", h2))
        rows = [["Severity", "Count"]] + [[str(k).upper(), str(v)] for k, v in breakdown.items()]
        story.append(_table(rows, [75 * mm, 95 * mm]))

    # Findings
    findings = analysis.get("vulnerable_attacks") or []
    if findings:
        story.append(_p("Findings", h2))
        rows: List[List[Any]] = [["ID", "Finding", "Severity", "Affected"]]
        for f in findings:
            severity = str(f.get("severity", "")).upper()
            sev_style = ParagraphStyle("sev", parent=cell, textColor=_SEVERITY_COLOURS.get(severity, colors.black))
            affected = ", ".join(str(c) for c in (f.get("affected_components") or [])[:6]) or "architecture-wide"
            rows.append([
                _p(f.get("attack_id", ""), cell),
                _p(f.get("attack_name", ""), cell),
                _p(severity, sev_style),
                _p(affected, cell),
            ])
        story.append(_table(rows, [30 * mm, 75 * mm, 20 * mm, 45 * mm]))

    # Proposed changes
    added = [n for n in healed.get("nodes", []) if (n.get("properties") or {}).get("added_by") == "insightx_hardening"]
    if added or changes.get("improvements"):
        story.append(_p("Proposed changes", h2))
        if added:
            rows = [["Component to add", "Purpose"]]
            for node in added:
                rows.append([_p(node.get("name", ""), cell), _p((node.get("properties") or {}).get("description", ""), cell)])
            story.append(_table(rows, [65 * mm, 105 * mm]))
            story.append(Spacer(1, 5))
        for line in changes.get("improvements", []):
            story.append(_p(f"- {line}", body))

    # Actions
    actions = recs.get("immediate_actions") or []
    if actions:
        story.append(_p("Priority actions", h2))
        rows = [["Action", "Priority", "Effort", "Cost band"]]
        for a in actions[:15]:
            rows.append([_p(a.get("action", ""), cell), _p(a.get("priority", ""), cell),
                         _p(a.get("effort", ""), cell), _p(a.get("cost", ""), cell)])
        story.append(_table(rows, [80 * mm, 22 * mm, 25 * mm, 43 * mm]))

    story.append(_p("Planning estimates", h2))
    rows = [
        ["Estimate", "Value"],
        ["Indicative total cost", str(recs.get("estimated_total_cost", "n/a"))],
        ["Indicative timeline", str(recs.get("implementation_timeline", "n/a"))],
        ["Risk score reduction (measured by re-scan)", str(recs.get("risk_reduction", "n/a"))],
    ]
    story.append(_table(rows, [75 * mm, 95 * mm]))

    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer, pagesize=A4, leftMargin=20 * mm, rightMargin=20 * mm, topMargin=18 * mm, bottomMargin=18 * mm,
        title=f"InsightX Security Hardening Report - {name}", author="InsightX",
    )
    doc.build(story)
    return buffer.getvalue()
