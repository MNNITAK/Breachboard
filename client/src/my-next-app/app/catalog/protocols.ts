/**
 * Catalog of network and application protocols a connection between two components can use.
 * Used by the connection configuration dialog so users can say what actually travels on an edge,
 * and by the analysis to reason about plaintext traffic.
 *
 * `encrypted` is true only when the protocol itself always encrypts (TLS, SSH, IPsec, QUIC...).
 * Opportunistic upgrades such as STARTTLS are marked false, because a downgrade leaves them in clear text.
 */

export type ProtocolGroup =
  | 'Web & API'
  | 'Realtime'
  | 'RPC & service mesh'
  | 'Messaging & streaming'
  | 'Database & cache'
  | 'Storage & file transfer'
  | 'Remote access & admin'
  | 'Identity & auth'
  | 'Email'
  | 'Name resolution & time'
  | 'VPN & tunnelling'
  | 'Routing & network'
  | 'IoT'
  | 'Industrial (OT)'
  | 'Media & voice'
  | 'Observability'
  | 'Other';

export interface Protocol {
  /** Lowercase id, e.g. 'https', 'grpc', 'postgresql_tls'. */
  id: string;
  label: string;
  group: ProtocolGroup;
  layer: 'L2' | 'L3' | 'L4' | 'L7';
  transport: 'TCP' | 'UDP' | 'QUIC' | 'IP' | 'Ethernet' | 'Various';
  /** Well-known port(s), e.g. '443', '500/4500'. */
  defaultPort?: string;
  /** True only if the protocol itself always encrypts. */
  encrypted: boolean;
  /** For plaintext protocols, the id of the encrypted variant. */
  secureAlternative?: string;
  /** One sentence, including the main security note. */
  description: string;
}

/** Display order of the groups. */
export const PROTOCOL_GROUPS: ProtocolGroup[] = [
  'Web & API',
  'Realtime',
  'RPC & service mesh',
  'Messaging & streaming',
  'Database & cache',
  'Storage & file transfer',
  'Remote access & admin',
  'Identity & auth',
  'Email',
  'Name resolution & time',
  'VPN & tunnelling',
  'Routing & network',
  'IoT',
  'Industrial (OT)',
  'Media & voice',
  'Observability',
  'Other',
];

export const PROTOCOLS: Protocol[] = [
  /* ---------- Web & API ---------- */
  {
    id: 'https', label: 'HTTPS (HTTP/1.1 or HTTP/2 over TLS)', group: 'Web & API', layer: 'L7', transport: 'TCP',
    defaultPort: '443', encrypted: true,
    description: 'HTTP protected by TLS; use TLS 1.2+ with HSTS and valid certificates to prevent downgrade and interception.',
  },
  {
    id: 'http', label: 'HTTP/1.1 (plaintext)', group: 'Web & API', layer: 'L7', transport: 'TCP',
    defaultPort: '80', encrypted: false, secureAlternative: 'https',
    description: 'Unencrypted HTTP; credentials, cookies and data can be read or modified by anyone on the path.',
  },
  {
    id: 'h2', label: 'HTTP/2 over TLS (h2)', group: 'Web & API', layer: 'L7', transport: 'TCP',
    defaultPort: '443', encrypted: true,
    description: 'Multiplexed binary HTTP negotiated via ALPN over TLS; watch for HTTP/2-specific DoS such as rapid reset.',
  },
  {
    id: 'h2c', label: 'HTTP/2 cleartext (h2c)', group: 'Web & API', layer: 'L7', transport: 'TCP',
    defaultPort: '80', encrypted: false, secureAlternative: 'h2',
    description: 'HTTP/2 without TLS, common between proxies and backends; plaintext and abused for request smuggling via h2c upgrade.',
  },
  {
    id: 'http3', label: 'HTTP/3 (QUIC)', group: 'Web & API', layer: 'L7', transport: 'QUIC',
    defaultPort: '443', encrypted: true,
    description: 'HTTP over QUIC with TLS 1.3 built in; UDP-based, so firewalls and inspection tools must support QUIC.',
  },
  {
    id: 'rest_https', label: 'REST API over HTTPS', group: 'Web & API', layer: 'L7', transport: 'TCP',
    defaultPort: '443', encrypted: true,
    description: 'Resource-oriented JSON API over TLS; main risks are broken object-level authorisation and excessive data exposure.',
  },
  {
    id: 'rest_http', label: 'REST API over HTTP (plaintext)', group: 'Web & API', layer: 'L7', transport: 'TCP',
    defaultPort: '80', encrypted: false, secureAlternative: 'rest_https',
    description: 'REST calls without TLS expose API keys, tokens and payloads to interception.',
  },
  {
    id: 'graphql_https', label: 'GraphQL over HTTPS', group: 'Web & API', layer: 'L7', transport: 'TCP',
    defaultPort: '443', encrypted: true,
    description: 'Single-endpoint query API over TLS; limit query depth and cost and disable introspection in production.',
  },
  {
    id: 'graphql_http', label: 'GraphQL over HTTP (plaintext)', group: 'Web & API', layer: 'L7', transport: 'TCP',
    defaultPort: '80', encrypted: false, secureAlternative: 'graphql_https',
    description: 'GraphQL without TLS exposes queries, variables and bearer tokens on the wire.',
  },
  {
    id: 'soap_https', label: 'SOAP over HTTPS', group: 'Web & API', layer: 'L7', transport: 'TCP',
    defaultPort: '443', encrypted: true,
    description: 'XML web services over TLS, optionally with WS-Security signatures; harden XML parsers against XXE.',
  },
  {
    id: 'soap_http', label: 'SOAP over HTTP (plaintext)', group: 'Web & API', layer: 'L7', transport: 'TCP',
    defaultPort: '80', encrypted: false, secureAlternative: 'soap_https',
    description: 'SOAP without transport security relies entirely on optional WS-Security and is usually readable in transit.',
  },
  {
    id: 'long_polling', label: 'HTTP long polling (over HTTPS)', group: 'Web & API', layer: 'L7', transport: 'TCP',
    defaultPort: '443', encrypted: true,
    description: 'Held-open HTTPS requests that emulate push; ties up server connections, so apply timeouts and rate limits.',
  },
  {
    id: 'webhook_https', label: 'Webhooks over HTTPS', group: 'Web & API', layer: 'L7', transport: 'TCP',
    defaultPort: '443', encrypted: true,
    description: 'Server-to-server HTTPS callbacks; verify HMAC signatures and timestamps and guard the sender against SSRF.',
  },

  /* ---------- Realtime ---------- */
  {
    id: 'wss', label: 'WebSocket Secure (wss://)', group: 'Realtime', layer: 'L7', transport: 'TCP',
    defaultPort: '443', encrypted: true,
    description: 'Full-duplex WebSocket over TLS; check the Origin header to prevent cross-site WebSocket hijacking.',
  },
  {
    id: 'ws', label: 'WebSocket (ws://, plaintext)', group: 'Realtime', layer: 'L7', transport: 'TCP',
    defaultPort: '80', encrypted: false, secureAlternative: 'wss',
    description: 'Unencrypted WebSocket; messages and session tokens can be read and injected by anyone on the path.',
  },
  {
    id: 'sse', label: 'Server-Sent Events (over HTTPS)', group: 'Realtime', layer: 'L7', transport: 'TCP',
    defaultPort: '443', encrypted: true,
    description: 'One-way server push stream over HTTPS; authenticate the stream and avoid tokens in query strings.',
  },
  {
    id: 'webrtc', label: 'WebRTC (DTLS-SRTP)', group: 'Realtime', layer: 'L7', transport: 'UDP',
    defaultPort: 'Dynamic', encrypted: true,
    description: 'Peer-to-peer media and data always encrypted with DTLS-SRTP; ICE can leak local IP addresses and signalling must be secured separately.',
  },
  {
    id: 'stun', label: 'STUN', group: 'Realtime', layer: 'L7', transport: 'UDP',
    defaultPort: '3478', encrypted: false,
    description: 'NAT discovery for WebRTC/VoIP; unauthenticated binding requests can be abused for reflection and IP disclosure.',
  },
  {
    id: 'turn', label: 'TURN (UDP/TCP)', group: 'Realtime', layer: 'L7', transport: 'UDP',
    defaultPort: '3478', encrypted: false, secureAlternative: 'turns',
    description: 'Media relay for peers behind NAT; use short-lived credentials and block relaying to internal addresses.',
  },
  {
    id: 'turns', label: 'TURN over TLS/DTLS (turns:)', group: 'Realtime', layer: 'L7', transport: 'TCP',
    defaultPort: '5349', encrypted: true,
    description: 'TURN relay wrapped in TLS or DTLS, so relay credentials and signalling are protected and it traverses strict firewalls.',
  },
  {
    id: 'xmpp', label: 'XMPP (STARTTLS)', group: 'Realtime', layer: 'L7', transport: 'TCP',
    defaultPort: '5222/5269', encrypted: false, secureAlternative: 'xmpp_tls',
    description: 'Chat and presence protocol upgraded with opportunistic STARTTLS, which can be stripped unless TLS is required.',
  },
  {
    id: 'xmpp_tls', label: 'XMPP over direct TLS', group: 'Realtime', layer: 'L7', transport: 'TCP',
    defaultPort: '5223', encrypted: true,
    description: 'XMPP with TLS from the first byte, so there is no downgrade window.',
  },

  /* ---------- RPC & service mesh ---------- */
  {
    id: 'grpc', label: 'gRPC over TLS', group: 'RPC & service mesh', layer: 'L7', transport: 'TCP',
    defaultPort: '443', encrypted: true,
    description: 'Protobuf RPC over HTTP/2 with TLS; add per-call authentication and limit message sizes.',
  },
  {
    id: 'grpc_plaintext', label: 'gRPC plaintext (insecure channel)', group: 'RPC & service mesh', layer: 'L7', transport: 'TCP',
    defaultPort: '50051', encrypted: false, secureAlternative: 'grpc',
    description: 'gRPC over h2c with insecure credentials; tokens and payloads cross the network unencrypted.',
  },
  {
    id: 'grpc_web', label: 'gRPC-Web over HTTPS', group: 'RPC & service mesh', layer: 'L7', transport: 'TCP',
    defaultPort: '443', encrypted: true,
    description: 'Browser-compatible gRPC through a proxy over HTTPS; the proxy becomes a trust and CORS boundary.',
  },
  {
    id: 'mtls_mesh', label: 'Service mesh mTLS (Istio, Linkerd, Envoy)', group: 'RPC & service mesh', layer: 'L7', transport: 'TCP',
    defaultPort: 'Various', encrypted: true,
    description: 'Sidecar or ambient proxies give every service-to-service call mutual TLS with workload identity; enforce STRICT mode, not PERMISSIVE.',
  },
  {
    id: 'thrift', label: 'Apache Thrift (plaintext)', group: 'RPC & service mesh', layer: 'L7', transport: 'TCP',
    defaultPort: '9090', encrypted: false, secureAlternative: 'thrift_tls',
    description: 'Binary RPC framework that is unencrypted and unauthenticated by default.',
  },
  {
    id: 'thrift_tls', label: 'Apache Thrift over TLS', group: 'RPC & service mesh', layer: 'L7', transport: 'TCP',
    defaultPort: '9090', encrypted: true,
    description: 'Thrift using the TLS socket transport; combine with client certificates or SASL for authentication.',
  },
  {
    id: 'json_rpc', label: 'JSON-RPC over HTTPS', group: 'RPC & service mesh', layer: 'L7', transport: 'TCP',
    defaultPort: '443', encrypted: true,
    description: 'Lightweight method-call protocol over TLS; restrict which methods are exposed and authenticate every call.',
  },
  {
    id: 'json_rpc_http', label: 'JSON-RPC over HTTP (plaintext)', group: 'RPC & service mesh', layer: 'L7', transport: 'TCP',
    defaultPort: '80', encrypted: false, secureAlternative: 'json_rpc',
    description: 'JSON-RPC without TLS; requests, results and credentials are visible on the network.',
  },
  {
    id: 'xml_rpc', label: 'XML-RPC (HTTP)', group: 'RPC & service mesh', layer: 'L7', transport: 'TCP',
    defaultPort: '80', encrypted: false, secureAlternative: 'soap_https',
    description: 'Legacy XML method calls over HTTP, often abused for brute force and amplification (e.g. WordPress xmlrpc.php).',
  },
  {
    id: 'msrpc', label: 'Microsoft RPC / DCOM', group: 'RPC & service mesh', layer: 'L7', transport: 'TCP',
    defaultPort: '135 + dynamic', encrypted: false,
    description: 'Windows RPC endpoint mapper and dynamic ports; require packet privacy and never expose it beyond the internal network.',
  },
  {
    id: 'java_rmi', label: 'Java RMI', group: 'RPC & service mesh', layer: 'L7', transport: 'TCP',
    defaultPort: '1099', encrypted: false,
    description: 'Java remote objects with native serialization; exposed registries are a classic deserialization RCE vector.',
  },

  /* ---------- Messaging & streaming ---------- */
  {
    id: 'amqp', label: 'AMQP (plaintext)', group: 'Messaging & streaming', layer: 'L7', transport: 'TCP',
    defaultPort: '5672', encrypted: false, secureAlternative: 'amqps',
    description: 'Message broker protocol (RabbitMQ, Azure Service Bus) without TLS; SASL PLAIN credentials travel in clear.',
  },
  {
    id: 'amqps', label: 'AMQPS (AMQP over TLS)', group: 'Messaging & streaming', layer: 'L7', transport: 'TCP',
    defaultPort: '5671', encrypted: true,
    description: 'AMQP protected by TLS; also restrict virtual hosts and queue permissions per client.',
  },
  {
    id: 'kafka_plaintext', label: 'Kafka PLAINTEXT', group: 'Messaging & streaming', layer: 'L7', transport: 'TCP',
    defaultPort: '9092', encrypted: false, secureAlternative: 'kafka_sasl_ssl',
    description: 'Kafka with no encryption and no authentication; any client that can reach the broker can read and write topics.',
  },
  {
    id: 'kafka_sasl_plaintext', label: 'Kafka SASL_PLAINTEXT', group: 'Messaging & streaming', layer: 'L7', transport: 'TCP',
    defaultPort: '9092', encrypted: false, secureAlternative: 'kafka_sasl_ssl',
    description: 'Kafka with SASL authentication but no TLS, so credentials (PLAIN/SCRAM exchanges) and records are exposed.',
  },
  {
    id: 'kafka_ssl', label: 'Kafka SSL (TLS, optional mTLS)', group: 'Messaging & streaming', layer: 'L7', transport: 'TCP',
    defaultPort: '9093', encrypted: true,
    description: 'Kafka over TLS, with client certificates for authentication when mTLS is enabled; pair with topic ACLs.',
  },
  {
    id: 'kafka_sasl_ssl', label: 'Kafka SASL_SSL', group: 'Messaging & streaming', layer: 'L7', transport: 'TCP',
    defaultPort: '9093', encrypted: true,
    description: 'Kafka over TLS with SASL (SCRAM, OAUTHBEARER, GSSAPI) authentication; the recommended production setup.',
  },
  {
    id: 'nats', label: 'NATS (plaintext)', group: 'Messaging & streaming', layer: 'L7', transport: 'TCP',
    defaultPort: '4222', encrypted: false, secureAlternative: 'nats_tls',
    description: 'Lightweight pub/sub without TLS; subjects, payloads and tokens are visible on the wire.',
  },
  {
    id: 'nats_tls', label: 'NATS over TLS', group: 'Messaging & streaming', layer: 'L7', transport: 'TCP',
    defaultPort: '4222', encrypted: true,
    description: 'NATS with required TLS, ideally combined with NKey/JWT accounts for authentication.',
  },
  {
    id: 'stomp', label: 'STOMP (plaintext)', group: 'Messaging & streaming', layer: 'L7', transport: 'TCP',
    defaultPort: '61613', encrypted: false, secureAlternative: 'stomp_tls',
    description: 'Text messaging protocol (ActiveMQ, RabbitMQ) sending login and passcode headers in clear text.',
  },
  {
    id: 'stomp_tls', label: 'STOMP over TLS', group: 'Messaging & streaming', layer: 'L7', transport: 'TCP',
    defaultPort: '61614', encrypted: true,
    description: 'STOMP wrapped in TLS so credentials and frames are protected.',
  },
  {
    id: 'jms', label: 'JMS (OpenWire / broker native)', group: 'Messaging & streaming', layer: 'L7', transport: 'TCP',
    defaultPort: '61616', encrypted: false, secureAlternative: 'jms_ssl',
    description: 'Java messaging API over the broker wire protocol, plaintext by default and historically exposed to deserialization flaws.',
  },
  {
    id: 'jms_ssl', label: 'JMS over SSL/TLS', group: 'Messaging & streaming', layer: 'L7', transport: 'TCP',
    defaultPort: '61617', encrypted: true,
    description: 'JMS broker transport secured with TLS; restrict trusted packages for ObjectMessage deserialization.',
  },
  {
    id: 'zeromq', label: 'ZeroMQ (ZMTP, NULL/PLAIN)', group: 'Messaging & streaming', layer: 'L7', transport: 'TCP',
    defaultPort: 'Various', encrypted: false, secureAlternative: 'zeromq_curve',
    description: 'Brokerless messaging sockets with no encryption under the NULL or PLAIN mechanisms.',
  },
  {
    id: 'zeromq_curve', label: 'ZeroMQ CurveZMQ', group: 'Messaging & streaming', layer: 'L7', transport: 'TCP',
    defaultPort: 'Various', encrypted: true,
    description: 'ZeroMQ with the CURVE mechanism (Curve25519) giving authenticated encryption and perfect forward secrecy.',
  },
  {
    id: 'pulsar', label: 'Apache Pulsar (plaintext)', group: 'Messaging & streaming', layer: 'L7', transport: 'TCP',
    defaultPort: '6650', encrypted: false, secureAlternative: 'pulsar_tls',
    description: 'Pulsar binary protocol without TLS; tokens and messages are readable in transit.',
  },
  {
    id: 'pulsar_tls', label: 'Apache Pulsar over TLS', group: 'Messaging & streaming', layer: 'L7', transport: 'TCP',
    defaultPort: '6651', encrypted: true,
    description: 'Pulsar binary protocol over TLS with token or mTLS authentication.',
  },
  {
    id: 'cloud_queue_https', label: 'Cloud queue / pub-sub API over HTTPS (SQS, SNS, Pub/Sub)', group: 'Messaging & streaming', layer: 'L7', transport: 'TCP',
    defaultPort: '443', encrypted: true,
    description: 'Managed messaging over signed HTTPS requests; risk lies in over-broad IAM policies and public queue policies.',
  },

  /* ---------- Database & cache ---------- */
  {
    id: 'postgresql', label: 'PostgreSQL (plaintext)', group: 'Database & cache', layer: 'L7', transport: 'TCP',
    defaultPort: '5432', encrypted: false, secureAlternative: 'postgresql_tls',
    description: 'PostgreSQL wire protocol without TLS (or sslmode=prefer, which can be downgraded); queries and results are exposed.',
  },
  {
    id: 'postgresql_tls', label: 'PostgreSQL over TLS', group: 'Database & cache', layer: 'L7', transport: 'TCP',
    defaultPort: '5432', encrypted: true,
    description: 'PostgreSQL with TLS enforced (sslmode=verify-full and hostssl rules) and SCRAM-SHA-256 authentication.',
  },
  {
    id: 'mysql', label: 'MySQL / MariaDB (plaintext)', group: 'Database & cache', layer: 'L7', transport: 'TCP',
    defaultPort: '3306', encrypted: false, secureAlternative: 'mysql_tls',
    description: 'MySQL protocol without TLS; data and some authentication exchanges are exposed to the network.',
  },
  {
    id: 'mysql_tls', label: 'MySQL / MariaDB over TLS', group: 'Database & cache', layer: 'L7', transport: 'TCP',
    defaultPort: '3306', encrypted: true,
    description: 'MySQL with require_secure_transport and certificate verification on the client.',
  },
  {
    id: 'mssql_tds', label: 'SQL Server TDS (unencrypted)', group: 'Database & cache', layer: 'L7', transport: 'TCP',
    defaultPort: '1433', encrypted: false, secureAlternative: 'mssql_tds_tls',
    description: 'SQL Server Tabular Data Stream where only the login packet is encrypted; queries and results travel in clear.',
  },
  {
    id: 'mssql_tds_tls', label: 'SQL Server TDS over TLS (Encrypt=Strict)', group: 'Database & cache', layer: 'L7', transport: 'TCP',
    defaultPort: '1433', encrypted: true,
    description: 'TDS with forced encryption (TDS 8.0 strict mode) and certificate validation instead of TrustServerCertificate.',
  },
  {
    id: 'oracle_tns', label: 'Oracle Net (TNS, plaintext)', group: 'Database & cache', layer: 'L7', transport: 'TCP',
    defaultPort: '1521', encrypted: false, secureAlternative: 'oracle_tcps',
    description: 'Oracle listener protocol without TLS or native network encryption; also protect the listener from remote administration.',
  },
  {
    id: 'oracle_tcps', label: 'Oracle Net over TLS (TCPS)', group: 'Database & cache', layer: 'L7', transport: 'TCP',
    defaultPort: '2484', encrypted: true,
    description: 'Oracle Net over TLS with wallet-based certificates, optionally with client certificate authentication.',
  },
  {
    id: 'mongodb', label: 'MongoDB wire protocol (plaintext)', group: 'Database & cache', layer: 'L7', transport: 'TCP',
    defaultPort: '27017', encrypted: false, secureAlternative: 'mongodb_tls',
    description: 'MongoDB without TLS; exposed instances without authentication are a leading cause of mass data leaks.',
  },
  {
    id: 'mongodb_tls', label: 'MongoDB over TLS', group: 'Database & cache', layer: 'L7', transport: 'TCP',
    defaultPort: '27017', encrypted: true,
    description: 'MongoDB with tlsMode=requireTLS plus SCRAM or x.509 authentication.',
  },
  {
    id: 'cassandra_cql', label: 'Cassandra CQL (plaintext)', group: 'Database & cache', layer: 'L7', transport: 'TCP',
    defaultPort: '9042', encrypted: false, secureAlternative: 'cassandra_cql_tls',
    description: 'Cassandra native protocol without client encryption; default deployments also allow unauthenticated access.',
  },
  {
    id: 'cassandra_cql_tls', label: 'Cassandra CQL over TLS', group: 'Database & cache', layer: 'L7', transport: 'TCP',
    defaultPort: '9142', encrypted: true,
    description: 'CQL with client_encryption_options enabled and PasswordAuthenticator or mTLS.',
  },
  {
    id: 'elasticsearch_http', label: 'Elasticsearch / OpenSearch REST (HTTP)', group: 'Database & cache', layer: 'L7', transport: 'TCP',
    defaultPort: '9200', encrypted: false, secureAlternative: 'elasticsearch_https',
    description: 'Search cluster REST API without TLS; open clusters are frequently scraped or wiped by attackers.',
  },
  {
    id: 'elasticsearch_https', label: 'Elasticsearch / OpenSearch REST (HTTPS)', group: 'Database & cache', layer: 'L7', transport: 'TCP',
    defaultPort: '9200', encrypted: true,
    description: 'Search REST API over TLS with security features on, role-based access and API keys.',
  },
  {
    id: 'redis', label: 'Redis RESP (plaintext)', group: 'Database & cache', layer: 'L7', transport: 'TCP',
    defaultPort: '6379', encrypted: false, secureAlternative: 'redis_tls',
    description: 'Redis protocol without TLS; exposed instances allow data theft and RCE via CONFIG/MODULE commands.',
  },
  {
    id: 'redis_tls', label: 'Redis over TLS', group: 'Database & cache', layer: 'L7', transport: 'TCP',
    defaultPort: '6379/6380', encrypted: true,
    description: 'Redis with TLS and ACL users, and dangerous commands renamed or disabled.',
  },
  {
    id: 'memcached', label: 'Memcached', group: 'Database & cache', layer: 'L7', transport: 'TCP',
    defaultPort: '11211', encrypted: false,
    description: 'Cache protocol with no authentication by default; exposed UDP 11211 enabled record-breaking reflection DDoS attacks.',
  },
  {
    id: 'clickhouse', label: 'ClickHouse native (plaintext)', group: 'Database & cache', layer: 'L7', transport: 'TCP',
    defaultPort: '9000', encrypted: false, secureAlternative: 'clickhouse_tls',
    description: 'ClickHouse native protocol without TLS; credentials and analytical data travel in clear.',
  },
  {
    id: 'clickhouse_tls', label: 'ClickHouse native over TLS', group: 'Database & cache', layer: 'L7', transport: 'TCP',
    defaultPort: '9440', encrypted: true,
    description: 'ClickHouse secure native port with TLS and per-user network restrictions.',
  },
  {
    id: 'jdbc_odbc', label: 'JDBC / ODBC driver connection', group: 'Database & cache', layer: 'L7', transport: 'TCP',
    defaultPort: 'Various', encrypted: false,
    description: 'Driver APIs, not wire protocols: encryption depends on the database protocol and connection-string options such as ssl=true or Encrypt=Strict.',
  },

  /* ---------- Storage & file transfer ---------- */
  {
    id: 's3_https', label: 'Object storage API over HTTPS (S3, Azure Blob, GCS)', group: 'Storage & file transfer', layer: 'L7', transport: 'TCP',
    defaultPort: '443', encrypted: true,
    description: 'Signed HTTPS requests to object storage; the usual failures are public buckets and leaked access keys or pre-signed URLs.',
  },
  {
    id: 'nfs_v3', label: 'NFS v3', group: 'Storage & file transfer', layer: 'L7', transport: 'Various',
    defaultPort: '2049 + 111', encrypted: false, secureAlternative: 'nfs_v4_krb5p',
    description: 'Network file system trusting client-supplied UIDs (AUTH_SYS) with no encryption.',
  },
  {
    id: 'nfs_v4', label: 'NFS v4 (sec=sys)', group: 'Storage & file transfer', layer: 'L7', transport: 'TCP',
    defaultPort: '2049', encrypted: false, secureAlternative: 'nfs_v4_krb5p',
    description: 'NFSv4 with AUTH_SYS security still trusts the client host and sends file data in clear.',
  },
  {
    id: 'nfs_v4_krb5p', label: 'NFS v4 with Kerberos privacy (krb5p)', group: 'Storage & file transfer', layer: 'L7', transport: 'TCP',
    defaultPort: '2049', encrypted: true,
    description: 'NFSv4 with Kerberos authentication, integrity and encryption of all RPC traffic (or NFS over TLS).',
  },
  {
    id: 'smb1', label: 'SMB 1 / CIFS (deprecated)', group: 'Storage & file transfer', layer: 'L7', transport: 'TCP',
    defaultPort: '445/139', encrypted: false, secureAlternative: 'smb3_encrypted',
    description: 'Legacy Windows file sharing exploited by EternalBlue/WannaCry; disable it everywhere.',
  },
  {
    id: 'smb2', label: 'SMB 2 / 3 (no encryption)', group: 'Storage & file transfer', layer: 'L7', transport: 'TCP',
    defaultPort: '445', encrypted: false, secureAlternative: 'smb3_encrypted',
    description: 'Windows file sharing with signing at best; file contents are readable and NTLM relay is possible without signing.',
  },
  {
    id: 'smb3_encrypted', label: 'SMB 3 with encryption', group: 'Storage & file transfer', layer: 'L7', transport: 'TCP',
    defaultPort: '445', encrypted: true,
    description: 'SMB 3.x with AES-GCM encryption required on the share or server; still never expose 445 to the internet.',
  },
  {
    id: 'iscsi', label: 'iSCSI', group: 'Storage & file transfer', layer: 'L7', transport: 'TCP',
    defaultPort: '3260', encrypted: false,
    description: 'Block storage over IP with optional CHAP authentication only; isolate it on a storage network or run it over IPsec.',
  },
  {
    id: 'ftp', label: 'FTP', group: 'Storage & file transfer', layer: 'L7', transport: 'TCP',
    defaultPort: '21', encrypted: false, secureAlternative: 'sftp',
    description: 'Classic file transfer sending usernames, passwords and files in clear text.',
  },
  {
    id: 'ftps', label: 'FTPS (FTP over TLS)', group: 'Storage & file transfer', layer: 'L7', transport: 'TCP',
    defaultPort: '990/21', encrypted: true,
    description: 'FTP with TLS on control and data channels (implicit or required AUTH TLS); dynamic data ports complicate firewalling.',
  },
  {
    id: 'sftp', label: 'SFTP (SSH File Transfer)', group: 'Storage & file transfer', layer: 'L7', transport: 'TCP',
    defaultPort: '22', encrypted: true,
    description: 'File transfer inside an SSH session; prefer key-based authentication and chrooted accounts.',
  },
  {
    id: 'scp', label: 'SCP', group: 'Storage & file transfer', layer: 'L7', transport: 'TCP',
    defaultPort: '22', encrypted: true,
    description: 'Copy over SSH; the legacy SCP protocol trusts the server for file names, so prefer SFTP.',
  },
  {
    id: 'rsync_ssh', label: 'rsync over SSH', group: 'Storage & file transfer', layer: 'L7', transport: 'TCP',
    defaultPort: '22', encrypted: true,
    description: 'Delta file sync tunnelled through SSH; restrict the remote command with forced commands.',
  },
  {
    id: 'rsync', label: 'rsync daemon', group: 'Storage & file transfer', layer: 'L7', transport: 'TCP',
    defaultPort: '873', encrypted: false, secureAlternative: 'rsync_ssh',
    description: 'Native rsync daemon protocol, unencrypted and often left with anonymous modules.',
  },
  {
    id: 'tftp', label: 'TFTP', group: 'Storage & file transfer', layer: 'L7', transport: 'UDP',
    defaultPort: '69', encrypted: false, secureAlternative: 'sftp',
    description: 'Trivial file transfer with no authentication or encryption, used for PXE and device configs.',
  },
  {
    id: 'as2', label: 'AS2 (Applicability Statement 2)', group: 'Storage & file transfer', layer: 'L7', transport: 'TCP',
    defaultPort: '443/80', encrypted: true,
    description: 'B2B message exchange over HTTP(S) with S/MIME signing, encryption and signed receipts (MDNs).',
  },
  {
    id: 'webdav', label: 'WebDAV over HTTPS', group: 'Storage & file transfer', layer: 'L7', transport: 'TCP',
    defaultPort: '443', encrypted: true,
    description: 'HTTP extensions for remote file editing over TLS; watch for uploads of executable content.',
  },

  /* ---------- Remote access & admin ---------- */
  {
    id: 'ssh', label: 'SSH', group: 'Remote access & admin', layer: 'L7', transport: 'TCP',
    defaultPort: '22', encrypted: true,
    description: 'Encrypted remote shell and tunnelling; disable password logins and root login, and use keys or certificates.',
  },
  {
    id: 'telnet', label: 'Telnet', group: 'Remote access & admin', layer: 'L7', transport: 'TCP',
    defaultPort: '23', encrypted: false, secureAlternative: 'ssh',
    description: 'Remote terminal sending every keystroke, including passwords, in clear text.',
  },
  {
    id: 'rlogin_rsh', label: 'rlogin / rsh / rexec', group: 'Remote access & admin', layer: 'L7', transport: 'TCP',
    defaultPort: '512-514', encrypted: false, secureAlternative: 'ssh',
    description: 'Legacy BSD remote commands with host-based trust and no encryption.',
  },
  {
    id: 'rdp', label: 'RDP (TLS with NLA)', group: 'Remote access & admin', layer: 'L7', transport: 'TCP',
    defaultPort: '3389', encrypted: true,
    description: 'Windows Remote Desktop over TLS with Network Level Authentication; never expose it directly to the internet.',
  },
  {
    id: 'rdp_legacy', label: 'RDP standard security (legacy RC4)', group: 'Remote access & admin', layer: 'L7', transport: 'TCP',
    defaultPort: '3389', encrypted: false, secureAlternative: 'rdp',
    description: 'RDP without TLS or NLA uses weak native RC4 encryption and is open to man-in-the-middle attacks.',
  },
  {
    id: 'vnc', label: 'VNC (RFB)', group: 'Remote access & admin', layer: 'L7', transport: 'TCP',
    defaultPort: '5900', encrypted: false, secureAlternative: 'ssh',
    description: 'Remote framebuffer with 8-character DES passwords and no encryption by default; tunnel it over SSH or a VPN.',
  },
  {
    id: 'winrm_http', label: 'WinRM over HTTP', group: 'Remote access & admin', layer: 'L7', transport: 'TCP',
    defaultPort: '5985', encrypted: false, secureAlternative: 'winrm_https',
    description: 'PowerShell remoting over HTTP, relying on Kerberos/NTLM message encryption only; Basic auth here is clear text.',
  },
  {
    id: 'winrm_https', label: 'WinRM over HTTPS', group: 'Remote access & admin', layer: 'L7', transport: 'TCP',
    defaultPort: '5986', encrypted: true,
    description: 'PowerShell remoting over TLS; limit it to admin hosts and use JEA endpoints.',
  },
  {
    id: 'x11', label: 'X11 remote display', group: 'Remote access & admin', layer: 'L7', transport: 'TCP',
    defaultPort: '6000', encrypted: false, secureAlternative: 'ssh',
    description: 'Network X11 lets a connected client log keystrokes and screens; forward it over SSH instead.',
  },
  {
    id: 'ipmi', label: 'IPMI (BMC out-of-band)', group: 'Remote access & admin', layer: 'L7', transport: 'UDP',
    defaultPort: '623', encrypted: false, secureAlternative: 'redfish_https',
    description: 'Server management controller protocol whose RAKP handshake leaks password hashes; isolate on a management network.',
  },
  {
    id: 'redfish_https', label: 'Redfish (BMC REST over HTTPS)', group: 'Remote access & admin', layer: 'L7', transport: 'TCP',
    defaultPort: '443', encrypted: true,
    description: 'Modern out-of-band server management over TLS; replace default BMC credentials.',
  },
  {
    id: 'netconf_ssh', label: 'NETCONF over SSH', group: 'Remote access & admin', layer: 'L7', transport: 'TCP',
    defaultPort: '830', encrypted: true,
    description: 'Network device configuration over SSH; restrict to automation hosts with role-based access.',
  },

  /* ---------- Identity & auth ---------- */
  {
    id: 'ldap', label: 'LDAP (plaintext / StartTLS)', group: 'Identity & auth', layer: 'L7', transport: 'TCP',
    defaultPort: '389', encrypted: false, secureAlternative: 'ldaps',
    description: 'Directory protocol where simple binds send passwords in clear unless StartTLS is enforced; require signing and channel binding.',
  },
  {
    id: 'ldaps', label: 'LDAPS (LDAP over TLS)', group: 'Identity & auth', layer: 'L7', transport: 'TCP',
    defaultPort: '636', encrypted: true,
    description: 'LDAP with TLS from connection start; still guard against LDAP injection in queries.',
  },
  {
    id: 'kerberos', label: 'Kerberos', group: 'Identity & auth', layer: 'L7', transport: 'Various',
    defaultPort: '88', encrypted: false,
    description: 'Ticket-based authentication that protects credentials but not the application traffic; watch for Kerberoasting and RC4 tickets.',
  },
  {
    id: 'ntlm', label: 'NTLM authentication', group: 'Identity & auth', layer: 'L7', transport: 'Various',
    defaultPort: 'Various', encrypted: false,
    description: 'Legacy Windows challenge-response embedded in SMB/HTTP, vulnerable to relay and offline cracking; phase out in favour of Kerberos.',
  },
  {
    id: 'radius', label: 'RADIUS (UDP)', group: 'Identity & auth', layer: 'L7', transport: 'UDP',
    defaultPort: '1812/1813', encrypted: false, secureAlternative: 'radsec',
    description: 'AAA protocol protected only by an MD5 shared secret and affected by the Blast-RADIUS forgery attack.',
  },
  {
    id: 'radsec', label: 'RADIUS over TLS (RadSec)', group: 'Identity & auth', layer: 'L7', transport: 'TCP',
    defaultPort: '2083', encrypted: true,
    description: 'RADIUS carried inside mutually authenticated TLS, removing reliance on MD5 shared secrets.',
  },
  {
    id: 'tacacs_plus', label: 'TACACS+', group: 'Identity & auth', layer: 'L7', transport: 'TCP',
    defaultPort: '49', encrypted: false, secureAlternative: 'tacacs_tls',
    description: 'Device administration AAA whose body is only obfuscated with an MD5-based pad, not truly encrypted.',
  },
  {
    id: 'tacacs_tls', label: 'TACACS+ over TLS', group: 'Identity & auth', layer: 'L7', transport: 'TCP',
    defaultPort: '300', encrypted: true,
    description: 'TACACS+ wrapped in TLS 1.3 (RFC 9887) with certificate-based peer authentication.',
  },
  {
    id: 'saml', label: 'SAML 2.0 (over HTTPS)', group: 'Identity & auth', layer: 'L7', transport: 'TCP',
    defaultPort: '443', encrypted: true,
    description: 'Browser SSO with signed XML assertions; validate signatures strictly to avoid XML signature wrapping.',
  },
  {
    id: 'oauth_oidc', label: 'OAuth 2.x / OpenID Connect (over HTTPS)', group: 'Identity & auth', layer: 'L7', transport: 'TCP',
    defaultPort: '443', encrypted: true,
    description: 'Delegated authorisation and sign-in; use PKCE, exact redirect URIs and short-lived, audience-bound tokens.',
  },
  {
    id: 'scim', label: 'SCIM provisioning (over HTTPS)', group: 'Identity & auth', layer: 'L7', transport: 'TCP',
    defaultPort: '443', encrypted: true,
    description: 'User and group provisioning API; its bearer token can create admins, so scope and rotate it.',
  },
  {
    id: 'webauthn', label: 'WebAuthn / FIDO2 (over HTTPS)', group: 'Identity & auth', layer: 'L7', transport: 'TCP',
    defaultPort: '443', encrypted: true,
    description: 'Phishing-resistant public-key authentication bound to the site origin.',
  },
  {
    id: 'eap_tls', label: '802.1X / EAP-TLS', group: 'Identity & auth', layer: 'L2', transport: 'Ethernet',
    defaultPort: 'n/a', encrypted: true,
    description: 'Port-based network access control with certificate authentication over a TLS tunnel; validate the server certificate on supplicants.',
  },

  /* ---------- Email ---------- */
  {
    id: 'smtp', label: 'SMTP (plaintext)', group: 'Email', layer: 'L7', transport: 'TCP',
    defaultPort: '25', encrypted: false, secureAlternative: 'smtps',
    description: 'Mail transfer in clear text; combine with SPF, DKIM and DMARC to limit spoofing.',
  },
  {
    id: 'smtp_starttls', label: 'SMTP with STARTTLS', group: 'Email', layer: 'L7', transport: 'TCP',
    defaultPort: '587/25', encrypted: false, secureAlternative: 'smtps',
    description: 'Opportunistic TLS upgrade that an attacker can strip unless MTA-STS or DANE enforce it.',
  },
  {
    id: 'smtps', label: 'SMTPS (implicit TLS)', group: 'Email', layer: 'L7', transport: 'TCP',
    defaultPort: '465', encrypted: true,
    description: 'Mail submission over TLS from the first byte, with no downgrade window.',
  },
  {
    id: 'imap', label: 'IMAP', group: 'Email', layer: 'L7', transport: 'TCP',
    defaultPort: '143', encrypted: false, secureAlternative: 'imaps',
    description: 'Mailbox access in clear text (or opportunistic STARTTLS) exposing credentials and mail.',
  },
  {
    id: 'imaps', label: 'IMAPS', group: 'Email', layer: 'L7', transport: 'TCP',
    defaultPort: '993', encrypted: true,
    description: 'IMAP over implicit TLS; pair with modern auth instead of passwords.',
  },
  {
    id: 'pop3', label: 'POP3', group: 'Email', layer: 'L7', transport: 'TCP',
    defaultPort: '110', encrypted: false, secureAlternative: 'pop3s',
    description: 'Mail download in clear text, sending USER/PASS unprotected.',
  },
  {
    id: 'pop3s', label: 'POP3S', group: 'Email', layer: 'L7', transport: 'TCP',
    defaultPort: '995', encrypted: true,
    description: 'POP3 over implicit TLS.',
  },
  {
    id: 'exchange_https', label: 'Exchange / mail APIs over HTTPS (EWS, MAPI, ActiveSync, Graph)', group: 'Email', layer: 'L7', transport: 'TCP',
    defaultPort: '443', encrypted: true,
    description: 'Mail and calendar access over TLS; disable legacy basic authentication and patch on-premises servers promptly.',
  },

  /* ---------- Name resolution & time ---------- */
  {
    id: 'dns', label: 'DNS (UDP/TCP 53)', group: 'Name resolution & time', layer: 'L7', transport: 'Various',
    defaultPort: '53', encrypted: false, secureAlternative: 'dot',
    description: 'Clear-text name resolution open to spoofing, cache poisoning, tunnelling and amplification DDoS.',
  },
  {
    id: 'dot', label: 'DNS over TLS (DoT)', group: 'Name resolution & time', layer: 'L7', transport: 'TCP',
    defaultPort: '853', encrypted: true,
    description: 'DNS queries inside TLS, hiding them from on-path observers and preventing tampering.',
  },
  {
    id: 'doh', label: 'DNS over HTTPS (DoH)', group: 'Name resolution & time', layer: 'L7', transport: 'TCP',
    defaultPort: '443', encrypted: true,
    description: 'DNS inside HTTPS; private, but blends with web traffic and can bypass enterprise DNS controls.',
  },
  {
    id: 'doq', label: 'DNS over QUIC (DoQ)', group: 'Name resolution & time', layer: 'L7', transport: 'QUIC',
    defaultPort: '853', encrypted: true,
    description: 'DNS over QUIC with TLS 1.3, low latency and no head-of-line blocking.',
  },
  {
    id: 'dnssec', label: 'DNSSEC', group: 'Name resolution & time', layer: 'L7', transport: 'Various',
    defaultPort: '53', encrypted: false,
    description: 'Signs DNS records for origin authenticity and integrity but does not encrypt; combine with DoT/DoH for privacy.',
  },
  {
    id: 'mdns', label: 'mDNS / DNS-SD (Bonjour)', group: 'Name resolution & time', layer: 'L7', transport: 'UDP',
    defaultPort: '5353', encrypted: false,
    description: 'Link-local multicast discovery that leaks device names and services and accepts spoofed answers.',
  },
  {
    id: 'llmnr_netbios', label: 'LLMNR / NetBIOS-NS', group: 'Name resolution & time', layer: 'L7', transport: 'UDP',
    defaultPort: '5355/137', encrypted: false,
    description: 'Windows fallback name resolution easily poisoned (Responder) to capture NTLM hashes; disable it.',
  },
  {
    id: 'ntp', label: 'NTP', group: 'Name resolution & time', layer: 'L7', transport: 'UDP',
    defaultPort: '123', encrypted: false, secureAlternative: 'nts',
    description: 'Unauthenticated time sync that can be spoofed to break certificate and token validity, and abused for amplification.',
  },
  {
    id: 'nts', label: 'NTS (Network Time Security)', group: 'Name resolution & time', layer: 'L7', transport: 'Various',
    defaultPort: '4460 + 123', encrypted: true,
    description: 'TLS key establishment plus AEAD-protected NTP packets, giving authenticated time.',
  },
  {
    id: 'ptp', label: 'PTP (IEEE 1588 Precision Time)', group: 'Name resolution & time', layer: 'L4', transport: 'UDP',
    defaultPort: '319/320', encrypted: false,
    description: 'Sub-microsecond time sync for telecom, finance and power grids with no security by default; a rogue grandmaster can shift time.',
  },

  /* ---------- VPN & tunnelling ---------- */
  {
    id: 'ipsec', label: 'IPsec (IKEv2 / ESP)', group: 'VPN & tunnelling', layer: 'L3', transport: 'IP',
    defaultPort: '500/4500', encrypted: true,
    description: 'Network-layer encryption for site-to-site and remote access VPNs; avoid IKEv1 aggressive mode and pre-shared keys.',
  },
  {
    id: 'wireguard', label: 'WireGuard', group: 'VPN & tunnelling', layer: 'L3', transport: 'UDP',
    defaultPort: '51820', encrypted: true,
    description: 'Minimal modern VPN (Noise, ChaCha20-Poly1305); key distribution and revocation are left to the operator.',
  },
  {
    id: 'openvpn', label: 'OpenVPN', group: 'VPN & tunnelling', layer: 'L3', transport: 'Various',
    defaultPort: '1194', encrypted: true,
    description: 'TLS-based VPN over UDP or TCP; use tls-crypt and certificate authentication.',
  },
  {
    id: 'ssl_vpn', label: 'SSL VPN (vendor TLS VPN)', group: 'VPN & tunnelling', layer: 'L3', transport: 'TCP',
    defaultPort: '443', encrypted: true,
    description: 'Vendor TLS remote-access gateways; internet-facing appliances are a top target for pre-auth exploits, so patch quickly and require MFA.',
  },
  {
    id: 'ztna', label: 'Zero-trust access proxy (ZTNA)', group: 'VPN & tunnelling', layer: 'L7', transport: 'TCP',
    defaultPort: '443', encrypted: true,
    description: 'Identity-aware per-application access over TLS instead of network-level VPN access.',
  },
  {
    id: 'l2tp_ipsec', label: 'L2TP over IPsec', group: 'VPN & tunnelling', layer: 'L2', transport: 'UDP',
    defaultPort: '1701/500/4500', encrypted: true,
    description: 'L2TP tunnel protected by IPsec ESP; prefer IKEv2 or WireGuard for new deployments.',
  },
  {
    id: 'l2tp', label: 'L2TP (without IPsec)', group: 'VPN & tunnelling', layer: 'L2', transport: 'UDP',
    defaultPort: '1701', encrypted: false, secureAlternative: 'l2tp_ipsec',
    description: 'Layer 2 tunnelling with no encryption of its own.',
  },
  {
    id: 'pptp', label: 'PPTP (insecure)', group: 'VPN & tunnelling', layer: 'L2', transport: 'TCP',
    defaultPort: '1723', encrypted: false, secureAlternative: 'ipsec',
    description: 'Obsolete VPN whose MS-CHAPv2 authentication and MPPE encryption are broken; treat as plaintext.',
  },
  {
    id: 'gre', label: 'GRE', group: 'VPN & tunnelling', layer: 'L3', transport: 'IP',
    defaultPort: 'IP proto 47', encrypted: false, secureAlternative: 'ipsec',
    description: 'Generic encapsulation with no confidentiality or authentication; run it inside IPsec.',
  },
  {
    id: 'vxlan', label: 'VXLAN', group: 'VPN & tunnelling', layer: 'L2', transport: 'UDP',
    defaultPort: '4789', encrypted: false, secureAlternative: 'ipsec',
    description: 'L2 overlay for data-centre and cloud networks; unauthenticated, so injected packets can reach any segment.',
  },
  {
    id: 'geneve', label: 'GENEVE', group: 'VPN & tunnelling', layer: 'L2', transport: 'UDP',
    defaultPort: '6081', encrypted: false, secureAlternative: 'ipsec',
    description: 'Extensible overlay encapsulation used by cloud and SDN platforms, unencrypted by itself.',
  },

  /* ---------- Routing & network ---------- */
  {
    id: 'bgp', label: 'BGP', group: 'Routing & network', layer: 'L7', transport: 'TCP',
    defaultPort: '179', encrypted: false,
    description: 'Internet routing; protect sessions with TCP-AO (or legacy MD5) and filter routes with RPKI to stop hijacks and leaks.',
  },
  {
    id: 'ospf', label: 'OSPF', group: 'Routing & network', layer: 'L3', transport: 'IP',
    defaultPort: 'IP proto 89', encrypted: false,
    description: 'Interior routing; enable HMAC-SHA authentication and passive interfaces to prevent route injection.',
  },
  {
    id: 'isis', label: 'IS-IS', group: 'Routing & network', layer: 'L2', transport: 'Ethernet',
    defaultPort: 'n/a', encrypted: false,
    description: 'Interior routing over the link layer; use HMAC authentication on adjacencies.',
  },
  {
    id: 'rip', label: 'RIP v1/v2', group: 'Routing & network', layer: 'L7', transport: 'UDP',
    defaultPort: '520', encrypted: false,
    description: 'Legacy distance-vector routing easily poisoned without authentication.',
  },
  {
    id: 'mpls', label: 'MPLS', group: 'Routing & network', layer: 'L2', transport: 'Various',
    defaultPort: 'n/a', encrypted: false,
    description: 'Label-switched WAN that separates traffic but does not encrypt it; add IPsec or MACsec for confidentiality.',
  },
  {
    id: 'vlan', label: 'VLAN (802.1Q)', group: 'Routing & network', layer: 'L2', transport: 'Ethernet',
    defaultPort: 'n/a', encrypted: false,
    description: 'Logical segmentation without encryption; prevent VLAN hopping by disabling DTP and native VLAN tagging tricks.',
  },
  {
    id: 'macsec', label: 'MACsec (802.1AE)', group: 'Routing & network', layer: 'L2', transport: 'Ethernet',
    defaultPort: 'n/a', encrypted: true,
    description: 'Hop-by-hop Ethernet encryption with AES-GCM, keyed via 802.1X/MKA.',
  },
  {
    id: 'arp', label: 'ARP', group: 'Routing & network', layer: 'L2', transport: 'Ethernet',
    defaultPort: 'n/a', encrypted: false,
    description: 'Unauthenticated IPv4 address resolution enabling ARP spoofing and man-in-the-middle; use dynamic ARP inspection.',
  },
  {
    id: 'ndp', label: 'IPv6 Neighbor Discovery (NDP / RA)', group: 'Routing & network', layer: 'L3', transport: 'IP',
    defaultPort: 'ICMPv6', encrypted: false,
    description: 'IPv6 neighbour and router discovery open to rogue router advertisements; enable RA Guard.',
  },
  {
    id: 'icmp', label: 'ICMP / ICMPv6', group: 'Routing & network', layer: 'L3', transport: 'IP',
    defaultPort: 'n/a', encrypted: false,
    description: 'Network diagnostics and errors; filter selectively, as it enables reconnaissance and tunnelling but is needed for PMTU discovery.',
  },
  {
    id: 'dhcp', label: 'DHCP / DHCPv6', group: 'Routing & network', layer: 'L7', transport: 'UDP',
    defaultPort: '67/68, 546/547', encrypted: false,
    description: 'Address assignment with no authentication; rogue servers can redirect gateways and DNS, so enable DHCP snooping.',
  },
  {
    id: 'vrrp_hsrp', label: 'VRRP / HSRP', group: 'Routing & network', layer: 'L3', transport: 'IP',
    defaultPort: 'IP proto 112 / UDP 1985', encrypted: false,
    description: 'Gateway redundancy protocols that can be hijacked to become the default gateway without authentication.',
  },
  {
    id: 'stp', label: 'Spanning Tree (STP/RSTP)', group: 'Routing & network', layer: 'L2', transport: 'Ethernet',
    defaultPort: 'n/a', encrypted: false,
    description: 'Loop prevention where forged BPDUs can claim root bridge; enable BPDU Guard and Root Guard.',
  },
  {
    id: 'lldp_cdp', label: 'LLDP / CDP', group: 'Routing & network', layer: 'L2', transport: 'Ethernet',
    defaultPort: 'n/a', encrypted: false,
    description: 'Neighbour discovery that broadcasts device model, firmware and addressing; disable on user-facing ports.',
  },
  {
    id: 'wifi_open', label: 'Wi-Fi open / WEP', group: 'Routing & network', layer: 'L2', transport: 'Various',
    defaultPort: 'n/a', encrypted: false, secureAlternative: 'wifi_wpa3',
    description: 'Open or WEP wireless networks give no meaningful protection to traffic over the air.',
  },
  {
    id: 'wifi_wpa2', label: 'Wi-Fi WPA2 (PSK / Enterprise)', group: 'Routing & network', layer: 'L2', transport: 'Various',
    defaultPort: 'n/a', encrypted: true,
    description: 'AES-CCMP wireless encryption; PSK networks are open to offline password cracking, so prefer Enterprise.',
  },
  {
    id: 'wifi_wpa3', label: 'Wi-Fi WPA3', group: 'Routing & network', layer: 'L2', transport: 'Various',
    defaultPort: 'n/a', encrypted: true,
    description: 'SAE handshake resists offline dictionary attacks, with mandatory protected management frames.',
  },
  {
    id: 'cellular', label: 'Cellular (5G / LTE)', group: 'Routing & network', layer: 'L2', transport: 'Various',
    defaultPort: 'n/a', encrypted: true,
    description: 'Radio link encrypted to the operator only; rogue base stations, downgrades to 2G and NULL ciphers remain risks, so encrypt end to end.',
  },
  {
    id: 'satellite', label: 'Satellite link', group: 'Routing & network', layer: 'L2', transport: 'Various',
    defaultPort: 'n/a', encrypted: false,
    description: 'Wide-area broadcast links that are often unencrypted and can be eavesdropped over large footprints; use a VPN on top.',
  },

  /* ---------- IoT ---------- */
  {
    id: 'mqtt', label: 'MQTT (plaintext)', group: 'IoT', layer: 'L7', transport: 'TCP',
    defaultPort: '1883', encrypted: false, secureAlternative: 'mqtts',
    description: 'Lightweight pub/sub with credentials and telemetry in clear text; many brokers allow anonymous access.',
  },
  {
    id: 'mqtts', label: 'MQTTS (MQTT over TLS)', group: 'IoT', layer: 'L7', transport: 'TCP',
    defaultPort: '8883', encrypted: true,
    description: 'MQTT over TLS, ideally with per-device client certificates and topic ACLs.',
  },
  {
    id: 'coap', label: 'CoAP', group: 'IoT', layer: 'L7', transport: 'UDP',
    defaultPort: '5683', encrypted: false, secureAlternative: 'coaps',
    description: 'REST for constrained devices over UDP, unauthenticated and abusable for amplification.',
  },
  {
    id: 'coaps', label: 'CoAPs (CoAP over DTLS)', group: 'IoT', layer: 'L7', transport: 'UDP',
    defaultPort: '5684', encrypted: true,
    description: 'CoAP secured with DTLS (or OSCORE) using PSK, raw public keys or certificates.',
  },
  {
    id: 'dds', label: 'DDS / RTPS (ROS 2)', group: 'IoT', layer: 'L7', transport: 'UDP',
    defaultPort: '7400+', encrypted: false, secureAlternative: 'dds_security',
    description: 'Data-centric pub/sub for robotics and vehicles with open discovery and no protection by default.',
  },
  {
    id: 'dds_security', label: 'DDS Security (SROS 2)', group: 'IoT', layer: 'L7', transport: 'UDP',
    defaultPort: '7400+', encrypted: true,
    description: 'DDS with authentication, access control and AES-GCM encryption plugins enabled.',
  },
  {
    id: 'matter', label: 'Matter (Thread / Wi-Fi)', group: 'IoT', layer: 'L7', transport: 'UDP',
    defaultPort: '5540', encrypted: true,
    description: 'Smart-home standard with mandatory PASE/CASE session encryption and device attestation.',
  },
  {
    id: 'ble', label: 'Bluetooth Low Energy', group: 'IoT', layer: 'L2', transport: 'Various',
    defaultPort: 'n/a', encrypted: false,
    description: 'Short-range radio where link encryption depends on pairing mode; Just Works and legacy pairing are open to sniffing and MITM.',
  },
  {
    id: 'zigbee', label: 'Zigbee', group: 'IoT', layer: 'L2', transport: 'Various',
    defaultPort: 'n/a', encrypted: true,
    description: 'Mesh radio with AES-128 network encryption, but the well-known default trust-centre link key lets attackers capture keys during joining.',
  },
  {
    id: 'zwave', label: 'Z-Wave', group: 'IoT', layer: 'L2', transport: 'Various',
    defaultPort: 'n/a', encrypted: false,
    description: 'Home automation radio where only S2 security is strong; legacy and S0 devices can be downgraded or sniffed.',
  },
  {
    id: 'lorawan', label: 'LoRaWAN', group: 'IoT', layer: 'L2', transport: 'Various',
    defaultPort: 'n/a', encrypted: true,
    description: 'Long-range low-power WAN with mandatory AES-128 session keys; protect root keys and watch for replay with ABP devices.',
  },
  {
    id: 'nfc', label: 'NFC', group: 'IoT', layer: 'L2', transport: 'Various',
    defaultPort: 'n/a', encrypted: false,
    description: 'Near-field radio with no link encryption; relay attacks are possible, so applications must add their own cryptography.',
  },

  /* ---------- Industrial (OT) ---------- */
  {
    id: 'modbus_tcp', label: 'Modbus TCP', group: 'Industrial (OT)', layer: 'L7', transport: 'TCP',
    defaultPort: '502', encrypted: false, secureAlternative: 'modbus_tls',
    description: 'PLC protocol with no authentication; anyone reaching port 502 can read and write coils and registers.',
  },
  {
    id: 'modbus_tls', label: 'Modbus/TCP Security (TLS)', group: 'Industrial (OT)', layer: 'L7', transport: 'TCP',
    defaultPort: '802', encrypted: true,
    description: 'Modbus over mutually authenticated TLS with role-based authorisation from certificates.',
  },
  {
    id: 'dnp3', label: 'DNP3', group: 'Industrial (OT)', layer: 'L7', transport: 'TCP',
    defaultPort: '20000', encrypted: false, secureAlternative: 'dnp3_tls',
    description: 'Utility SCADA protocol without authentication; spoofed commands can operate field equipment.',
  },
  {
    id: 'dnp3_sa', label: 'DNP3 Secure Authentication (SAv5/SAv6)', group: 'Industrial (OT)', layer: 'L7', transport: 'TCP',
    defaultPort: '20000', encrypted: false, secureAlternative: 'dnp3_tls',
    description: 'Adds challenge-response authentication of critical DNP3 commands, but traffic remains unencrypted.',
  },
  {
    id: 'dnp3_tls', label: 'DNP3 over TLS (IEC 62351-3)', group: 'Industrial (OT)', layer: 'L7', transport: 'TCP',
    defaultPort: '19999', encrypted: true,
    description: 'DNP3 wrapped in TLS for confidentiality and integrity, often combined with Secure Authentication.',
  },
  {
    id: 'opcua_none', label: 'OPC UA (security mode None)', group: 'Industrial (OT)', layer: 'L7', transport: 'TCP',
    defaultPort: '4840', encrypted: false, secureAlternative: 'opcua_sign_encrypt',
    description: 'OPC UA with no signing or encryption; endpoints offering None allow eavesdropping and tampering.',
  },
  {
    id: 'opcua_sign', label: 'OPC UA (Sign only)', group: 'Industrial (OT)', layer: 'L7', transport: 'TCP',
    defaultPort: '4840', encrypted: false, secureAlternative: 'opcua_sign_encrypt',
    description: 'OPC UA messages are signed for integrity but readable by anyone on the network.',
  },
  {
    id: 'opcua_sign_encrypt', label: 'OPC UA (Sign & Encrypt)', group: 'Industrial (OT)', layer: 'L7', transport: 'TCP',
    defaultPort: '4840', encrypted: true,
    description: 'OPC UA with application certificates, signing and encryption; use a current security policy such as Basic256Sha256 or newer.',
  },
  {
    id: 'enip_cip', label: 'EtherNet/IP (CIP)', group: 'Industrial (OT)', layer: 'L7', transport: 'Various',
    defaultPort: '44818/2222', encrypted: false, secureAlternative: 'cip_security',
    description: 'Rockwell/ODVA industrial protocol with no authentication; controllers can be stopped or reprogrammed remotely.',
  },
  {
    id: 'cip_security', label: 'EtherNet/IP with CIP Security', group: 'Industrial (OT)', layer: 'L7', transport: 'Various',
    defaultPort: '2221', encrypted: true,
    description: 'EtherNet/IP over TLS and DTLS with device identity and integrity.',
  },
  {
    id: 'profinet', label: 'PROFINET', group: 'Industrial (OT)', layer: 'L2', transport: 'Ethernet',
    defaultPort: 'n/a (DCP/RT), 34964 UDP', encrypted: false,
    description: 'Real-time industrial Ethernet with no built-in security in classic profiles; DCP can rename or reset devices.',
  },
  {
    id: 'ethercat', label: 'EtherCAT', group: 'Industrial (OT)', layer: 'L2', transport: 'Ethernet',
    defaultPort: 'n/a', encrypted: false,
    description: 'Motion-control fieldbus over Ethernet frames with no authentication; physical and network isolation are the controls.',
  },
  {
    id: 'bacnet_ip', label: 'BACnet/IP', group: 'Industrial (OT)', layer: 'L7', transport: 'UDP',
    defaultPort: '47808', encrypted: false, secureAlternative: 'bacnet_sc',
    description: 'Building automation protocol without authentication; exposed devices can be controlled from the internet.',
  },
  {
    id: 'bacnet_sc', label: 'BACnet Secure Connect (BACnet/SC)', group: 'Industrial (OT)', layer: 'L7', transport: 'TCP',
    defaultPort: '443', encrypted: true,
    description: 'BACnet over TLS-secured WebSockets with certificate-based device authentication.',
  },
  {
    id: 'iec61850_mms', label: 'IEC 61850 MMS', group: 'Industrial (OT)', layer: 'L7', transport: 'TCP',
    defaultPort: '102', encrypted: false,
    description: 'Substation client-server protocol, unauthenticated unless IEC 62351-4 TLS profiles are deployed.',
  },
  {
    id: 'iec61850_goose', label: 'IEC 61850 GOOSE / Sampled Values', group: 'Industrial (OT)', layer: 'L2', transport: 'Ethernet',
    defaultPort: 'n/a', encrypted: false,
    description: 'Multicast protection-relay messages with no authentication by default; spoofed GOOSE can trip breakers.',
  },
  {
    id: 'iec104', label: 'IEC 60870-5-104', group: 'Industrial (OT)', layer: 'L7', transport: 'TCP',
    defaultPort: '2404', encrypted: false, secureAlternative: 'iec104_tls',
    description: 'Telecontrol protocol for power grids with no authentication, used in real grid attacks such as Industroyer.',
  },
  {
    id: 'iec104_tls', label: 'IEC 60870-5-104 over TLS (IEC 62351-3)', group: 'Industrial (OT)', layer: 'L7', transport: 'TCP',
    defaultPort: '19998', encrypted: true,
    description: 'IEC 104 inside mutually authenticated TLS.',
  },
  {
    id: 's7comm', label: 'Siemens S7comm', group: 'Industrial (OT)', layer: 'L7', transport: 'TCP',
    defaultPort: '102', encrypted: false,
    description: 'Siemens PLC protocol over ISO-TSAP with little or no authentication; newer S7comm-plus with TLS on recent firmware is preferred.',
  },

  /* ---------- Media & voice ---------- */
  {
    id: 'rtsp', label: 'RTSP', group: 'Media & voice', layer: 'L7', transport: 'TCP',
    defaultPort: '554', encrypted: false, secureAlternative: 'rtsps',
    description: 'Camera and media stream control in clear text; IP cameras often expose it with default credentials.',
  },
  {
    id: 'rtsps', label: 'RTSPS (RTSP over TLS)', group: 'Media & voice', layer: 'L7', transport: 'TCP',
    defaultPort: '322', encrypted: true,
    description: 'RTSP control over TLS, typically paired with SRTP for the media.',
  },
  {
    id: 'rtmp', label: 'RTMP', group: 'Media & voice', layer: 'L7', transport: 'TCP',
    defaultPort: '1935', encrypted: false, secureAlternative: 'rtmps',
    description: 'Live-stream ingest in clear text, exposing stream keys that let others hijack the broadcast.',
  },
  {
    id: 'rtmps', label: 'RTMPS (RTMP over TLS)', group: 'Media & voice', layer: 'L7', transport: 'TCP',
    defaultPort: '443', encrypted: true,
    description: 'RTMP ingest wrapped in TLS, protecting stream keys.',
  },
  {
    id: 'hls_dash', label: 'HLS / MPEG-DASH over HTTPS', group: 'Media & voice', layer: 'L7', transport: 'TCP',
    defaultPort: '443', encrypted: true,
    description: 'Adaptive streaming of segments over HTTPS; use signed URLs or tokens and DRM for premium content.',
  },
  {
    id: 'sip', label: 'SIP (UDP/TCP)', group: 'Media & voice', layer: 'L7', transport: 'Various',
    defaultPort: '5060', encrypted: false, secureAlternative: 'sip_tls',
    description: 'VoIP signalling in clear text, widely targeted for toll fraud, eavesdropping and registration hijacking.',
  },
  {
    id: 'sip_tls', label: 'SIP over TLS (SIPS)', group: 'Media & voice', layer: 'L7', transport: 'TCP',
    defaultPort: '5061', encrypted: true,
    description: 'SIP signalling over TLS; media still needs SRTP to be protected.',
  },
  {
    id: 'rtp', label: 'RTP', group: 'Media & voice', layer: 'L7', transport: 'UDP',
    defaultPort: '16384-32767', encrypted: false, secureAlternative: 'srtp',
    description: 'Real-time voice and video in clear, so calls can be recorded or injected by on-path attackers.',
  },
  {
    id: 'srtp', label: 'SRTP', group: 'Media & voice', layer: 'L7', transport: 'UDP',
    defaultPort: '16384-32767', encrypted: true,
    description: 'Encrypted and authenticated RTP, keyed via DTLS-SRTP or SDES over TLS signalling.',
  },
  {
    id: 'h323', label: 'H.323', group: 'Media & voice', layer: 'L7', transport: 'TCP',
    defaultPort: '1720', encrypted: false,
    description: 'Legacy video-conferencing suite with complex dynamic ports and optional H.235 security, rarely enabled.',
  },

  /* ---------- Observability ---------- */
  {
    id: 'otlp_grpc', label: 'OpenTelemetry OTLP/gRPC (TLS)', group: 'Observability', layer: 'L7', transport: 'TCP',
    defaultPort: '4317', encrypted: true,
    description: 'Traces, metrics and logs exported over gRPC with TLS; telemetry often contains sensitive attributes, so scrub it.',
  },
  {
    id: 'otlp_grpc_plaintext', label: 'OpenTelemetry OTLP/gRPC (insecure)', group: 'Observability', layer: 'L7', transport: 'TCP',
    defaultPort: '4317', encrypted: false, secureAlternative: 'otlp_grpc',
    description: 'OTLP over an insecure gRPC channel, exposing telemetry and collector tokens in transit.',
  },
  {
    id: 'otlp_https', label: 'OpenTelemetry OTLP/HTTP (HTTPS)', group: 'Observability', layer: 'L7', transport: 'TCP',
    defaultPort: '4318', encrypted: true,
    description: 'OTLP protobuf or JSON over HTTPS, convenient through proxies and browsers.',
  },
  {
    id: 'otlp_http', label: 'OpenTelemetry OTLP/HTTP (plaintext)', group: 'Observability', layer: 'L7', transport: 'TCP',
    defaultPort: '4318', encrypted: false, secureAlternative: 'otlp_https',
    description: 'OTLP over plain HTTP, readable and forgeable on the network.',
  },
  {
    id: 'prometheus_http', label: 'Prometheus scrape (HTTP)', group: 'Observability', layer: 'L7', transport: 'TCP',
    defaultPort: '9090/9100', encrypted: false, secureAlternative: 'prometheus_https',
    description: 'Pull-based metrics over plain HTTP; open /metrics endpoints leak internal topology and versions.',
  },
  {
    id: 'prometheus_https', label: 'Prometheus scrape (HTTPS)', group: 'Observability', layer: 'L7', transport: 'TCP',
    defaultPort: '9090/9100', encrypted: true,
    description: 'Metrics scraping over TLS with authentication via the exporter web config.',
  },
  {
    id: 'statsd', label: 'StatsD', group: 'Observability', layer: 'L7', transport: 'UDP',
    defaultPort: '8125', encrypted: false,
    description: 'Fire-and-forget UDP metrics with no authentication, so values can be spoofed; keep it on localhost or a private network.',
  },
  {
    id: 'snmp_v1', label: 'SNMP v1', group: 'Observability', layer: 'L7', transport: 'UDP',
    defaultPort: '161/162', encrypted: false, secureAlternative: 'snmp_v3',
    description: 'Device monitoring authenticated only by a clear-text community string (often "public"/"private").',
  },
  {
    id: 'snmp_v2c', label: 'SNMP v2c', group: 'Observability', layer: 'L7', transport: 'UDP',
    defaultPort: '161/162', encrypted: false, secureAlternative: 'snmp_v3',
    description: 'Community-string SNMP in clear text; write communities allow device reconfiguration and it is abused for amplification.',
  },
  {
    id: 'snmp_v3', label: 'SNMP v3 (authPriv)', group: 'Observability', layer: 'L7', transport: 'UDP',
    defaultPort: '161/162', encrypted: true,
    description: 'SNMP with user-based authentication and privacy (SHA + AES); avoid noAuthNoPriv and authNoPriv levels.',
  },
  {
    id: 'syslog_udp', label: 'Syslog (UDP)', group: 'Observability', layer: 'L7', transport: 'UDP',
    defaultPort: '514', encrypted: false, secureAlternative: 'syslog_tls',
    description: 'Clear-text, lossy log shipping where messages can be spoofed or dropped silently.',
  },
  {
    id: 'syslog_tcp', label: 'Syslog (TCP)', group: 'Observability', layer: 'L7', transport: 'TCP',
    defaultPort: '514/601', encrypted: false, secureAlternative: 'syslog_tls',
    description: 'Reliable but unencrypted log shipping, exposing log contents in transit.',
  },
  {
    id: 'syslog_tls', label: 'Syslog over TLS', group: 'Observability', layer: 'L7', transport: 'TCP',
    defaultPort: '6514', encrypted: true,
    description: 'Log forwarding over mutually authenticated TLS (RFC 5425).',
  },
  {
    id: 'netflow_ipfix', label: 'NetFlow / IPFIX / sFlow', group: 'Observability', layer: 'L7', transport: 'UDP',
    defaultPort: '2055/4739/6343', encrypted: false,
    description: 'Flow telemetry exported in clear text over UDP; it reveals traffic patterns and can be spoofed.',
  },

  /* ---------- Other ---------- */
  {
    id: 'hl7_mllp', label: 'HL7 v2 over MLLP', group: 'Other', layer: 'L7', transport: 'TCP',
    defaultPort: '2575', encrypted: false, secureAlternative: 'hl7_mllp_tls',
    description: 'Healthcare messaging with patient data in clear text and no authentication.',
  },
  {
    id: 'hl7_mllp_tls', label: 'HL7 v2 over MLLP with TLS', group: 'Other', layer: 'L7', transport: 'TCP',
    defaultPort: '2575', encrypted: true,
    description: 'MLLP wrapped in mutually authenticated TLS to protect patient data.',
  },
  {
    id: 'fhir_https', label: 'HL7 FHIR REST (HTTPS)', group: 'Other', layer: 'L7', transport: 'TCP',
    defaultPort: '443', encrypted: true,
    description: 'Healthcare REST API over TLS, usually with SMART on FHIR OAuth scopes.',
  },
  {
    id: 'dicom', label: 'DICOM', group: 'Other', layer: 'L7', transport: 'TCP',
    defaultPort: '104/11112', encrypted: false, secureAlternative: 'dicom_tls',
    description: 'Medical imaging exchange in clear text; exposed PACS servers have leaked millions of patient images.',
  },
  {
    id: 'dicom_tls', label: 'DICOM over TLS', group: 'Other', layer: 'L7', transport: 'TCP',
    defaultPort: '2762', encrypted: true,
    description: 'DICOM with TLS secure transport connection profiles and node authentication.',
  },
  {
    id: 'fix', label: 'FIX (Financial Information eXchange)', group: 'Other', layer: 'L7', transport: 'TCP',
    defaultPort: 'Various', encrypted: false, secureAlternative: 'fix_tls',
    description: 'Trading messages in clear text, typically secured only by private lines or VPNs.',
  },
  {
    id: 'fix_tls', label: 'FIX over TLS (FIXS)', group: 'Other', layer: 'L7', transport: 'TCP',
    defaultPort: 'Various', encrypted: true,
    description: 'FIX sessions over TLS per the FIXS standard.',
  },
  {
    id: 'iso8583', label: 'ISO 8583 (card payments)', group: 'Other', layer: 'L7', transport: 'TCP',
    defaultPort: 'Various', encrypted: false,
    description: 'Card transaction messages with no built-in encryption; PIN blocks and MACs come from HSMs and the link must run inside TLS or a VPN.',
  },
  {
    id: 'edi_as2', label: 'EDI over AS2', group: 'Other', layer: 'L7', transport: 'TCP',
    defaultPort: '443/80', encrypted: true,
    description: 'EDI documents (X12, EDIFACT) exchanged via AS2 with S/MIME encryption and signed receipts.',
  },
  {
    id: 'blockchain_rpc', label: 'Blockchain node JSON-RPC (e.g. Ethereum)', group: 'Other', layer: 'L7', transport: 'TCP',
    defaultPort: '8545', encrypted: false, secureAlternative: 'json_rpc',
    description: 'Node RPC over plain HTTP/WebSocket; exposed admin or personal APIs have led to wallet theft.',
  },
  {
    id: 'blockchain_p2p', label: 'Blockchain peer-to-peer (devp2p, libp2p, Bitcoin)', group: 'Other', layer: 'L7', transport: 'Various',
    defaultPort: '30303/8333', encrypted: false,
    description: 'Gossip networks whose encryption varies (devp2p and libp2p encrypt, legacy Bitcoin P2P does not); eclipse and Sybil attacks are the main risks.',
  },
  {
    id: 'ipp', label: 'IPP printing', group: 'Other', layer: 'L7', transport: 'TCP',
    defaultPort: '631', encrypted: false, secureAlternative: 'ipps',
    description: 'Printing over plain HTTP; exposed CUPS services have had remote code execution flaws.',
  },
  {
    id: 'ipps', label: 'IPPS (IPP over TLS)', group: 'Other', layer: 'L7', transport: 'TCP',
    defaultPort: '443/631', encrypted: true,
    description: 'Internet Printing Protocol over TLS.',
  },
  {
    id: 'custom_tls', label: 'Custom protocol over TLS', group: 'Other', layer: 'L7', transport: 'TCP',
    defaultPort: 'Various', encrypted: true,
    description: 'Proprietary application protocol inside TLS; review its authentication and message validation separately.',
  },
  {
    id: 'custom_tcp', label: 'Custom TCP protocol (plaintext)', group: 'Other', layer: 'L4', transport: 'TCP',
    defaultPort: 'Various', encrypted: false, secureAlternative: 'custom_tls',
    description: 'Proprietary unencrypted TCP protocol; homegrown parsers are a frequent source of memory-safety bugs.',
  },
  {
    id: 'custom_udp', label: 'Custom UDP protocol (plaintext)', group: 'Other', layer: 'L4', transport: 'UDP',
    defaultPort: 'Various', encrypted: false,
    description: 'Proprietary unencrypted UDP protocol, easily spoofed and potentially usable for reflection; consider DTLS.',
  },
];

const BY_ID = new Map(PROTOCOLS.map((protocol) => [protocol.id, protocol]));

export function getProtocol(id: string | undefined): Protocol | undefined {
  return id ? BY_ID.get(id) : undefined;
}
