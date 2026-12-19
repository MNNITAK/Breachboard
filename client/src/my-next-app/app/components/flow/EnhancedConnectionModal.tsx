"use client";

import React, { useId, useState } from 'react';
import {
  AlertTriangle, Database, FileUp, Globe, KeyRound, Lock, Network, Search, ShieldAlert, ShieldCheck, Waypoints,
  type LucideIcon,
} from 'lucide-react';
import { EnhancedConnectionConfig, EnhancedConnectionType } from '../../types';
import { PROTOCOLS, PROTOCOL_GROUPS, getProtocol, type Protocol, type ProtocolGroup } from '../../catalog/protocols';
import { Modal } from '../ui/modal';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';
import { cn } from '../../utils/cn';

interface EnhancedConnectionModalProps {
  onClose: () => void;
  onSave: (config: EnhancedConnectionConfig) => void;
  /** The connection's saved configuration, if it has one. */
  initialConfig?: EnhancedConnectionConfig;
}

const ATTACK_VECTOR_KEYS = [
  'sql_injection',
  'idor',
  'path_traversal',
  'xss',
  'privilege_escalation',
] as const;

const ATTACK_VECTORS: { key: (typeof ATTACK_VECTOR_KEYS)[number]; name: string; description: string }[] = [
  { key: 'sql_injection', name: 'SQL injection', description: 'Malicious SQL executed through user input' },
  { key: 'idor', name: 'Insecure direct object reference', description: 'Objects reached by tampering with identifiers' },
  { key: 'path_traversal', name: 'Path traversal', description: 'Restricted file system paths reached via ../ sequences' },
  { key: 'xss', name: 'Cross-site scripting', description: 'Scripts injected into pages served to users' },
  { key: 'privilege_escalation', name: 'Privilege escalation', description: 'Users gaining permissions they should not have' },
];

const CONNECTION_TYPES: Record<EnhancedConnectionType, { label: string; icon: LucideIcon; hint: string; section: string }> = {
  database_query: {
    label: 'Database query',
    icon: Database,
    hint: 'Database operations, query safety and sensitive tables.',
    section: 'Database operations',
  },
  api_call: {
    label: 'API call',
    icon: Globe,
    hint: 'Endpoint, method, authorisation and the data it exposes.',
    section: 'API endpoint',
  },
  file_transfer: {
    label: 'File transfer',
    icon: FileUp,
    hint: 'Allowed file types, size limits and scanning.',
    section: 'File transfer',
  },
  authentication_flow: {
    label: 'Authentication flow',
    icon: KeyRound,
    hint: 'Password policy, multi-factor authentication and sessions.',
    section: 'Authentication flow',
  },
};

const DB_OPERATIONS = ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'CREATE', 'DROP', 'ALTER', 'GRANT'];
const RISKY_DB_OPERATIONS = new Set(['DELETE', 'DROP', 'ALTER', 'GRANT']);
const FILE_TYPES = ['images', 'documents', 'executables', 'scripts', 'archives'];
const RISKY_FILE_TYPES = new Set(['executables', 'scripts']);

const DEFAULT_CONFIG: EnhancedConnectionConfig = {
  connection_type: 'database_query',
  security_configuration: {
    encryption: { enabled: true, method: 'TLS 1.3' },
    authentication: { required: true, methods: ['username_password'] },
    access_control: { restrictions: [], policies: [] },
  },
  properties: {
    attack_vectors: {},
  },
};

const INPUT =
  'h-9 w-full rounded-lg border border-line-strong bg-surface-2 px-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-400/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/25';

/* ---------- small form building blocks ---------- */

function Section({
  icon: Icon,
  title,
  description,
  extra,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  extra?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section>
      <div className="mb-3 flex items-start gap-2.5">
        <Icon className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400" />
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-zinc-100">{title}</h3>
          {description && <p className="mt-0.5 text-[13px] text-zinc-500">{description}</p>}
        </div>
        {extra}
      </div>
      {children}
    </section>
  );
}

function Field({
  label,
  hint,
  htmlFor,
  children,
  className,
}: {
  label: string;
  hint?: React.ReactNode;
  htmlFor?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-medium text-zinc-300">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1.5 text-xs text-zinc-500">{hint}</p>}
    </div>
  );
}

/** A labelled on/off switch row. `danger` colours the "on" state red (used for weaknesses). */
function ToggleRow({
  label,
  description,
  checked,
  onChange,
  danger,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  danger?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
        <span className="block text-[13px] font-medium text-zinc-200">{label}</span>
        {description && <span className="mt-0.5 block text-xs text-zinc-500">{description}</span>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors',
          checked ? (danger ? 'bg-red-500' : 'bg-accent') : 'bg-white/[0.12] hover:bg-white/[0.18]'
        )}
      >
        <span
          className={cn(
            'inline-block h-4 w-4 rounded-full bg-white shadow transition-transform',
            checked ? 'translate-x-[18px]' : 'translate-x-0.5'
          )}
        />
      </button>
    </div>
  );
}

/** Multi-select as toggle chips; risky options turn red when selected. */
function ChipGroup({
  options,
  selected,
  onToggle,
  risky,
  label,
  mono,
}: {
  options: string[];
  selected: string[];
  onToggle: (option: string, on: boolean) => void;
  risky: Set<string>;
  label: string;
  mono?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((option) => {
        const on = selected.includes(option);
        const isRisky = risky.has(option);
        return (
          <button
            key={option}
            type="button"
            aria-pressed={on}
            onClick={() => onToggle(option, !on)}
            className={cn(
              'h-7 rounded-md border px-2.5 text-xs font-medium capitalize transition-colors',
              mono && 'font-mono normal-case',
              on
                ? isRisky
                  ? 'border-red-400/40 bg-red-500/12 text-red-200'
                  : 'border-indigo-400/50 bg-accent-soft text-indigo-200'
                : 'border-line-strong bg-surface-2 text-zinc-400 hover:bg-surface-3 hover:text-zinc-100'
            )}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}

/** Protocols grouped in display order, keeping only those matching the filter (plus the selected one). */
function groupProtocols(query: string, selectedId: string | undefined): [ProtocolGroup, Protocol[]][] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (p: Protocol) => {
    if (p.id === selectedId || terms.length === 0) return true;
    const haystack = `${p.id} ${p.label} ${p.group} ${p.defaultPort ?? ''} ${p.transport}`.toLowerCase();
    return terms.every((term) => haystack.includes(term));
  };
  return PROTOCOL_GROUPS.map(
    (group): [ProtocolGroup, Protocol[]] => [group, PROTOCOLS.filter((p) => p.group === group && matches(p))]
  ).filter(([, items]) => items.length > 0);
}

function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('rounded-xl border border-line bg-surface-2 px-4', className)}>{children}</div>;
}

/**
 * Mount this only while a connection is being edited, keyed by the connection
 * id. All form state is initialised from `initialConfig` once, on mount, so
 * each connection opens with its own saved values and nothing leaks between
 * connections.
 */
const EnhancedConnectionModal: React.FC<EnhancedConnectionModalProps> = ({
  onClose,
  onSave,
  initialConfig,
}) => {
  const saved = initialConfig;
  const savedEndpoint = saved?.api_endpoints?.public?.[0];
  const fieldId = useId();

  const [config, setConfig] = useState<EnhancedConnectionConfig>(saved ?? DEFAULT_CONFIG);
  const [protocolQuery, setProtocolQuery] = useState('');

  // Database operations state
  const [dbOperations, setDbOperations] = useState<string[]>(
    saved?.database_operations?.allowed_operations ?? ['SELECT']
  );
  const [sensitiveData, setSensitiveData] = useState(
    (saved?.database_operations?.sensitive_data ?? []).join(', ')
  );
  const [queryExamples, setQueryExamples] = useState(
    (saved?.database_operations?.query_examples ?? []).join('\n')
  );
  const [parameterizedQueries, setParameterizedQueries] = useState(
    saved?.database_operations?.parameterized_queries ?? true
  );

  // API endpoints state
  const [apiEndpoint, setApiEndpoint] = useState({
    path: savedEndpoint?.path ?? '',
    method: savedEndpoint?.method ?? 'GET',
    auth: savedEndpoint?.authorization_checks ?? true,
    data: (savedEndpoint?.data_returned ?? []).join(', '),
  });

  // File transfer state
  const [fileTypes, setFileTypes] = useState<string[]>(
    saved?.file_transfer_details?.file_types ?? ['images']
  );
  const [maxSize, setMaxSize] = useState(saved?.file_transfer_details?.max_size_mb ?? 10);
  const [antivirusScan, setAntivirusScan] = useState(
    saved?.file_transfer_details?.antivirus_scanning ?? true
  );
  const [pathRestrictions, setPathRestrictions] = useState(
    saved?.file_transfer_details?.path_restrictions ?? true
  );

  // Auth flow state
  const [passwordMinLength, setPasswordMinLength] = useState(
    saved?.auth_flow_config?.password_policy.min_length ?? 8
  );
  const [mfaEnabled, setMfaEnabled] = useState(saved?.auth_flow_config?.multi_factor.enabled ?? false);
  const [sessionTimeout, setSessionTimeout] = useState(
    saved?.auth_flow_config?.session_management.session_timeout ?? '30min'
  );

  // Attack vectors state
  const [attackVectors, setAttackVectors] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(
      ATTACK_VECTOR_KEYS.map((key) => [key, saved?.properties?.attack_vectors?.[key]?.vulnerable ?? false])
    )
  );

  const handleSave = () => {
    // Start from the shared settings only, so details for a connection type the
    // user switched away from are not carried along.
    const finalConfig: EnhancedConnectionConfig = {
      connection_type: config.connection_type,
      ...(config.protocol ? { protocol: config.protocol } : {}),
      security_configuration: config.security_configuration,
      properties: {
        attack_vectors: Object.fromEntries(
          Object.entries(attackVectors)
            .filter(([, vulnerable]) => vulnerable)
            .map(([key]) => [key, { vulnerable: true }])
        ),
      },
    };

    // Add type-specific configurations
    if (config.connection_type === 'database_query') {
      finalConfig.database_operations = {
        allowed_operations: dbOperations,
        sensitive_data: sensitiveData.split(',').map(s => s.trim()).filter(Boolean),
        parameterized_queries: parameterizedQueries,
        query_examples: queryExamples.split('\n').map(q => q.trim()).filter(Boolean)
      };
    } else if (config.connection_type === 'api_call') {
      finalConfig.api_endpoints = {
        public: [{
          path: apiEndpoint.path,
          method: apiEndpoint.method,
          requires_privilege: 'none',
          authorization_checks: apiEndpoint.auth,
          data_returned: apiEndpoint.data.split(',').map(s => s.trim()).filter(Boolean)
        }]
      };
    } else if (config.connection_type === 'file_transfer') {
      finalConfig.file_transfer_details = {
        file_types: fileTypes,
        max_size_mb: maxSize,
        antivirus_scanning: antivirusScan,
        path_restrictions: pathRestrictions
      };
    } else if (config.connection_type === 'authentication_flow') {
      finalConfig.auth_flow_config = {
        password_policy: {
          min_length: passwordMinLength,
          complexity_required: true
        },
        multi_factor: {
          enabled: mfaEnabled,
          methods: mfaEnabled ? ['totp'] : []
        },
        session_management: {
          session_timeout: sessionTimeout,
          concurrent_sessions: 3
        }
      };
    }

    onSave(finalConfig);
    onClose();
  };

  const security = config.security_configuration;
  const setEncryption = (patch: Partial<EnhancedConnectionConfig['security_configuration']['encryption']>) =>
    setConfig(prev => ({
      ...prev,
      security_configuration: {
        ...prev.security_configuration,
        encryption: { ...prev.security_configuration.encryption, ...patch },
      },
    }));
  const setAuthRequired = (required: boolean) =>
    setConfig(prev => ({
      ...prev,
      security_configuration: {
        ...prev.security_configuration,
        authentication: { ...prev.security_configuration.authentication, required },
      },
    }));

  /** Choose a protocol; protocols that always encrypt switch the encryption toggle on (it stays editable). */
  const chooseProtocol = (id: string) => {
    const next = getProtocol(id);
    setConfig(prev => {
      const encryption = prev.security_configuration.encryption;
      return {
        ...prev,
        protocol: next?.id,
        security_configuration: next?.encrypted
          ? {
              ...prev.security_configuration,
              encryption: {
                enabled: true,
                method: encryption.method && encryption.method !== 'none' ? encryption.method : 'TLS 1.3',
              },
            }
          : prev.security_configuration,
      };
    });
  };

  const protocol = getProtocol(config.protocol);
  const secureAlternative = protocol && !protocol.encrypted ? getProtocol(protocol.secureAlternative) : undefined;
  const protocolGroups = groupProtocols(protocolQuery, protocol?.id);
  const protocolMatchCount = protocolGroups.reduce((sum, [, items]) => sum + items.length, 0);

  const typeInfo = CONNECTION_TYPES[config.connection_type] ?? CONNECTION_TYPES.database_query;
  const vulnerableCount = Object.values(attackVectors).filter(Boolean).length;
  const ids = {
    type: `${fieldId}-type`,
    protocolFilter: `${fieldId}-protocol-filter`,
    protocol: `${fieldId}-protocol`,
    protocolDetails: `${fieldId}-protocol-details`,
    method: `${fieldId}-enc`,
    tables: `${fieldId}-tables`,
    queries: `${fieldId}-queries`,
    path: `${fieldId}-path`,
    httpMethod: `${fieldId}-http`,
    data: `${fieldId}-data`,
    size: `${fieldId}-size`,
    pwLen: `${fieldId}-pwlen`,
    session: `${fieldId}-session`,
  };

  return (
    <Modal
      onClose={onClose}
      ariaLabel="Connection configuration"
      icon={Waypoints}
      tone="accent"
      size="md"
      title="Connection Configuration"
      description="Security settings the analysis uses for this connection"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSave}>
            Save Configuration
          </Button>
        </>
      }
    >
      <div className="space-y-7">
        {/* Type */}
        <Section icon={typeInfo.icon} title="Connection type" description={typeInfo.hint}>
          <select
            id={ids.type}
            aria-label="Connection type"
            value={config.connection_type}
            onChange={(e) => setConfig(prev => ({
              ...prev,
              connection_type: e.target.value as EnhancedConnectionType
            }))}
            className={INPUT}
          >
            <option value="database_query">Database query</option>
            <option value="api_call">API call</option>
            <option value="file_transfer">File transfer</option>
            <option value="authentication_flow">Authentication flow</option>
          </select>
        </Section>

        {/* Protocol */}
        <Section
          icon={Network}
          title="Protocol"
          description="What actually travels on this connection, from the web to industrial control systems."
        >
          <div className="space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                id={ids.protocolFilter}
                type="search"
                aria-label="Filter protocols"
                aria-controls={ids.protocol}
                value={protocolQuery}
                onChange={(e) => setProtocolQuery(e.target.value)}
                placeholder={`Filter ${PROTOCOLS.length} protocols by name, group or port`}
                className={cn(INPUT, 'pl-9')}
              />
            </div>
            <select
              id={ids.protocol}
              aria-label="Protocol"
              aria-describedby={protocol ? ids.protocolDetails : undefined}
              value={protocol?.id ?? ''}
              onChange={(e) => chooseProtocol(e.target.value)}
              className={INPUT}
            >
              <option value="">
                {protocolQuery && protocolMatchCount === 0 ? 'No protocols match the filter' : 'Not specified'}
              </option>
              {protocolGroups.map(([group, items]) => (
                <optgroup key={group} label={group}>
                  {items.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                      {p.defaultPort ? ` (${p.defaultPort})` : ''}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            {protocolQuery && (
              <p className="text-xs text-zinc-500" aria-live="polite">
                <span className="tabular-nums">{protocolMatchCount}</span>{' '}
                {protocolMatchCount === 1 ? 'protocol matches' : 'protocols match'} the filter.
              </p>
            )}
          </div>

          {protocol && (
            <div id={ids.protocolDetails} className="mt-3 space-y-3 rounded-xl border border-line bg-surface-2 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[13px] font-medium text-zinc-100">{protocol.label}</span>
                <Badge tone={protocol.encrypted ? 'success' : 'warning'}>
                  {protocol.encrypted ? 'Encrypted' : 'Plaintext'}
                </Badge>
              </div>
              <dl className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
                {[
                  ['Layer', protocol.layer],
                  ['Transport', protocol.transport],
                  ['Default port', protocol.defaultPort],
                  ['Group', protocol.group],
                ]
                  .filter((entry): entry is [string, string] => Boolean(entry[1]))
                  .map(([term, value]) => (
                    <div key={term} className="flex gap-1.5">
                      <dt className="text-zinc-500">{term}</dt>
                      <dd className="font-mono text-zinc-300">{value}</dd>
                    </div>
                  ))}
              </dl>
              <p className="text-[13px] leading-relaxed text-zinc-400">{protocol.description}</p>
              {secureAlternative && (
                <div className="flex flex-col gap-3 rounded-lg border border-amber-400/25 bg-amber-500/[0.07] px-3.5 py-3 text-[13px] text-amber-200 sm:flex-row sm:items-center">
                  <AlertTriangle className="hidden h-4 w-4 shrink-0 sm:block" />
                  <p className="min-w-0 flex-1">
                    This protocol sends traffic unencrypted. Switch to its encrypted equivalent.
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="max-w-full"
                    title={`Use ${secureAlternative.label}`}
                    onClick={() => chooseProtocol(secureAlternative.id)}
                  >
                    <Lock className="h-3.5 w-3.5" />
                    <span className="truncate">Use {secureAlternative.label}</span>
                  </Button>
                </div>
              )}
            </div>
          )}
        </Section>

        {/* Security */}
        <Section icon={Lock} title="Transport and access" description="Applies to every connection type.">
          <Card className="divide-y divide-line">
            <ToggleRow
              label="Encrypt traffic"
              description={
                protocol?.encrypted
                  ? `${protocol.label} always encrypts, so this is on by default.`
                  : 'Protect data in transit on this connection.'
              }
              checked={security.encryption.enabled}
              onChange={(enabled) => setEncryption({ enabled })}
            />
            {security.encryption.enabled && (
              <div className="py-3">
                <Field label="Encryption method" htmlFor={ids.method}>
                  <select
                    id={ids.method}
                    value={security.encryption.method}
                    onChange={(e) => setEncryption({ method: e.target.value })}
                    className={INPUT}
                  >
                    <option value="TLS 1.3">TLS 1.3 (recommended)</option>
                    <option value="TLS 1.2">TLS 1.2</option>
                    <option value="AES-256">AES-256</option>
                    <option value="none">None (insecure)</option>
                  </select>
                </Field>
              </div>
            )}
            <ToggleRow
              label="Require authentication"
              description="Callers must authenticate before using this connection."
              checked={security.authentication.required}
              onChange={setAuthRequired}
            />
          </Card>
        </Section>

        {/* Type-specific */}
        <Section icon={typeInfo.icon} title={typeInfo.section}>
          {config.connection_type === 'database_query' && (
            <div className="space-y-4">
              <Field
                label="Allowed operations"
                hint={<>Operations shown in red when selected widen what a compromised caller can do.</>}
              >
                <ChipGroup
                  label="Allowed operations"
                  options={DB_OPERATIONS}
                  selected={dbOperations}
                  risky={RISKY_DB_OPERATIONS}
                  mono
                  onToggle={(op, on) =>
                    setDbOperations(prev => (on ? [...prev, op] : prev.filter(o => o !== op)))
                  }
                />
              </Field>
              <Field label="Sensitive tables" htmlFor={ids.tables} hint="Comma-separated table names that hold sensitive data.">
                <input
                  id={ids.tables}
                  type="text"
                  value={sensitiveData}
                  onChange={(e) => setSensitiveData(e.target.value)}
                  placeholder="users, payments, personal_info"
                  className={INPUT}
                />
              </Field>
              <Card>
                <ToggleRow
                  label="Parameterised queries"
                  description="Recommended. Keeps user input out of the SQL text."
                  checked={parameterizedQueries}
                  onChange={setParameterizedQueries}
                />
              </Card>
              <Field label="Example queries" htmlFor={ids.queries} hint="One query per line. Use ? for parameters.">
                <textarea
                  id={ids.queries}
                  value={queryExamples}
                  onChange={(e) => setQueryExamples(e.target.value)}
                  rows={3}
                  placeholder={'SELECT * FROM users WHERE id = ?\nINSERT INTO logs (user_id, action) VALUES (?, ?)'}
                  className={cn(INPUT, 'h-auto resize-y py-2 font-mono text-[13px]')}
                />
              </Field>
            </div>
          )}

          {config.connection_type === 'api_call' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_8rem]">
                <Field label="Endpoint path" htmlFor={ids.path}>
                  <input
                    id={ids.path}
                    type="text"
                    value={apiEndpoint.path}
                    onChange={(e) => setApiEndpoint(prev => ({ ...prev, path: e.target.value }))}
                    placeholder="/api/users/{id}"
                    className={cn(INPUT, 'font-mono text-[13px]')}
                  />
                </Field>
                <Field label="Method" htmlFor={ids.httpMethod}>
                  <select
                    id={ids.httpMethod}
                    value={apiEndpoint.method}
                    onChange={(e) => setApiEndpoint(prev => ({ ...prev, method: e.target.value }))}
                    className={INPUT}
                  >
                    <option value="GET">GET</option>
                    <option value="POST">POST</option>
                    <option value="PUT">PUT</option>
                    <option value="DELETE">DELETE</option>
                    <option value="PATCH">PATCH</option>
                  </select>
                </Field>
              </div>
              <Field label="Data returned" htmlFor={ids.data} hint="Comma-separated sensitive fields this endpoint returns.">
                <input
                  id={ids.data}
                  type="text"
                  value={apiEndpoint.data}
                  onChange={(e) => setApiEndpoint(prev => ({ ...prev, data: e.target.value }))}
                  placeholder="email, phone, ssn"
                  className={INPUT}
                />
              </Field>
              <Card>
                <ToggleRow
                  label="Authorisation checks"
                  description="The endpoint verifies the caller may access the requested object."
                  checked={apiEndpoint.auth}
                  onChange={(auth) => setApiEndpoint(prev => ({ ...prev, auth }))}
                />
              </Card>
            </div>
          )}

          {config.connection_type === 'file_transfer' && (
            <div className="space-y-4">
              <Field
                label="Allowed file types"
                hint={
                  <span className="inline-flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                    Executables and scripts are high-risk file types.
                  </span>
                }
              >
                <ChipGroup
                  label="Allowed file types"
                  options={FILE_TYPES}
                  selected={fileTypes}
                  risky={RISKY_FILE_TYPES}
                  onToggle={(type, on) =>
                    setFileTypes(prev => (on ? [...prev, type] : prev.filter(t => t !== type)))
                  }
                />
              </Field>
              <Field label="Max file size (MB)" htmlFor={ids.size}>
                <input
                  id={ids.size}
                  type="number"
                  value={maxSize}
                  onChange={(e) => setMaxSize(parseInt(e.target.value) || 10)}
                  min="1"
                  max="1000"
                  className={cn(INPUT, 'w-32 tabular-nums')}
                />
              </Field>
              <Card className="divide-y divide-line">
                <ToggleRow
                  label="Antivirus scanning"
                  description="Recommended. Scan uploaded files before storing them."
                  checked={antivirusScan}
                  onChange={setAntivirusScan}
                />
                <ToggleRow
                  label="Path restrictions"
                  description="Recommended. Keep transfers inside an allowed directory."
                  checked={pathRestrictions}
                  onChange={setPathRestrictions}
                />
              </Card>
            </div>
          )}

          {config.connection_type === 'authentication_flow' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Minimum password length" htmlFor={ids.pwLen} hint="Recommended: 12 or more characters.">
                  <input
                    id={ids.pwLen}
                    type="number"
                    value={passwordMinLength}
                    onChange={(e) => setPasswordMinLength(parseInt(e.target.value) || 8)}
                    min="4"
                    max="128"
                    className={cn(INPUT, 'tabular-nums')}
                  />
                </Field>
                <Field label="Session timeout" htmlFor={ids.session}>
                  <select
                    id={ids.session}
                    value={sessionTimeout}
                    onChange={(e) => setSessionTimeout(e.target.value)}
                    className={INPUT}
                  >
                    <option value="15min">15 minutes</option>
                    <option value="30min">30 minutes</option>
                    <option value="1hour">1 hour</option>
                    <option value="4hours">4 hours</option>
                    <option value="none">No timeout (insecure)</option>
                  </select>
                </Field>
              </div>
              <Card>
                <ToggleRow
                  label="Multi-factor authentication"
                  description={
                    mfaEnabled
                      ? 'Enabled. MFA greatly reduces the risk of account takeover.'
                      : 'Recommended. Require a second factor at sign-in.'
                  }
                  checked={mfaEnabled}
                  onChange={setMfaEnabled}
                />
              </Card>
            </div>
          )}
        </Section>

        {/* Known weaknesses */}
        <Section
          icon={vulnerableCount > 0 ? ShieldAlert : ShieldCheck}
          title="Known weaknesses"
          description="Mark what this connection is vulnerable to so the analysis can account for it."
          extra={
            vulnerableCount > 0 ? (
              <Badge tone="danger" className="tabular-nums">
                {vulnerableCount} marked
              </Badge>
            ) : undefined
          }
        >
          <Card className="divide-y divide-line">
            {ATTACK_VECTORS.map(({ key, name, description }) => (
              <ToggleRow
                key={key}
                danger
                label={name}
                description={description}
                checked={Boolean(attackVectors[key])}
                onChange={(on) => setAttackVectors(prev => ({ ...prev, [key]: on }))}
              />
            ))}
          </Card>
        </Section>
      </div>
    </Modal>
  );
};

export default EnhancedConnectionModal;
