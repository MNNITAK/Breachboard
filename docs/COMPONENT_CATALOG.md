# Component catalog, zones and protocols

The diagram vocabulary covers the whole path a request takes, from a user anywhere in the world to the
data and back: clients, the internet and ISPs, DNS, CDNs and the edge, networking, security controls,
identity, compute, data stores, messaging, AI, observability, DevOps and outside services.

## One source of truth

| What | Where |
|---|---|
| Every component type: category, label, description, **security roles**, default zone | `backend/rules/taxonomy.py` |
| Zone kinds and their trust levels | `backend/rules/taxonomy.py` (`ZONES`) |
| The same list for the web app (generated, do not edit) | `client/.../app/catalog/taxonomy.ts` |
| Configuration forms, common vulnerabilities and icons | `app/utils/componentRegistry.ts` (original 63) and `app/catalog/*.ts` (the rest) |
| Network and application protocols for connections | `app/catalog/protocols.ts` |

After changing `taxonomy.py`, regenerate the web copy:

```bash
python3 scripts/export_component_catalog.py          # write app/catalog/taxonomy.ts
python3 scripts/export_component_catalog.py --check  # CI-style check (also run by backend tests)
```

`backend/tests/test_catalog.py` fails if the web library and the catalog drift apart, if a type is defined
twice, or if the generated file is stale. The backend's `COMPONENT_TYPES` (types AI generation may use)
is derived from the catalog.

## Categories

| Category | Examples |
|---|---|
| Clients & users | Internet, end user, administrator, partner, API consumer, browser, SPA, mobile/desktop app, CLI, browser extension, POS, kiosk |
| Edge & global delivery | ISP, internet exchange, BGP edge router, anycast, DNS resolver, managed DNS, GeoDNS / global load balancer, CDN, origin shield, edge functions, DDoS protection, bot management, reverse proxy, API gateway |
| Networking | Firewalls (NGFW, security groups, NACLs), L4/L7 load balancers, internet/NAT/egress gateways, SWG, transit gateway, peering, private endpoints, Direct Connect / ExpressRoute, SD-WAN, VPN, ZTNA, bastion, Kubernetes ingress, service mesh, sidecar, taps, NAC, DHCP, NTP |
| Security controls | WAF, rate limiter, KMS, HSM, secrets, CA and certificate automation, tokenisation, DLP, SIEM, SOAR, threat intel, honeypots, EDR, runtime security, CSPM, scanners, policy engine, audit log, email security |
| Identity & access | IdP, OAuth/OIDC server, directory, MFA, CIAM, social login, identity-aware proxy, session store, workload identity, PAM |
| Compute & runtime | Web front end, BFF, GraphQL, gRPC, WebSocket, workers, cron, batch, stream processing, workflow orchestration, serverless, PaaS, VMs, bare metal, containers, Kubernetes cluster/node/pod, game and media servers |
| Data & storage | Relational, distributed SQL, document, key-value, wide-column, graph, time-series, search, cache, read replicas, DB proxy, warehouse, lake, object/block/file storage, DFS, backup, DR site |
| Messaging & integration | Queues, Kafka-style streaming, pub/sub, event bus, ESB, task queue, DLQ, MQTT, webhooks in and out, CDC, ETL, schema registry, iPaaS, notifications, email, SMS, push |
| AI & machine learning | Hosted and self-hosted LLMs, AI agent, MCP tool server, AI gateway, guardrails, vector DB, embeddings, RAG retrieval, model registry, feature store, GPU training, ML pipeline, LLM observability |
| Observability | Monitoring, metrics, logs, OpenTelemetry collector, tracing, APM, error tracking, alerting, dashboards, synthetic checks, status page |
| DevOps & platform | Source repo, CI/CD, build runners, artifact and container registries, signing, GitOps, IaC, config service, service discovery, feature flags, admin portal |
| External services | Third-party APIs, payments, cloud provider, SaaS, CRM, ERP, analytics, CAPTCHA, support platform |
| Industrial, IoT & specialised | IoT gateway, SCADA, PLC, HMI, historian, medical device, blockchain node, smart contract |

Every component has a properties form (5–8 sections: basic, security, network/deployment, resilience,
monitoring and component-specific settings) and a list of common vulnerabilities.

## How the rule engines understand new types

The engines classify a node by keyword-matching its name and type (`backend/rules/matching.py`). Each
catalog type also has **roles** written in the engines' vocabulary: `document_database` has the roles
`database, nosql, mongo`; `key_management_service` has `kms, encryption, key management`. When a node's
type is a catalog type, its roles count as matches, so every existing OWASP, STRIDE, MITRE and attack
rule applies to the new types without being rewritten. Roles are matched one at a time, so tokens never
combine across them.

## Zones and trust boundaries

Drag a zone from **Zones & trust boundaries** at the top of the library, then resize it around the
components that belong in it. Moving a zone carries everything inside it; double-click its label to
rename it; select it to change its type.

| Trust | Zones |
|---|---|
| 0 Untrusted | Internet, guest network |
| 1 Low | Partner network, DMZ, public subnet |
| 2 Internal | Corporate network, private subnet, cloud network (VPC/VNet), on-premises, Kubernetes namespace |
| 3 Sensitive | Data subnet |
| 4 Restricted | Management network, OT / industrial network |
| Location only | Region, availability zone |

A component belongs to the smallest trust zone containing its centre. When the diagram is analysed:

- each component gets `properties.zone`, `zone_name`, `trust_level`, and `region` / `availability_zone`
  from location frames;
- frames are sent as `network_zones` (kind, trust, bounds, member ids);
- components outside every frame take the catalog default: clients and outside services are on the
  internet;
- the API stamps `source_zone` / `target_zone` on every connection.

This turns on the STRIDE boundary rules that previously never fired: *unencrypted cross-boundary
communication* (STRIDE-TB-001) and *database exposed to the internet* (STRIDE-I-001). The OWASP
"flat network" check does not count the internet as a network segment.

Zones are saved with the diagram (`network_zones` with bounds) and kept when a heal or an attack
correction replaces the components.

## Protocols

The connection dialog has a searchable picker of 231 protocols in 17 groups (web and API, realtime, RPC,
messaging, databases, storage, remote access, identity, email, DNS and time, VPN and tunnelling,
routing, IoT, industrial, media, observability). Each protocol shows its layer, transport, default port
and whether it encrypts; plaintext protocols offer their secure alternative in one click. The chosen
protocol is saved on the connection as `properties.protocol` (with `protocol_layer` and `transport`), which
the rule engines already read; a protocol that always encrypts marks the connection encrypted.

## Tests

- `backend/tests/test_catalog.py`: drift between web library and catalog, roles, zone rules.
- `tests/zones.test.ts`, `tests/protocols.test.ts`: zone membership, save/load, library grouping, protocol data.
- `npm run test:e2e:zones` (`scripts/e2e-zones.mjs`, needs the app and API running): library, zone frames,
  dragging a zone with its contents, protocol picker, the analysis request and the backend's
  internet-exposure finding, saving.
