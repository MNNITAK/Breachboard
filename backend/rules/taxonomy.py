"""
The component catalog: every component type the product knows, with its library
category, display label, one-line description and security *roles*.

Roles connect new component types to the rule engines without touching every
rule. The engines decide what a node is by keyword-matching its name and type
(see matching.py). When the type is a catalog entry, its roles are matched too,
so a "document_database" counts as a database and a "key_management_service" as
an encryption control. Roles must use the engines' vocabulary:

  database, storage, bucket, cache, api, graphql, web server, load balancer, proxy,
  reverse_proxy, forward_proxy, waf, firewall, nacl, ids, intrusion, siem, log,
  logging, monitor, network_monitor, encryption, kms, hsm, key management, mfa,
  auth, identity, oauth, ldap, sso, backup, recovery, vpn, container, docker, pod,
  kubernetes, cloud, admin, management, console, dashboard, internal, backend, edge,
  dmz, public, external, internet, ci, pipeline, signing, rate_limit, throttle,
  validation, dlp, email, email gateway, edr, llm (AI rules), agent (AI rules)

Only give a role when the component really plays it: "api"/"web"/"public" make a
node count as internet-facing, "auth" makes it satisfy authentication checks.

`default_zone` is the trust zone a component is in when it is not drawn inside a
zone frame (clients and outside services live on the internet).

The UI library (client/.../app/utils/componentRegistry.ts and app/catalog/*.ts)
must define exactly these types; tests/test_catalog.py enforces it.
"""

from typing import Dict, NamedTuple, Optional, Tuple


class Component(NamedTuple):
    category: str
    label: str
    description: str
    roles: Tuple[str, ...] = ()
    default_zone: Optional[str] = None


C = Component

# Library categories, in display order.
CATEGORIES: Dict[str, str] = {
    "clients": "Clients & users",
    "edge": "Edge & global delivery",
    "network": "Networking",
    "security": "Security controls",
    "identity": "Identity & access",
    "compute": "Compute & runtime",
    "data": "Data & storage",
    "messaging": "Messaging & integration",
    "ai": "AI & machine learning",
    "observability": "Observability",
    "devops": "DevOps & platform",
    "external": "External services",
    "industrial": "Industrial, IoT & specialised",
}

TAXONOMY: Dict[str, Component] = {
    # ------------------------------------------------------------------ clients
    "internet": C("clients", "Internet", "The public internet: untrusted traffic from anywhere in the world", ("internet", "external", "public"), "internet"),
    "end_user": C("clients", "End user", "Anonymous or signed-in customer using the product", ("external", "user"), "internet"),
    "admin_user": C("clients", "Administrator", "Operator or administrator with privileged access", ("admin",), "internet"),
    "partner_organization": C("clients", "Partner organisation", "Business partner or B2B customer integrating over the network", ("external", "third-party"), "internet"),
    "api_consumer": C("clients", "API consumer", "Third-party developer or system calling a public API", ("external", "third-party"), "internet"),
    "web_browser": C("clients", "Web browser", "Browser running the web front end (cookies, local storage, JavaScript)", ("external",), "internet"),
    "spa_frontend": C("clients", "Single-page app", "Client-side web app (React, Vue, Angular) served as static assets", ("external",), "internet"),
    "mobile_app": C("clients", "Mobile app", "Native or cross-platform iOS/Android application", ("external",), "internet"),
    "desktop_app": C("clients", "Desktop app", "Installed desktop application (Electron, native)", ("external",), "internet"),
    "cli_tool": C("clients", "CLI / SDK client", "Command-line tool or SDK calling the platform's APIs", ("external",), "internet"),
    "browser_extension": C("clients", "Browser extension", "Extension with access to pages and browser storage", ("external",), "internet"),
    "pos_terminal": C("clients", "Point-of-sale terminal", "Card-present payment terminal or till", ()),
    "kiosk": C("clients", "Kiosk", "Unattended public terminal (self-service, check-in, ticketing)", ("public",)),
    "user_device": C("clients", "User device", "Personal laptop, desktop or tablet"),
    "user_workstation": C("clients", "User workstation", "Employee workstation on the corporate network"),
    "admin_workstation": C("clients", "Admin workstation", "Hardened workstation used for administration"),
    "mobile_device": C("clients", "Mobile device", "Phone or tablet hardware"),
    "iot_device": C("clients", "IoT device", "Connected sensor or smart device"),

    # --------------------------------------------------------------------- edge
    "isp_network": C("edge", "ISP network", "Internet service provider access network between users and the internet", ("external", "internet"), "internet"),
    "internet_exchange_point": C("edge", "Internet exchange point", "IXP where networks peer and exchange traffic", ("external", "internet"), "internet"),
    "edge_router": C("edge", "Edge router (BGP)", "Border router announcing routes to the internet over BGP", ("edge", "router")),
    "anycast_network": C("edge", "Anycast network", "Same IP announced from many locations; users reach the nearest", ("edge",)),
    "dns_resolver": C("edge", "DNS resolver", "Recursive resolver (ISP, 1.1.1.1, 8.8.8.8) answering client lookups", ("dns",)),
    "dns_server": C("edge", "Authoritative DNS server", "Self-hosted authoritative name server"),
    "dns_provider": C("edge", "Managed DNS", "Managed authoritative DNS (Route 53, Cloudflare DNS)", (), "internet"),
    "global_load_balancer": C("edge", "Global load balancer / GeoDNS", "Routes users to the nearest healthy region (latency, geo, failover)", ("load balancer", "edge")),
    "cdn": C("edge", "CDN", "Content delivery network caching content near users"),
    "cdn_provider": C("edge", "CDN provider", "Third-party CDN service", (), "internet"),
    "origin_shield": C("edge", "Origin shield", "Mid-tier CDN cache that protects the origin from cache misses", ("edge", "cache")),
    "edge_function": C("edge", "Edge function", "Code running at CDN points of presence (Workers, Lambda@Edge)", ("edge", "serverless")),
    "ddos_protection": C("edge", "DDoS protection", "Volumetric attack scrubbing and absorption (Shield, Cloudflare)", ("edge", "rate_limit", "throttle")),
    "bot_management": C("edge", "Bot management", "Detects and blocks automated abuse, scraping and credential stuffing", ("edge", "rate_limit")),
    "reverse_proxy": C("edge", "Reverse proxy", "Terminates client connections and forwards them to origins (Nginx, Envoy, HAProxy)", ("reverse_proxy", "proxy", "edge")),
    "api_gateway": C("edge", "API gateway", "Single entry point for APIs: routing, auth, quotas"),

    # ------------------------------------------------------------------ network
    "firewall": C("network", "Firewall", "Network firewall filtering traffic between zones"),
    "network_firewall": C("network", "Next-gen firewall", "Layer 7 firewall with application awareness and threat prevention", ("firewall",)),
    "security_group": C("network", "Security group", "Stateful cloud firewall attached to instances", ("firewall", "security_group")),
    "network_acl": C("network", "Network ACL", "Stateless subnet-level allow/deny rules", ("firewall", "nacl")),
    "load_balancer": C("network", "Load balancer", "Distributes traffic across servers"),
    "application_load_balancer": C("network", "Application load balancer (L7)", "HTTP-aware load balancer with path and host routing", ("load balancer", "alb")),
    "network_load_balancer": C("network", "Network load balancer (L4)", "TCP/UDP load balancer with static IPs and very high throughput", ("load balancer", "nlb")),
    "internet_gateway": C("network", "Internet gateway", "Connects a cloud network to the internet", ("edge",)),
    "nat_gateway": C("network", "NAT gateway", "Lets private resources reach out to the internet without being reachable"),
    "egress_gateway": C("network", "Egress gateway", "Controlled, inspected outbound path to the internet", ("forward_proxy", "proxy")),
    "proxy_server": C("network", "Forward proxy", "Outbound proxy for clients and servers"),
    "secure_web_gateway": C("network", "Secure web gateway", "Filters and inspects users' web traffic (SWG)", ("forward_proxy", "proxy")),
    "router": C("network", "Router", "Routes traffic between networks"),
    "switch": C("network", "Switch", "Layer 2/3 switch connecting hosts"),
    "transit_gateway": C("network", "Transit gateway", "Hub that connects many cloud networks and on-premises links", ("router",)),
    "vpc_peering": C("network", "Network peering", "Private connection between two cloud networks", ("private",)),
    "private_endpoint": C("network", "Private endpoint", "Private Link endpoint reaching a service without the internet", ("private", "internal")),
    "dedicated_interconnect": C("network", "Dedicated interconnect", "Private circuit to the cloud (Direct Connect, ExpressRoute)", ("private",)),
    "sd_wan": C("network", "SD-WAN", "Software-defined WAN linking branch offices", ("router",)),
    "vpn_gateway": C("network", "VPN gateway", "Encrypted tunnel endpoint (site-to-site or remote access)"),
    "ztna_gateway": C("network", "Zero-trust access gateway", "Identity-aware access to private apps without a network VPN", ("vpn", "identity")),
    "bastion_host": C("network", "Bastion host", "Hardened jump host for administrative access"),
    "remote_access_portal": C("network", "Remote access portal", "Portal for remote users to reach internal apps"),
    "ingress_controller": C("network", "Kubernetes ingress", "Routes external HTTP traffic into a Kubernetes cluster", ("reverse_proxy", "load balancer", "kubernetes")),
    "service_mesh": C("network", "Service mesh", "Service-to-service mTLS, retries and policy (Istio, Linkerd)", ("kubernetes", "proxy")),
    "sidecar_proxy": C("network", "Sidecar proxy", "Per-pod proxy carrying the service mesh (Envoy)", ("proxy", "container")),
    "ids_ips": C("network", "IDS / IPS", "Intrusion detection and prevention"),
    "network_tap": C("network", "Network tap / packet broker", "Copies traffic to monitoring and detection tools", ("network_monitor", "traffic_analysis")),
    "network_access_control": C("network", "Network access control", "Admits only known, compliant devices to the network (802.1X)", ("nacl",)),
    "dhcp_server": C("network", "DHCP server", "Assigns IP addresses and network settings"),
    "ntp_server": C("network", "NTP server", "Time source; accurate time underpins TLS, tokens and logs"),
    "wireless_access_point": C("network", "Wireless access point", "Wi-Fi access point"),

    # ----------------------------------------------------------------- security
    "waf": C("security", "Web application firewall", "Filters malicious HTTP traffic"),
    "rate_limiter": C("security", "Rate limiter", "Caps request rates per client, key or route", ("rate_limit", "throttle")),
    "key_management_service": C("security", "Key management (KMS)", "Creates, rotates and controls encryption keys", ("kms", "encryption", "key management")),
    "hardware_security_module": C("security", "Hardware security module", "Tamper-resistant hardware holding keys (HSM)", ("hsm", "encryption")),
    "secrets_manager": C("security", "Secrets manager", "Stores and rotates credentials and API keys"),
    "certificate_authority": C("security", "Certificate authority", "Issues TLS and identity certificates"),
    "certificate_manager": C("security", "Certificate manager", "Automates TLS certificate issuance and renewal (ACME, cert-manager)", ("tls", "certificate")),
    "encryption_gateway": C("security", "Encryption gateway", "Encrypts data in transit or at rest on behalf of applications"),
    "tokenization_service": C("security", "Tokenisation service", "Replaces sensitive data (card numbers, PII) with tokens", ("data protection", "dlp")),
    "dlp_system": C("security", "Data loss prevention", "Detects and blocks sensitive data leaving the organisation"),
    "siem": C("security", "SIEM", "Security event collection, correlation and alerting"),
    "soar": C("security", "SOAR", "Automated incident response playbooks", ("siem", "security_monitoring")),
    "threat_intelligence_platform": C("security", "Threat intelligence", "Feeds of known-bad indicators for detection", ("security_monitoring",)),
    "honeypot": C("security", "Honeypot / deception", "Decoy systems that reveal attackers", ("intrusion", "ids")),
    "endpoint_protection": C("security", "Endpoint protection (EDR)", "Detects and blocks malware on endpoints"),
    "runtime_security": C("security", "Runtime / container security", "Detects attacks inside running containers and hosts (CWPP)", ("container", "intrusion")),
    "cloud_security_posture": C("security", "Cloud security posture (CSPM)", "Continuously checks cloud configuration for misconfigurations", ("monitor",)),
    "vulnerability_scanner": C("security", "Vulnerability scanner", "Scans hosts and images for known vulnerabilities"),
    "code_security_scanner": C("security", "Code security scanning", "SAST, dependency (SCA) and secret scanning in the pipeline", ("validation",)),
    "penetration_testing": C("security", "Penetration testing", "Planned offensive testing of the system"),
    "policy_engine": C("security", "Policy engine", "Central authorisation decisions (OPA, Cedar)", ("authorization",)),
    "audit_log_service": C("security", "Audit log", "Tamper-evident record of who did what", ("log", "logging")),
    "email_security_gateway": C("security", "Email security gateway", "Filters phishing and malware in email", ("email gateway", "email_security")),
    "mobile_device_management": C("security", "Mobile device management", "Enforces policy on mobile devices"),

    # ----------------------------------------------------------------- identity
    "identity_provider": C("identity", "Identity provider", "SSO identity provider (Okta, Entra ID, Auth0)"),
    "authentication_service": C("identity", "Authentication service", "Verifies user credentials and issues sessions or tokens"),
    "oauth_authorization_server": C("identity", "OAuth / OIDC server", "Issues access and ID tokens (OAuth 2.1, OpenID Connect)", ("oauth", "oidc", "auth")),
    "directory_service": C("identity", "Directory service", "User and group directory (Active Directory, LDAP)", ("ldap", "identity", "auth")),
    "mfa_service": C("identity", "MFA service", "Second factor: TOTP, push, WebAuthn/passkeys", ("mfa",)),
    "customer_identity": C("identity", "Customer identity (CIAM)", "Sign-up, login and profile management for customers", ("identity", "auth")),
    "external_identity_provider": C("identity", "Social / external login", "Sign in with Google, Apple, Microsoft, GitHub", ("identity", "oauth", "external"), "internet"),
    "identity_aware_proxy": C("identity", "Identity-aware proxy", "Authenticates every request before it reaches an internal app", ("auth", "proxy")),
    "session_store": C("identity", "Session store", "Server-side session and token storage", ("cache",)),
    "workload_identity": C("identity", "Workload identity", "Cryptographic identity for services (SPIFFE, IAM roles)", ("identity", "iam")),
    "privileged_access_management": C("identity", "Privileged access management", "Vaults and records privileged sessions"),

    # ------------------------------------------------------------------ compute
    "web_server": C("compute", "Web server", "Serves web pages and static content"),
    "web_frontend": C("compute", "Web front end (SSR)", "Server-rendered web front end (Next.js, Rails views, Django templates)", ("web server",)),
    "application_server": C("compute", "Application server", "Runs business logic"),
    "backend_for_frontend": C("compute", "Backend for frontend", "API tailored to one client (web, mobile)", ("api", "backend")),
    "microservice": C("compute", "Microservice", "Independently deployable service"),
    "graphql_server": C("compute", "GraphQL server", "Single GraphQL endpoint resolving queries across services", ("graphql", "api")),
    "grpc_service": C("compute", "gRPC service", "Internal service speaking gRPC over HTTP/2", ("backend", "internal")),
    "websocket_server": C("compute", "WebSocket / realtime server", "Holds long-lived connections for realtime updates", ("api",)),
    "background_worker": C("compute", "Background worker", "Processes jobs from a queue outside the request path", ("backend", "internal")),
    "scheduled_job": C("compute", "Scheduled job (cron)", "Runs on a schedule: reports, cleanup, billing", ("backend", "internal")),
    "batch_job": C("compute", "Batch processing", "Large offline jobs (Spark, Batch)", ("backend",)),
    "stream_processor": C("compute", "Stream processor", "Continuous processing of event streams (Flink, Kafka Streams)", ("backend",)),
    "workflow_orchestrator": C("compute", "Workflow orchestrator", "Durable multi-step workflows (Temporal, Step Functions, Airflow)", ("backend",)),
    "serverless_function": C("compute", "Serverless function", "Event-driven function"),
    "cloud_function": C("compute", "Cloud function", "Managed cloud function"),
    "paas_app_service": C("compute", "Managed app platform", "PaaS hosting (App Service, Cloud Run, Heroku)", ("cloud",)),
    "virtual_machine": C("compute", "Virtual machine", "General-purpose VM"),
    "bare_metal_server": C("compute", "Bare-metal server", "Dedicated physical server", ("server",)),
    "auto_scaling_group": C("compute", "Auto-scaling group", "Group of instances that scales with load"),
    "container": C("compute", "Container", "Single containerised process (Docker/OCI)", ("container", "docker")),
    "kubernetes_cluster": C("compute", "Kubernetes cluster", "Container orchestration cluster"),
    "kubernetes_node": C("compute", "Kubernetes node", "Worker machine running pods", ("kubernetes",)),
    "kubernetes_pod": C("compute", "Kubernetes pod", "One or more containers scheduled together", ("pod", "container", "kubernetes")),
    "container_orchestrator": C("compute", "Container service", "Managed container platform (ECS, Nomad, Container Apps)", ("container",)),
    "game_server": C("compute", "Game / realtime server", "Authoritative game or simulation server, usually UDP", ("public",)),
    "media_server": C("compute", "Media / streaming server", "Video and audio streaming, transcoding, WebRTC relay (TURN)", ()),

    # --------------------------------------------------------------------- data
    "database": C("data", "Database", "General-purpose database server"),
    "relational_database": C("data", "Relational database (SQL)", "PostgreSQL, MySQL, SQL Server, Oracle", ("database", "sql")),
    "managed_database": C("data", "Managed database", "Cloud-managed database (RDS, Cloud SQL, Azure SQL)"),
    "distributed_sql_database": C("data", "Distributed SQL", "Horizontally scaled SQL (CockroachDB, Spanner, Yugabyte)", ("database", "sql")),
    "document_database": C("data", "Document database", "JSON document store (MongoDB, Cosmos DB, Firestore)", ("database", "nosql", "mongo")),
    "key_value_store": C("data", "Key-value store", "High-throughput key-value store (DynamoDB, etcd)", ("database", "nosql", "dynamodb")),
    "wide_column_store": C("data", "Wide-column store", "Cassandra, ScyllaDB, Bigtable", ("database", "nosql")),
    "graph_database": C("data", "Graph database", "Neo4j, Neptune", ("database",)),
    "time_series_database": C("data", "Time-series database", "InfluxDB, TimescaleDB", ("database",)),
    "search_engine": C("data", "Search engine", "Full-text search and analytics (Elasticsearch, OpenSearch)", ("database",)),
    "cache_server": C("data", "Cache", "In-memory cache (Redis, Memcached)"),
    "database_read_replica": C("data", "Read replica", "Read-only copy of a database for scale and failover", ("database",)),
    "database_proxy": C("data", "Database proxy / pooler", "Connection pooling and failover in front of a database (PgBouncer, RDS Proxy)", ("database", "proxy")),
    "data_warehouse": C("data", "Data warehouse", "Analytical store (Snowflake, BigQuery, Redshift)"),
    "data_lake": C("data", "Data lake", "Raw and curated data files in object storage", ("storage", "bucket")),
    "object_storage": C("data", "Object storage", "S3, Blob Storage, GCS buckets"),
    "file_storage": C("data", "File storage", "Shared file system or file server"),
    "block_storage": C("data", "Block storage", "Volumes attached to machines (EBS, managed disks)", ("storage",)),
    "network_file_share": C("data", "Network file share", "NFS or SMB share", ("storage", "file_storage")),
    "distributed_file_system": C("data", "Distributed file system", "HDFS, Ceph, GlusterFS", ("storage",)),
    "backup_server": C("data", "Backup server", "Stores and restores backups"),
    "backup_system": C("data", "Backup system", "Backup and recovery platform"),
    "disaster_recovery_site": C("data", "Disaster recovery site", "Standby environment in another region or data centre", ("backup", "recovery", "disaster recovery")),
    "cloud_storage_gateway": C("data", "Storage gateway", "Bridges on-premises storage to the cloud"),

    # ---------------------------------------------------------------- messaging
    "message_queue": C("messaging", "Message queue", "Point-to-point queue (RabbitMQ, ActiveMQ)"),
    "queue_service": C("messaging", "Managed queue", "Cloud queue (SQS, Azure Queue, Cloud Tasks)"),
    "event_streaming_platform": C("messaging", "Event streaming (Kafka)", "Durable, replayable event log (Kafka, Kinesis, Event Hubs)", ("stream",)),
    "pub_sub_topic": C("messaging", "Pub/sub topic", "Fan-out topic delivering each message to many subscribers (SNS, Pub/Sub)", ()),
    "event_bus": C("messaging", "Event bus", "Routes events between services by rules (EventBridge, Event Grid)", ()),
    "enterprise_service_bus": C("messaging", "Service bus / ESB", "Enterprise messaging with routing and transformation", ()),
    "task_queue": C("messaging", "Task queue", "Background job queue (Celery, Sidekiq, BullMQ)", ()),
    "dead_letter_queue": C("messaging", "Dead-letter queue", "Holds messages that repeatedly failed processing", ()),
    "mqtt_broker": C("messaging", "MQTT broker", "Lightweight pub/sub for devices (Mosquitto, IoT Core)", ()),
    "webhook_endpoint": C("messaging", "Webhook receiver", "Public HTTP endpoint that accepts callbacks from other systems", ("api", "public")),
    "webhook_dispatcher": C("messaging", "Webhook sender", "Delivers signed callbacks to customer-provided URLs", ("external",)),
    "change_data_capture": C("messaging", "Change data capture", "Streams database changes as events (Debezium, DMS)", ()),
    "etl_service": C("messaging", "ETL / ELT service", "Extracts, transforms and loads data between systems (Fivetran, Glue, dbt)", ()),
    "schema_registry": C("messaging", "Schema registry", "Versioned message schemas and compatibility checks", ()),
    "integration_platform": C("messaging", "Integration platform (iPaaS)", "Connects SaaS and internal systems (MuleSoft, Zapier, Logic Apps)", ()),
    "notification_service": C("messaging", "Notification service", "Fans out user notifications across channels", ()),
    "email_server": C("messaging", "Email server", "Mail server (SMTP/IMAP)"),
    "email_delivery_service": C("messaging", "Email delivery service", "Transactional email API (SES, SendGrid, Postmark)", ("email", "external"), "internet"),
    "sms_gateway": C("messaging", "SMS / voice gateway", "Sends SMS, voice and OTP messages (Twilio)", ("external",), "internet"),
    "push_notification_service": C("messaging", "Push notifications", "Mobile and web push delivery (APNs, FCM)", ("external",), "internet"),

    # ----------------------------------------------------------------------- ai
    "llm_api": C("ai", "Hosted LLM API", "Model endpoint from a provider (Azure OpenAI, Anthropic, Bedrock)", ("llm", "external"), "internet"),
    "self_hosted_llm": C("ai", "Self-hosted model server", "Model inference server you run (vLLM, Triton, Ollama)", ("llm", "backend")),
    "ai_agent": C("ai", "AI agent", "LLM-driven loop that plans and calls tools", ("llm", "agent")),
    "mcp_server": C("ai", "Tool server (MCP)", "Exposes tools and data to agents over the Model Context Protocol", ("agent tool",)),
    "ai_gateway": C("ai", "AI gateway", "Proxy in front of models: auth, quotas, logging, routing", ("llm gateway", "rate_limit", "proxy")),
    "ai_guardrails": C("ai", "AI guardrails", "Screens prompts and outputs: injection, PII, policy", ("validation", "llm guardrail")),
    "vector_database": C("ai", "Vector database", "Similarity search over embeddings (pgvector, Pinecone, Qdrant)", ("database", "vector")),
    "embedding_service": C("ai", "Embedding service", "Turns text, images or code into vectors", ("llm",)),
    "retrieval_service": C("ai", "Retrieval (RAG) service", "Finds relevant documents to ground model answers", ("llm",)),
    "model_registry": C("ai", "Model registry", "Versioned, approved model artefacts", ("signing",)),
    "feature_store": C("ai", "Feature store", "Shared ML features for training and serving", ("database",)),
    "training_cluster": C("ai", "Training cluster (GPU)", "GPU compute for training and fine-tuning", ()),
    "ml_pipeline": C("ai", "ML pipeline", "Training and deployment pipeline for models"),
    "ai_observability": C("ai", "LLM observability", "Traces prompts, tokens, cost and quality of model calls", ("monitor", "log")),

    # ------------------------------------------------------------ observability
    "monitoring_server": C("observability", "Monitoring", "Infrastructure and service monitoring"),
    "metrics_store": C("observability", "Metrics store", "Time-series metrics (Prometheus, CloudWatch Metrics)", ("monitor",)),
    "log_aggregator": C("observability", "Log aggregation", "Central log storage and search (ELK, Loki, Cloud Logging)", ("log", "logging", "elk")),
    "telemetry_collector": C("observability", "Telemetry collector", "Collects and forwards logs, metrics and traces (OpenTelemetry)", ("log", "monitor")),
    "distributed_tracing": C("observability", "Distributed tracing", "Follows a request across services (Jaeger, Tempo, X-Ray)", ("monitor",)),
    "apm": C("observability", "APM", "Application performance monitoring (Datadog, New Relic)", ("monitor", "datadog")),
    "error_tracking": C("observability", "Error tracking", "Captures exceptions with context (Sentry)", ("log",)),
    "alerting_service": C("observability", "Alerting / on-call", "Pages the right person (PagerDuty, Opsgenie)", ("monitor",)),
    "observability_dashboard": C("observability", "Dashboards", "Operational dashboards (Grafana, Kibana)", ("dashboard", "monitor")),
    "synthetic_monitoring": C("observability", "Synthetic monitoring", "Probes endpoints from many locations around the world", ("monitor",)),
    "status_page": C("observability", "Status page", "Public service status for customers", ("public",)),

    # ------------------------------------------------------------------- devops
    "source_code_repository": C("devops", "Source code repository", "Git hosting (GitHub, GitLab, Bitbucket)", ("ci",)),
    "cicd_server": C("devops", "CI/CD server", "Builds, tests and deploys code"),
    "build_runner": C("devops", "Build runner", "Machine executing pipeline jobs", ("ci",)),
    "artifact_repository": C("devops", "Artifact / package registry", "Stores build outputs and dependencies (Artifactory, npm, PyPI mirror)", ("ci",)),
    "container_registry": C("devops", "Container registry", "Stores container images"),
    "artifact_signing": C("devops", "Artifact signing", "Signs and verifies builds and images (Sigstore, Cosign, Notary)", ("signing",)),
    "gitops_controller": C("devops", "GitOps controller", "Syncs clusters to the desired state in git (Argo CD, Flux)", ("cd", "kubernetes")),
    "infrastructure_as_code": C("devops", "Infrastructure as code", "Terraform/Pulumi/CloudFormation with its state", ("management",)),
    "configuration_service": C("devops", "Configuration service", "Central runtime configuration (Consul KV, etcd, App Config)", ("internal",)),
    "service_discovery": C("devops", "Service discovery", "Registry of service instances (Consul, Eureka, Cloud Map)", ("internal",)),
    "feature_flag_service": C("devops", "Feature flags", "Turns features on per user or percentage (LaunchDarkly, Unleash)", ()),
    "admin_portal": C("devops", "Admin portal", "Internal back-office or admin console", ("admin", "console")),

    # ----------------------------------------------------------------- external
    "third_party_api": C("external", "Third-party API", "External API the system depends on", (), "internet"),
    "payment_gateway": C("external", "Payment gateway", "Card and wallet payments (Stripe, Adyen)", (), "internet"),
    "cloud_provider": C("external", "Cloud provider", "Public cloud control plane and services", (), "internet"),
    "saas_application": C("external", "SaaS application", "Software-as-a-service tool", (), "internet"),
    "crm_system": C("external", "CRM", "Customer relationship management (Salesforce, HubSpot)", ("external",), "internet"),
    "erp_system": C("external", "ERP", "Enterprise resource planning (SAP, Oracle, Dynamics)", ()),
    "analytics_service": C("external", "Product analytics", "Event and behaviour analytics (GA4, Segment, Amplitude)", ("external",), "internet"),
    "captcha_service": C("external", "CAPTCHA service", "Human verification (reCAPTCHA, Turnstile, hCaptcha)", ("external",), "internet"),
    "customer_support_platform": C("external", "Customer support platform", "Helpdesk and chat (Zendesk, Intercom)", ("external",), "internet"),

    # --------------------------------------------------------------- industrial
    "iot_gateway": C("industrial", "IoT gateway", "Aggregates devices and bridges them to the cloud", ("edge",)),
    "scada_server": C("industrial", "SCADA server", "Supervisory control of industrial processes", ("management",)),
    "plc_controller": C("industrial", "PLC", "Programmable logic controller driving physical equipment", ()),
    "hmi_station": C("industrial", "HMI station", "Operator console for industrial equipment", ("console",)),
    "historian_server": C("industrial", "Historian", "Stores industrial process data over time", ("database",)),
    "medical_device": C("industrial", "Medical device", "Connected clinical device", ()),
    "blockchain_node": C("industrial", "Blockchain node", "Node participating in a blockchain network"),
    "smart_contract": C("industrial", "Smart contract", "On-chain program holding funds or state", ("external",), "internet"),
}

# Zone frames drawn on the canvas. Trust: 0 untrusted ... 4 restricted.
# Location frames (region, availability zone) group components without changing trust.
ZONES: Dict[str, Tuple[str, Optional[int]]] = {
    "internet": ("Internet", 0),
    "guest_network": ("Guest network", 0),
    "partner_network": ("Partner network", 1),
    "dmz": ("DMZ", 1),
    "public_subnet": ("Public subnet", 1),
    "corporate_network": ("Corporate network", 2),
    "private_subnet": ("Private subnet", 2),
    "cloud_network": ("Cloud network (VPC/VNet)", 2),
    "on_premises": ("On-premises data centre", 2),
    "kubernetes_namespace": ("Kubernetes namespace", 2),
    "data_subnet": ("Data subnet", 3),
    "management_network": ("Management network", 4),
    "ot_network": ("OT / industrial network", 4),
    "region": ("Region", None),
    "availability_zone": ("Availability zone", None),
}


# Zones outside the system's own networks.
OUTSIDE_ZONES = frozenset({"internet", "guest_network", "partner_network"})


def roles_for(component_type: str) -> Tuple[str, ...]:
    entry = TAXONOMY.get(component_type)
    return entry.roles if entry else ()


def zone_trust(zone: Optional[str]) -> Optional[int]:
    entry = ZONES.get(zone or "")
    return entry[1] if entry else None


def default_zone(component_type: str) -> Optional[str]:
    entry = TAXONOMY.get(component_type)
    return entry.default_zone if entry else None
