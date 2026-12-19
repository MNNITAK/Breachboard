/**
 * How components look: an icon per component type and one colour per category.
 * Used by the canvas nodes, the component library and the properties panel.
 */

import {
  Activity, AppWindow, Archive, ArrowLeftRight, Blocks, Bot, Boxes, Brain, Bug, Building2, Cloud, CloudCog,
  Container, Cpu, CreditCard, Database, DatabaseZap, FileKey2, Fingerprint, FolderArchive, Gauge, GitBranch,
  Globe, HardDrive, Eye, Hammer, MessagesSquare, Users, Factory, Sparkles, Earth, KeyRound, Laptop, Layers, Lock, Mail, MonitorCog, Monitor, Network, Plug, Radar, Router,
  ScanSearch, Server, ServerCog, Share2, Shield, ShieldAlert, ShieldCheck, ShieldEllipsis, Smartphone, Split,
  Siren, SquareStack, Warehouse, Wifi, Workflow, Zap, type LucideIcon,
} from 'lucide-react';
import { CATALOG_ICONS } from '../catalog';
import { TAXONOMY } from '../catalog/taxonomy';

const TYPE_ICONS: Record<string, LucideIcon> = {
  // compute
  api_gateway: Split,
  application_server: ServerCog,
  cloud_function: Zap,
  serverless_function: Zap,
  microservice: Boxes,
  virtual_machine: MonitorCog,
  web_server: Server,
  // network
  cdn: Globe,
  cdn_provider: Globe,
  load_balancer: Share2,
  nat_gateway: ArrowLeftRight,
  proxy_server: Network,
  remote_access_portal: AppWindow,
  router: Router,
  switch: Network,
  wireless_access_point: Wifi,
  // security
  authentication_service: Fingerprint,
  bastion_host: Building2,
  certificate_authority: FileKey2,
  dlp_system: ShieldEllipsis,
  encryption_gateway: Lock,
  endpoint_protection: ShieldCheck,
  firewall: Shield,
  identity_provider: Fingerprint,
  ids_ips: Radar,
  mobile_device_management: Smartphone,
  penetration_testing: Bug,
  privileged_access_management: KeyRound,
  secrets_manager: KeyRound,
  siem: Siren,
  vpn_gateway: Lock,
  vulnerability_scanner: ScanSearch,
  waf: ShieldAlert,
  // data
  cache_server: DatabaseZap,
  data_warehouse: Warehouse,
  database: Database,
  managed_database: Database,
  file_storage: HardDrive,
  object_storage: Archive,
  // infrastructure
  auto_scaling_group: SquareStack,
  backup_server: FolderArchive,
  backup_system: FolderArchive,
  blockchain_node: Blocks,
  cicd_server: GitBranch,
  cloud_storage_gateway: CloudCog,
  container_registry: Container,
  dns_server: Globe,
  dns_provider: Globe,
  email_server: Mail,
  kubernetes_cluster: Container,
  message_queue: Workflow,
  queue_service: Workflow,
  ml_pipeline: Brain,
  monitoring_server: Gauge,
  // external
  cloud_provider: Cloud,
  payment_gateway: CreditCard,
  saas_application: AppWindow,
  third_party_api: Plug,
  // endpoints
  admin_workstation: MonitorCog,
  iot_device: Cpu,
  mobile_device: Smartphone,
  user_device: Laptop,
  user_workstation: Monitor,
};

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  clients: Users,
  edge: Earth,
  identity: Fingerprint,
  messaging: MessagesSquare,
  ai: Sparkles,
  observability: Eye,
  devops: Hammer,
  industrial: Factory,
  compute: Cpu,
  network: Network,
  security: Shield,
  data: Database,
  infrastructure: Layers,
  external: Cloud,
  cloud: Cloud,
  endpoint: Laptop,
  user_access: Fingerprint,
  specialized: Bot,
  monitoring: Activity,
};

export interface CategoryColor {
  /** Solid colour for icons, accents and the minimap */
  hex: string;
  /** Tailwind classes for an icon tile */
  tile: string;
  text: string;
}

const CATEGORY_COLORS: Record<string, CategoryColor> = {
  compute: { hex: '#60a5fa', tile: 'bg-blue-500/12 ring-blue-400/25', text: 'text-blue-300' },
  network: { hex: '#34d399', tile: 'bg-emerald-500/12 ring-emerald-400/25', text: 'text-emerald-300' },
  security: { hex: '#f87171', tile: 'bg-red-500/12 ring-red-400/25', text: 'text-red-300' },
  data: { hex: '#fbbf24', tile: 'bg-amber-500/12 ring-amber-400/25', text: 'text-amber-300' },
  infrastructure: { hex: '#a78bfa', tile: 'bg-violet-500/12 ring-violet-400/25', text: 'text-violet-300' },
  external: { hex: '#2dd4bf', tile: 'bg-teal-500/12 ring-teal-400/25', text: 'text-teal-300' },
  cloud: { hex: '#38bdf8', tile: 'bg-sky-500/12 ring-sky-400/25', text: 'text-sky-300' },
  endpoint: { hex: '#f472b6', tile: 'bg-pink-500/12 ring-pink-400/25', text: 'text-pink-300' },
  user_access: { hex: '#c084fc', tile: 'bg-purple-500/12 ring-purple-400/25', text: 'text-purple-300' },
  specialized: { hex: '#fb923c', tile: 'bg-orange-500/12 ring-orange-400/25', text: 'text-orange-300' },
  clients: { hex: '#f472b6', tile: 'bg-pink-500/12 ring-pink-400/25', text: 'text-pink-300' },
  edge: { hex: '#38bdf8', tile: 'bg-sky-500/12 ring-sky-400/25', text: 'text-sky-300' },
  identity: { hex: '#c084fc', tile: 'bg-purple-500/12 ring-purple-400/25', text: 'text-purple-300' },
  messaging: { hex: '#22d3ee', tile: 'bg-cyan-500/12 ring-cyan-400/25', text: 'text-cyan-300' },
  ai: { hex: '#e879f9', tile: 'bg-fuchsia-500/12 ring-fuchsia-400/25', text: 'text-fuchsia-300' },
  observability: { hex: '#a3e635', tile: 'bg-lime-500/12 ring-lime-400/25', text: 'text-lime-300' },
  devops: { hex: '#a78bfa', tile: 'bg-violet-500/12 ring-violet-400/25', text: 'text-violet-300' },
  industrial: { hex: '#fb923c', tile: 'bg-orange-500/12 ring-orange-400/25', text: 'text-orange-300' },
};

const FALLBACK_COLOR: CategoryColor = { hex: '#a1a1aa', tile: 'bg-white/[0.06] ring-white/10', text: 'text-zinc-300' };

export function componentIcon(type: string | undefined, category?: string): LucideIcon {
  return (type && (TYPE_ICONS[type] || CATALOG_ICONS[type])) || (category && CATEGORY_ICONS[category]) || Server;
}

export function categoryIcon(category: string): LucideIcon {
  return CATEGORY_ICONS[category] || Layers;
}

export function categoryColor(category: string | undefined): CategoryColor {
  return (category && CATEGORY_COLORS[category]) || FALLBACK_COLOR;
}

/** "user_access" -> "User access" */
export function humanize(value: string): string {
  const text = value.replace(/[_-]+/g, ' ').trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "api_gateway" -> "API Gateway", keeping common acronyms upper case. */
const ACRONYMS = new Set(['api', 'cdn', 'dns', 'waf', 'vpn', 'siem', 'dlp', 'ids', 'ips', 'iot', 'ml', 'nat', 'cicd', 'saas', 'db']);
export function typeLabel(type: string): string {
  const catalogLabel = TAXONOMY[type]?.label;
  if (catalogLabel) return catalogLabel;
  return type
    .split('_')
    .map((word) => (ACRONYMS.has(word) ? (word === 'cicd' ? 'CI/CD' : word === 'saas' ? 'SaaS' : word.toUpperCase()) : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(' ')
    .replace('IDS IPS', 'IDS/IPS');
}
