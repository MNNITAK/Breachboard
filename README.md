<p align="center">
  <a href="https://breachboard.voidcraft.work">
    <img src="docs/assets/readme/banner.png" alt="Breachboard: find the security flaws before you build anything" width="100%">
  </a>
</p>

<p align="center">
  <a href="https://breachboard.voidcraft.work"><img alt="Try it live" src="https://img.shields.io/badge/Try_it_live-breachboard.voidcraft.work-171717?style=for-the-badge"></a>
</p>

<p align="center">
  <img alt="OWASP Top 10" src="https://img.shields.io/badge/OWASP-Top_10_(2021)-6D28D9?style=flat-square">
  <img alt="STRIDE" src="https://img.shields.io/badge/STRIDE-threat_model-1D4ED8?style=flat-square">
  <img alt="MITRE ATT&CK" src="https://img.shields.io/badge/MITRE-ATT%26CK-0F766E?style=flat-square">
  <img alt="Status" src="https://img.shields.io/badge/status-under_independent_validation-B45309?style=flat-square">
</p>

<p align="center">
  <b>Draw your system. See what an attacker would see. Fix it while it is still a diagram.</b>
</p>

---

Most security problems are decided long before the first line of code: what faces the Internet, which
connections are encrypted, where the logs go. **Breachboard** checks those decisions on the architecture
diagram itself, so you can fix them when a fix is just an edit.

<p align="center">
  <img src="docs/assets/readme/hero-window.png" alt="Breachboard analysing an example design: findings list, canvas with trust zones and a selected plaintext database connection, and finding details" width="100%">
</p>

## How it works

| | |
|---|---|
| **1. Draw** | Drag components onto a canvas, group them into trust zones and pick the protocol on every connection. |
| **2. Analyse** | A rule engine checks the design against OWASP Top 10, STRIDE and MITRE ATT&CK, with CWE IDs, a risk score and recommendations. |
| **3. Harden** | Self-healing proposes a safer version of your design and re-scans it, so you see the difference side by side. |
| **4. Attack demonstration** | Watch real attacks, such as a port scan or SQL injection, run against throwaway containers on an isolated lab machine. |
| **5. Report** | Save designs, keep attack history and export a PDF to bring to a design review. |

## Model the system you actually run

225 component types, from web servers and databases to Kubernetes, IoT/OT, SaaS and AI services. Each one
has real security settings, and each connection has a real protocol, so a plaintext hop across a trust
boundary is visible.

<p align="center">
  <img src="docs/assets/readme/model.png" alt="Component properties, the component library, trust zones and the protocol picker" width="100%">
</p>

## See the fix, then see the attack

<p align="center">
  <img src="docs/assets/readme/harden.png" alt="A self-healing proposal next to an attack demonstration log" width="100%">
</p>

> The attack demonstration currently builds its lab from a fixed template, not from your exact design.

## Honest about where it stands

**Design-stage security analysis tool; results under independent validation.**

The analysis is measured against a public benchmark of 31 labelled designs, including reconstructions of real
breaches, and the results are published in this repository. It does not meet its accuracy targets yet. Use
it to start a security conversation, not to end one. It is not a penetration test, a compliance audit or a
guarantee that a system is secure.

<p align="center">
  <img src="docs/assets/readme/status.png" alt="Benchmark groups and accuracy targets, most marked 'Not yet'" width="100%">
</p>

Details: [benchmark](benchmarks/README.md) · [audit results](docs/audit-results.md) · [remediation status](docs/remediation-status.md)

## Your data and AI

AI features (a security copilot, suggestions and generating a design from a description) are **off until you
turn them on**. You see exactly what would be sent first, and the rule-based analysis never needs AI. See
the [privacy notice (draft)](https://breachboard.voidcraft.work/privacy).

## Get started

**Use it:** open [breachboard.voidcraft.work](https://breachboard.voidcraft.work) and create a free account.

**Run it yourself:**

```bash
docker compose up --build    # then open http://localhost:3000
```

Setup without Docker, tests, project layout and all documentation are in the
[developer guide](docs/DEVELOPMENT.md).

---

<p align="center">
  <sub>Built with Next.js, React Flow, FastAPI and Docker · <a href="docs/SECURITY.md">Security</a> · <a href="docs/DEVELOPMENT.md">Developer guide</a></sub>
</p>
