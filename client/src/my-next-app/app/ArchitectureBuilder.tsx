/**
 * Architecture Builder Application
 * Main component that brings together the sidebar, canvas, and controls
 */

'use client';
import React, { useState, useCallback, useMemo, useSyncExternalStore } from 'react';
import { Node, Edge } from 'reactflow';
import { ComponentSidebar } from './components/flow/ComponentSidebar';
import { FlowCanvasWrapper } from './components/flow/FlowCanvas';
import { AttackSimulationModal } from './components/AttackSimulationModal';
import { AccountMenu } from './components/auth/AccountMenu';
import { ComparisonView } from './components/ComparisonView';
import { ArchitectureVersioning, ArchitectureVersion } from './components/ArchitectureVersioning';
import { HealingModal, HealingResult } from './components/healing/HealingModal';
import { HealingComparisonView } from './components/healing/HealingComparisonView';
import { AISuggestionModal, GeneratedArchitecture } from './components/ai-suggestion/AISuggestionModal';
import { TemplateGalleryModal } from './components/templates/TemplateGalleryModal';
import { SecurityDashboard } from './components/SecurityDashboard';
import DatabaseTestPanel from './components/DatabaseTestPanel';
import EnhancedConnectionModal from './components/flow/EnhancedConnectionModal';
import { ArchitectureTemplate } from './utils/architectureTemplates';
import { Button } from './components/ui/button';
import { Modal } from './components/ui/modal';
import {
  BookOpen, Bug, CheckCircle2, ChevronRight, Crosshair, Download, FolderOpen, History, LayoutTemplate,
  Loader2, MousePointerClick, Pencil, RotateCcw, Save, Settings2, ShieldCheck, ShieldHalf, ShieldPlus,
  Sparkles, Trash2, TriangleAlert, type LucideIcon,
} from 'lucide-react';
import { categoryColor, componentIcon, humanize, typeLabel } from './utils/componentVisuals';
import { ConfirmDialog, NoticeStack, useNotices } from './components/ui/notice';
import {
  CustomNodeData,
  CustomEdgeData,
  ArchitectureMetadata,
  EnhancedConnectionConfig,
} from './types';
import { ConfiguredAttack, SuggestedArchitecture } from './types/attack';
import { useArchitectureStorage } from './utils/architectureStorage';
import VMAttackModal from './components/VMAttackModal';
import { agentService } from './utils/agentService';
import { getComponentByType } from './utils/componentRegistry';
import { backendArchitectureToFlow, flowToArchitecture } from './utils/architectureConversion';
import { isZoneNode, zonesFirst } from './utils/zones';
import { getProtocol } from './catalog/protocols';
import { errorMessage } from './config/api';
import CaseStudyAnalysisModal from './components/case-study/CaseStudyAnalysisModal';

const subscribeToNothing = () => () => {};

type FlowNode = Node<CustomNodeData>;
type FlowEdge = Edge<CustomEdgeData>;

/**
 * Main application toolbar
 */
interface ToolbarProps {
  onSave: () => void;
  onLoad: () => void;
  onExport: () => void;
  onClear: () => void;
  onAttackSimulation: () => void;
  onHeal: () => void;
  onAISuggestion: () => void;
  onTemplates: () => void;
  onVersionHistory: () => void;
  onSecurityDashboard: () => void;
  onVMAttack: () => void;
  onCaseStudyAnalysis: () => void;
  hasNodes: boolean;
  architectureName: string;
  onArchitectureNameChange: (name: string) => void;
}

// Labels give way to icons (with tooltips) as the window narrows, least-used first.
const COLLAPSE_CLASSES = {
  never: '',
  xl: 'sr-only xl:not-sr-only',
  '2xl': 'sr-only 2xl:not-sr-only',
  wide: 'sr-only min-[1880px]:not-sr-only',
} as const;

/** One toolbar action: icon always, label hidden on narrow screens (still read by screen readers). */
const ToolbarButton: React.FC<{
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  variant?: 'ghost' | 'secondary' | 'primary';
  iconClassName?: string;
  collapse?: 'xl' | '2xl' | 'wide' | 'never';
  hint?: string;
}> = ({ icon: Icon, label, onClick, disabled, variant = 'ghost', iconClassName, collapse = '2xl', hint }) => (
  <Button
    variant={variant}
    size="sm"
    onClick={onClick}
    disabled={disabled}
    title={hint ?? label}
    className={variant === 'ghost' ? 'text-zinc-300' : undefined}
  >
    <Icon className={`h-4 w-4 ${iconClassName ?? ''}`} />
    <span className={COLLAPSE_CLASSES[collapse]}>
      {label}
    </span>
  </Button>
);

const ToolbarDivider = () => <div className="mx-1 h-5 w-px bg-line-strong" aria-hidden />;

const Toolbar: React.FC<ToolbarProps> = ({
  onSave,
  onLoad,
  onExport,
  onClear,
  onAttackSimulation,
  onHeal,
  onAISuggestion,
  onTemplates,
  onVersionHistory,
  onSecurityDashboard,
  onVMAttack,
  onCaseStudyAnalysis,
  hasNodes,
  architectureName,
  onArchitectureNameChange
}) => {
  const needsNodes = hasNodes ? undefined : 'Add components to the canvas first';
  return (
    <header className="relative z-20 flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface px-3">
      {/* Brand */}
      <div className="flex shrink-0 items-center gap-2.5 pl-1 pr-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent shadow-[0_0_0_1px_rgb(255_255_255/0.12)_inset]">
          <ShieldHalf className="h-[18px] w-[18px] text-white" strokeWidth={2.25} />
        </div>
        <div className="hidden leading-tight lg:block">
          <div className="text-[14px] font-semibold tracking-tight text-zinc-50">InsightX</div>
          <div className="text-[11px] text-zinc-500">Security architecture studio</div>
        </div>
      </div>

      <ToolbarDivider />

      {/* Architecture name */}
      <label className="group flex min-w-0 items-center gap-2 rounded-md px-2 py-1 transition-colors focus-within:bg-surface-2 hover:bg-surface-2">
        <Pencil className="h-3.5 w-3.5 shrink-0 text-zinc-500 group-hover:text-zinc-300" />
        <input
          type="text"
          value={architectureName}
          onChange={(e) => onArchitectureNameChange(e.target.value)}
          placeholder="Untitled architecture"
          aria-label="Architecture name"
          className="w-44 min-w-0 bg-transparent text-[13px] font-medium text-zinc-100 placeholder:text-zinc-500 focus:outline-none xl:w-56"
        />
      </label>

      <div className="ml-auto flex items-center gap-0.5">
        <ToolbarButton icon={FolderOpen} label="Load" collapse="wide" onClick={onLoad} />
        <ToolbarButton icon={Save} label="Save" collapse="wide" onClick={onSave} disabled={!hasNodes} hint={needsNodes ?? 'Save'} />
        <ToolbarButton icon={Download} label="Export" collapse="wide" onClick={onExport} disabled={!hasNodes} hint={needsNodes ?? 'Export as JSON'} />
        <ToolbarButton icon={History} label="Versions" collapse="wide" onClick={onVersionHistory} />

        <ToolbarDivider />

        <ToolbarButton icon={LayoutTemplate} label="Templates" onClick={onTemplates} collapse="xl" />
        <ToolbarButton icon={Sparkles} label="Quick Start" onClick={onAISuggestion} collapse="xl" iconClassName="text-indigo-300" />

        <ToolbarDivider />

        <ToolbarButton icon={Crosshair} label="Cyber Attacks" onClick={onAttackSimulation} iconClassName="text-red-300" />
        <ToolbarButton icon={Bug} label="VM Attack Sim" onClick={onVMAttack} disabled={!hasNodes} hint={needsNodes} iconClassName="text-orange-300" />
        <ToolbarButton icon={BookOpen} label="Case Studies" onClick={onCaseStudyAnalysis} disabled={!hasNodes} hint={needsNodes} iconClassName="text-sky-300" />

        <ToolbarDivider />

        <ToolbarButton icon={Trash2} label="Clear" collapse="wide" onClick={onClear} disabled={!hasNodes} hint={needsNodes ?? 'Clear the canvas'} />
      </div>

      <div className="flex items-center gap-2 pl-1">
        <ToolbarButton
          icon={ShieldPlus}
          label="Heal Architecture"
          variant="secondary"
          onClick={onHeal}
          disabled={!hasNodes}
          hint={needsNodes ?? 'Propose a hardened version of this architecture'}
          iconClassName="text-emerald-300"
          collapse="xl"
        />
        <ToolbarButton
          icon={ShieldCheck}
          label="Security Analysis"
          variant="primary"
          onClick={onSecurityDashboard}
          disabled={!hasNodes}
          hint={needsNodes ?? 'Run OWASP, STRIDE and MITRE analysis'}
          collapse="never"
        />
        <AccountMenu />
      </div>
    </header>
  );
};

/**
 * Property field component for rendering different input types
 */
type PropertyValue = unknown;
/** A field spec from the registry: "Boolean" | "Integer" | "String" | options[] | nested object. */
type PropertySpec = unknown;

interface PropertyFieldProps {
  label: string;
  value: PropertyValue;
  type: PropertySpec;
  onChange: (value: PropertyValue) => void;
}

const inputClass =
  'h-8 w-full rounded-md border border-line-strong bg-surface-2 px-2.5 text-[13px] text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-400/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/25';
const fieldLabelClass = 'mb-1 block text-[12px] font-medium text-zinc-400';

const asText = (value: PropertyValue): string =>
  typeof value === 'string' || typeof value === 'number' ? String(value) : '';

const PropertyField: React.FC<PropertyFieldProps> = ({ label, value, type, onChange }) => {
  if (typeof type === 'string') {
    if (type === 'Boolean') {
      const checked = Boolean(value);
      return (
        <label className="flex cursor-pointer items-center justify-between gap-3 py-0.5">
          <span className="text-[13px] text-zinc-300">{label}</span>
          <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
          <span
            aria-hidden
            className={`relative h-[18px] w-8 shrink-0 rounded-full transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent ${
              checked ? 'bg-accent' : 'bg-white/[0.12]'
            }`}
          >
            <span
              className={`absolute top-[2px] h-[14px] w-[14px] rounded-full bg-white shadow transition-transform ${
                checked ? 'translate-x-[16px]' : 'translate-x-[2px]'
              }`}
            />
          </span>
        </label>
      );
    }

    if (type === 'Integer') {
      return (
        <div>
          <label className={fieldLabelClass}>{label}</label>
          <input
            type="number"
            value={asText(value)}
            onChange={(e) => {
              const parsed = parseInt(e.target.value, 10);
              onChange(Number.isNaN(parsed) ? '' : parsed);
            }}
            className={`${inputClass} font-mono tabular-nums`}
          />
        </div>
      );
    }

    return (
      <div>
        <label className={fieldLabelClass}>{label}</label>
        <input type="text" value={asText(value)} onChange={(e) => onChange(e.target.value)} className={inputClass} />
      </div>
    );
  }

  if (Array.isArray(type)) {
    return (
      <div>
        <label className={fieldLabelClass}>{label}</label>
        <select value={asText(value)} onChange={(e) => onChange(e.target.value)} className={inputClass}>
          <option value="">Select {label.toLowerCase()}</option>
          {type.map((option) => (
            <option key={String(option)} value={String(option)}>
              {String(option)}
            </option>
          ))}
        </select>
      </div>
    );
  }

  if (type && typeof type === 'object') {
    return (
      <div>
        <label className={fieldLabelClass}>
          {label} <span className="font-normal text-zinc-500">(JSON)</span>
        </label>
        <textarea
          value={value && typeof value === 'object' ? JSON.stringify(value, null, 2) : asText(value)}
          onChange={(e) => {
            try {
              onChange(JSON.parse(e.target.value));
            } catch {
              onChange(e.target.value);
            }
          }}
          rows={3}
          className={`${inputClass} h-auto py-1.5 font-mono text-xs`}
        />
      </div>
    );
  }

  return null;
};

const titleCase = (key: string) => key.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase());

const panelClass = 'flex w-[300px] shrink-0 flex-col border-l border-line bg-surface';

/**
 * Properties panel for the selected node.
 * Connections are configured in the Enhanced Connection modal instead.
 */
interface PropertiesPanelProps {
  selectedNode: FlowNode | null;
  onPropertyUpdate: (id: string, updates: Partial<CustomNodeData>) => void;
}

const PanelHeader: React.FC<{ title: string; subtitle?: string }> = ({ title, subtitle }) => (
  <div className="flex h-12 shrink-0 items-center gap-2 border-b border-line px-4">
    <Settings2 className="h-4 w-4 text-zinc-500" />
    <h3 className="truncate text-[13px] font-semibold text-zinc-100">{title}</h3>
    {subtitle && <span className="ml-auto truncate text-[11px] text-zinc-500">{subtitle}</span>}
  </div>
);

const PropertiesPanel: React.FC<PropertiesPanelProps> = ({ selectedNode, onPropertyUpdate }) => {
  if (!selectedNode) {
    return (
      <aside className={panelClass}>
        <PanelHeader title="Properties" />
        <div className="flex flex-1 flex-col items-center justify-center px-8 pb-16 text-center">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.04] ring-1 ring-line">
            <MousePointerClick className="h-5 w-5 text-zinc-400" />
          </div>
          <p className="text-[13px] font-medium text-zinc-300">Nothing selected</p>
          <p className="mt-1 text-[12px] leading-relaxed text-zinc-500">
            Select a component to edit its properties, or a connection to configure it.
          </p>
          <div className="mt-5 flex items-center gap-1.5 text-[11px] text-zinc-500">
            <kbd className="rounded border border-line-strong bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">Del</kbd>
            removes the selection
          </div>
        </div>
      </aside>
    );
  }

  // Keyed by node id so the form state resets when a different node is selected.
  return (
    <NodePropertiesForm key={selectedNode.id} node={selectedNode} onPropertyUpdate={onPropertyUpdate} />
  );
};

interface NodePropertiesFormProps {
  node: FlowNode;
  onPropertyUpdate: (id: string, updates: Partial<CustomNodeData>) => void;
}

const NodePropertiesForm: React.FC<NodePropertiesFormProps> = ({ node, onPropertyUpdate }) => {
  const [formData, setFormData] = useState<Record<string, PropertyValue>>(
    () => ({ ...(node.data.properties ?? {}), configured: node.data.configured ?? false })
  );
  const [savedData, setSavedData] = useState(formData);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [openSections, setOpenSections] = useState<Set<string>>(() => new Set(['basic']));

  const handleFormChange = (key: string, value: PropertyValue) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
    setHasUnsavedChanges(true);
    setJustSaved(false);
  };

  const handleSaveConfiguration = () => {
    const { configured, ...properties } = formData;
    onPropertyUpdate(node.id, { properties, configured: Boolean(configured) });
    setSavedData(formData);
    setHasUnsavedChanges(false);
    setJustSaved(true);
  };

  const handleResetForm = () => {
    setFormData(savedData);
    setHasUnsavedChanges(false);
  };

  const toggleSection = (name: string) =>
    setOpenSections((current) => {
      const next = new Set(current);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });

  const component = getComponentByType(node.data.component_type);
  if (!component) {
    return (
      <aside className={panelClass}>
        <PanelHeader title="Properties" />
        <div className="p-4">
          <div className="text-[13px] font-medium text-zinc-200">{node.data.name}</div>
          <div className="mt-2 flex gap-2 rounded-lg border border-amber-400/25 bg-amber-500/[0.07] px-3 py-2.5 text-[12px] text-amber-200">
            <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              &quot;{node.data.component_type}&quot; is not in the component library, so it has no configurable properties.
            </span>
          </div>
        </div>
      </aside>
    );
  }

  const icon = componentIcon(component.component_type, component.category);
  const color = categoryColor(component.category);
  const sections = Object.entries(component.configurations);

  return (
    <aside className={panelClass}>
      <PanelHeader title={`${titleCase(node.data.component_type)} Properties`} />

      <div className="min-h-0 flex-1 overflow-y-auto">
        {/* Identity */}
        <div className="flex gap-3 border-b border-line p-4">
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ring-1 ${color.tile}`}>
            {React.createElement(icon, { className: `h-5 w-5 ${color.text}` })}
          </div>
          <div className="min-w-0">
            <div className="truncate text-[13px] font-semibold text-zinc-50">{node.data.name || typeLabel(component.component_type)}</div>
            <div className="mt-0.5 text-[12px] leading-snug text-zinc-400">{component.description}</div>
            <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-zinc-500">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: color.hex }} />
              {humanize(component.category)}
            </div>
          </div>
        </div>

        {/* Configuration sections */}
        {sections.map(([sectionName, sectionConfig]) => {
          const open = openSections.has(sectionName);
          const fields = Object.entries(sectionConfig as Record<string, PropertySpec>);
          return (
            <section key={sectionName} className="border-b border-line">
              <button
                type="button"
                onClick={() => toggleSection(sectionName)}
                aria-expanded={open}
                className="flex w-full items-center gap-2 px-4 py-2.5 text-left transition-colors hover:bg-white/[0.02]"
              >
                <ChevronRight className={`h-3.5 w-3.5 text-zinc-500 transition-transform ${open ? 'rotate-90' : ''}`} />
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">{titleCase(sectionName)}</span>
                <span className="ml-auto text-[11px] tabular-nums text-zinc-600">{fields.length}</span>
              </button>
              {open && (
                <div className="space-y-3 px-4 pb-4 pt-1">
                  {fields.map(([propertyKey, propertyType]) => {
                    const formFieldKey = `${sectionName}.${propertyKey}`;
                    const currentValue = formData[formFieldKey] ?? formData[propertyKey] ?? '';
                    return (
                      <PropertyField
                        key={formFieldKey}
                        label={titleCase(propertyKey)}
                        value={currentValue}
                        type={propertyType}
                        onChange={(value) => handleFormChange(formFieldKey, value)}
                      />
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}

        <div className="p-4">
          <PropertyField
            label="Mark as configured"
            value={formData.configured}
            type="Boolean"
            onChange={(value) => handleFormChange('configured', value)}
          />
        </div>
      </div>

      {/* Sticky actions */}
      <div className="shrink-0 space-y-2 border-t border-line bg-surface p-3">
        {hasUnsavedChanges && <p className="px-0.5 text-[11px] text-amber-300">Unsaved changes</p>}
        {justSaved && !hasUnsavedChanges && (
          <p className="flex items-center gap-1.5 px-0.5 text-[11px] text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" /> Configuration saved.
          </p>
        )}
        <div className="flex gap-2">
          <Button onClick={handleSaveConfiguration} disabled={!hasUnsavedChanges} size="sm" className="flex-1">
            Save Configuration
          </Button>
          <Button
            onClick={handleResetForm}
            disabled={!hasUnsavedChanges}
            variant="secondary"
            size="icon-sm"
            aria-label="Discard unsaved changes"
            title="Discard unsaved changes"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </aside>
  );
};

/**
 * Architecture Selection Modal
 */
interface ArchitectureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectArchitecture: (architectureId: string) => void;
  onReturnToCurrent: () => void;
  architectures: Array<{ id: string; metadata: ArchitectureMetadata }>;
  hasCurrentWork: boolean;
}

const ArchitectureModal: React.FC<ArchitectureModalProps> = ({
  isOpen,
  onClose,
  onSelectArchitecture,
  onReturnToCurrent,
  architectures,
  hasCurrentWork
}) => {
  if (!isOpen) return null;

  const levelTone: Record<string, string> = { high: 'bg-red-400', medium: 'bg-amber-400', low: 'bg-emerald-400' };

  return (
    <Modal
      onClose={onClose}
      title="Load Architecture"
      description="Open a saved architecture from this browser."
      icon={FolderOpen}
      size="md"
      footer={<Button variant="secondary" size="sm" onClick={onClose}>Cancel</Button>}
    >
      {hasCurrentWork && (
        <button
          type="button"
          onClick={onReturnToCurrent}
          className="mb-5 flex w-full items-center gap-3 rounded-xl border border-indigo-400/40 bg-accent-soft p-3.5 text-left transition-colors hover:border-indigo-400/70"
        >
          <RotateCcw className="h-4 w-4 text-indigo-300" />
          <div className="flex-1">
            <div className="text-[13px] font-medium text-zinc-50">Current canvas work</div>
            <div className="text-[12px] text-zinc-400">Return to your current unsaved work</div>
          </div>
          <ChevronRight className="h-4 w-4 text-zinc-500" />
        </button>
      )}

      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Saved architectures</h3>
        <span className="text-[11px] tabular-nums text-zinc-500">{architectures.length}</span>
      </div>

      {architectures.length === 0 ? (
        <div className="flex flex-col items-center py-10 text-center">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.04] ring-1 ring-line">
            <FolderOpen className="h-5 w-5 text-zinc-400" />
          </div>
          <p className="text-[13px] text-zinc-300">No saved architectures yet</p>
          <p className="mt-1 text-[12px] text-zinc-500">Build something and press Save to see it here.</p>
        </div>
      ) : (
        <div className="divide-y divide-line overflow-hidden rounded-xl border border-line">
          {architectures.map((arch) => (
            <button
              key={arch.id}
              type="button"
              onClick={() => onSelectArchitecture(arch.id)}
              className="group flex w-full items-center gap-3 bg-surface-2 px-4 py-3 text-left transition-colors hover:bg-surface-3"
            >
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-medium text-zinc-100">{arch.metadata.company_name}</div>
                <div className="mt-0.5 flex items-center gap-3 text-[12px] text-zinc-500">
                  {arch.metadata.architecture_type && <span className="truncate">{humanize(arch.metadata.architecture_type)}</span>}
                  <span>{new Date(arch.metadata.created_at).toLocaleDateString()}</span>
                  {arch.metadata.security_level && (
                    <span className="flex items-center gap-1.5 capitalize">
                      <span className={`h-1.5 w-1.5 rounded-full ${levelTone[arch.metadata.security_level] ?? 'bg-zinc-400'}`} />
                      {arch.metadata.security_level}
                    </span>
                  )}
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-zinc-600 transition-colors group-hover:text-zinc-300" />
            </button>
          ))}
        </div>
      )}
    </Modal>
  );
};

export default function ArchitectureBuilder() {
  const [nodes, setNodes] = useState<FlowNode[]>([]);
  const [edges, setEdges] = useState<FlowEdge[]>([]);
  const [selectedNode, setSelectedNode] = useState<FlowNode | null>(null);
  const [architectureName, setArchitectureName] = useState('New Architecture');

  const { notices, notify, dismiss } = useNotices();
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);

  // Modal state for architecture selection
  const [isLoadModalOpen, setIsLoadModalOpen] = useState(false);

  // Attack simulation modal state
  const [isAttackModalOpen, setIsAttackModalOpen] = useState(false);
  const [isComparisonViewOpen, setIsComparisonViewOpen] = useState(false);
  const [isAttackLoading, setIsAttackLoading] = useState(false);
  const [attackLoadingMessage, setAttackLoadingMessage] = useState('');
  const [suggestedArchitecture, setSuggestedArchitecture] = useState<SuggestedArchitecture | null>(null);
  const [originalArchitecture, setOriginalArchitecture] = useState<{ nodes: FlowNode[]; edges: FlowEdge[] } | null>(null);

  // Healing modal state
  const [isHealingModalOpen, setIsHealingModalOpen] = useState(false);
  const [isHealingComparisonOpen, setIsHealingComparisonOpen] = useState(false);
  const [healingResult, setHealingResult] = useState<HealingResult | null>(null);

  const [isAISuggestionModalOpen, setIsAISuggestionModalOpen] = useState(false);

  // Template Gallery modal state
  const [isTemplateGalleryOpen, setIsTemplateGalleryOpen] = useState(false);

  const [isVersioningModalOpen, setIsVersioningModalOpen] = useState(false);
  const [isSecurityDashboardOpen, setIsSecurityDashboardOpen] = useState(false);
  const [isVMAttackOpen, setIsVMAttackOpen] = useState(false);
  const [isCaseStudyAnalysisOpen, setIsCaseStudyAnalysisOpen] = useState(false);

  // The connection currently open in the Enhanced Connection modal
  const [selectedConnectionEdge, setSelectedConnectionEdge] = useState<FlowEdge | null>(null);

  // Track current work vs loaded architecture
  const [currentWork, setCurrentWork] = useState<{ nodes: FlowNode[]; edges: FlowEdge[] } | null>(null);
  const [isShowingLoadedArchitecture, setIsShowingLoadedArchitecture] = useState(false);

  // Saved architectures list (client-only)
  const [savedArchitectures, setSavedArchitectures] = useState<Array<{ id: string; metadata: ArchitectureMetadata }>>([]);

  // False during server render and hydration, true afterwards: modals that read
  // localStorage render only on the client.
  const isClient = useSyncExternalStore(subscribeToNothing, () => true, () => false);

  const storage = useArchitectureStorage();

  // Handle architecture changes from canvas
  const handleArchitectureChange = useCallback((newNodes: FlowNode[], newEdges: FlowEdge[]) => {
    setNodes(newNodes);
    setEdges(newEdges);

    // Keep the properties panel in step with deletions made on the canvas
    setSelectedNode((current) =>
      current && !newNodes.some((node) => node.id === current.id) ? null : current
    );

    // If we're showing a loaded architecture and user makes changes, save current work
    if (isShowingLoadedArchitecture && (newNodes.length > 0 || newEdges.length > 0)) {
      setCurrentWork({ nodes: newNodes, edges: newEdges });
      setIsShowingLoadedArchitecture(false);
    }
  }, [isShowingLoadedArchitecture]);

  // The canvas owns live node state; this ref lets the properties panel write into it
  const updateNodeRef = React.useRef<((nodeId: string, data: Partial<CustomNodeData>) => void) | null>(null);

  const handlePropertyUpdate = useCallback((id: string, updates: Partial<CustomNodeData>) => {
    updateNodeRef.current?.(id, updates);
  }, []);

  /**
   * Save an explicit graph. Callers that have just replaced the canvas pass the
   * new nodes/edges directly, because React state has not updated yet.
   */
  const saveArchitecture = useCallback(
    (graphNodes: FlowNode[], graphEdges: FlowEdge[], name: string, successMessage?: string): boolean => {
      try {
        const architecture = storage.convertFlowToArchitecture(graphNodes, graphEdges, {
          company_name: name,
        });
        storage.save(architecture);
        notify(successMessage ?? `Saved "${name}" to this browser.`, 'success');
        return true;
      } catch (error) {
        notify(`Failed to save architecture: ${errorMessage(error)}`, 'error');
        return false;
      }
    },
    [storage, notify]
  );

  const handleSave = useCallback(() => {
    saveArchitecture(nodes, edges, architectureName);
  }, [saveArchitecture, nodes, edges, architectureName]);

  // Export architecture
  const handleExport = useCallback(() => {
    try {
      const architecture = storage.convertFlowToArchitecture(nodes, edges, {
        company_name: architectureName,
      });
      storage.exportToFile(architecture);
    } catch (error) {
      notify(`Failed to export architecture: ${errorMessage(error)}`, 'error');
    }
  }, [nodes, edges, architectureName, storage, notify]);

  // Load architecture - Open modal for selection
  const handleLoad = useCallback(() => {
    // Save current work before opening modal
    if (nodes.length > 0 || edges.length > 0) {
      setCurrentWork({ nodes, edges });
    }
    setSavedArchitectures(storage.list());
    setIsLoadModalOpen(true);
  }, [nodes, edges, storage]);

  const handleSelectArchitecture = useCallback((architectureId: string) => {
    const architecture = storage.load(architectureId);
    if (!architecture) {
      notify('That saved architecture could not be loaded.', 'error');
      return;
    }

    const { nodes: loadedNodes, edges: loadedEdges } = storage.convertArchitectureToFlow(architecture);
    setArchitectureName(architecture.metadata.company_name);
    setIsShowingLoadedArchitecture(true);
    setNodes(loadedNodes);
    setEdges(loadedEdges);
    setSelectedNode(null);
    setIsLoadModalOpen(false);
    setSavedArchitectures(storage.list());
  }, [storage, notify]);

  // Return to current work
  const handleReturnToCurrent = useCallback(() => {
    if (currentWork) {
      setNodes(currentWork.nodes);
      setEdges(currentWork.edges);
      setArchitectureName('New Architecture');
      setIsShowingLoadedArchitecture(false);
      setIsLoadModalOpen(false);
    }
  }, [currentWork]);

  // Handle attack simulation
  const handleRunAttack = useCallback(async (attack: ConfiguredAttack) => {
    setIsAttackLoading(true);
    setAttackLoadingMessage('Validating attack feasibility...');
    setIsAttackModalOpen(false);

    try {
      const currentArchitecture = flowToArchitecture(nodes, edges, {
        companyName: architectureName,
      });

      // Step 1: Validate if attack is possible
      const validationResult = await agentService.validateAttack(attack, currentArchitecture);

      if (!validationResult.is_valid) {
        const reason =
          validationResult.security_analysis?.reason ||
          validationResult.error_message ||
          (validationResult.missing_components?.length
            ? `Missing: ${validationResult.missing_components.join(', ')}`
            : 'This attack is not feasible against the current architecture.');
        notify(`${attack.attack_name}: no changes needed.\n${reason}`, 'info');
        return;
      }

      // Step 2: Get corrected architecture
      setAttackLoadingMessage('Generating security improvements...');
      const correctedArchitecture = await agentService.getCorrectedArchitecture(
        attack,
        currentArchitecture
      );

      // Step 3: Show comparison view
      setOriginalArchitecture({ nodes, edges });
      setSuggestedArchitecture(correctedArchitecture);
      setIsComparisonViewOpen(true);
    } catch (error) {
      // No fallback result: a failed analysis is reported as a failure.
      notify(`Attack simulation failed: ${errorMessage(error)}`, 'error');
    } finally {
      setIsAttackLoading(false);
    }
  }, [nodes, edges, architectureName, notify]);

  // Accept suggested architecture
  const handleAcceptSuggestion = useCallback(() => {
    if (!suggestedArchitecture) return;
    const graph = backendArchitectureToFlow(
      suggestedArchitecture.new_architecture.components,
      suggestedArchitecture.new_architecture.connections
    );
    // The backend works on components only; keep the zone frames drawn on the canvas.
    graph.nodes = zonesFirst([...nodes.filter(isZoneNode), ...graph.nodes]);
    setNodes(graph.nodes);
    setEdges(graph.edges);
    setSelectedNode(null);
    setIsComparisonViewOpen(false);
    notify('Architecture updated with the suggested security improvements.', 'success');
  }, [suggestedArchitecture, nodes, notify]);

  // Reject suggested architecture
  const handleRejectSuggestion = useCallback(() => {
    setIsComparisonViewOpen(false);
    setSuggestedArchitecture(null);
    setOriginalArchitecture(null);
  }, []);

  // Load architecture version
  const handleLoadVersion = useCallback((version: ArchitectureVersion) => {
    setNodes(version.nodes);
    setEdges(version.edges);
    setArchitectureName(version.name);
    setSelectedNode(null);
    setIsVersioningModalOpen(false);
    notify(`Loaded version: ${version.name}`, 'success');
  }, [notify]);

  // Handle generated architecture
  const handleAIArchitectureGenerated = useCallback((architecture: GeneratedArchitecture) => {
    const graph = backendArchitectureToFlow(architecture.nodes, architecture.connections);
    const name = architecture.metadata?.company_name || 'Generated Architecture';

    setNodes(graph.nodes);
    setEdges(graph.edges);
    setSelectedNode(null);
    setArchitectureName(name);

    // Save the graph we just built, not the canvas state from before this call.
    saveArchitecture(
      graph.nodes,
      graph.edges,
      name,
      `Generated ${graph.nodes.length} components and ${graph.edges.length} connections, and saved "${name}".`
    );
  }, [saveArchitecture]);

  // Handle template selection
  const handleTemplateSelect = useCallback((template: ArchitectureTemplate) => {
    const graph = backendArchitectureToFlow(template.nodes, template.connections);

    setNodes(graph.nodes);
    setEdges(graph.edges);
    setSelectedNode(null);
    setArchitectureName(template.name);

    setIsTemplateGalleryOpen(false);

    saveArchitecture(
      graph.nodes,
      graph.edges,
      template.name,
      `Loaded the ${template.name} template (${graph.nodes.length} components) and saved it.`
    );
  }, [saveArchitecture]);

  const handleAcceptHealing = useCallback(() => {
    if (!healingResult) return;
    const graph = backendArchitectureToFlow(
      healingResult.healed_architecture.nodes,
      healingResult.healed_architecture.connections
    );
    graph.nodes = zonesFirst([...nodes.filter(isZoneNode), ...graph.nodes]);
    setNodes(graph.nodes);
    setEdges(graph.edges);
    setSelectedNode(null);
    setIsHealingComparisonOpen(false);
    saveArchitecture(
      graph.nodes,
      graph.edges,
      architectureName,
      `Applied the secured architecture and saved "${architectureName}".`
    );
  }, [healingResult, nodes, saveArchitecture, architectureName]);

  // Clear canvas (after confirmation)
  const handleClearConfirmed = useCallback(() => {
    setNodes([]);
    setEdges([]);
    setSelectedNode(null);
    setSelectedConnectionEdge(null);
    setIsClearConfirmOpen(false);
  }, []);

  const handleConnectionRejected = useCallback((message: string) => notify(message, 'info'), [notify]);

  // Clicking a connection opens the Enhanced Connection modal
  const handleEdgeSelect = useCallback((edge: FlowEdge | null) => {
    setSelectedConnectionEdge(edge);
  }, []);

  const handleEnhancedConnectionSave = useCallback((config: EnhancedConnectionConfig) => {
    if (!selectedConnectionEdge) return;
    const edgeId = selectedConnectionEdge.id;
    const encryption = config.security_configuration.encryption;
    const protocol = getProtocol(config.protocol);
    // A protocol that always encrypts (HTTPS, SSH, IPsec...) is encrypted whatever the toggle says.
    const encrypted = (encryption.enabled && encryption.method !== 'none') || protocol?.encrypted === true;

    setEdges((current) =>
      current.map((edge) =>
        edge.id === edgeId
          ? {
              ...edge,
              data: {
                id: edge.id,
                ...edge.data,
                type: config.connection_type,
                encrypted,
                ...(protocol ? { protocol: protocol.id } : {}),
                // The rule engines read encryption and protocol from `properties`.
                properties: {
                  ...(edge.data?.properties ?? {}),
                  encrypted,
                  ...(protocol ? { protocol: protocol.id, protocol_layer: protocol.layer, transport: protocol.transport } : {}),
                },
                enhanced_config: config,
              },
            }
          : edge
      )
    );
    notify('Connection configuration saved.', 'success');
  }, [selectedConnectionEdge, notify]);

  // Delete/Backspace must not remove the canvas selection while an overlay is open
  const isOverlayOpen =
    isLoadModalOpen || isAttackModalOpen || isComparisonViewOpen || isAttackLoading ||
    isHealingModalOpen || isHealingComparisonOpen || isAISuggestionModalOpen ||
    isTemplateGalleryOpen || isVersioningModalOpen || isSecurityDashboardOpen ||
    isVMAttackOpen || isCaseStudyAnalysisOpen || isClearConfirmOpen ||
    selectedConnectionEdge !== null;

  // One architecture object per canvas state, so analysis modals do not refetch on unrelated renders
  const analysisArchitecture = useMemo(
    () => flowToArchitecture(nodes, edges, { companyName: architectureName || 'Current Architecture' }),
    [nodes, edges, architectureName]
  );

  return (
    <div className="flex h-screen flex-col bg-canvas text-zinc-200">
      {/* Toolbar */}
      <Toolbar
        onSave={handleSave}
        onLoad={handleLoad}
        onExport={handleExport}
        onClear={() => setIsClearConfirmOpen(true)}
        onAttackSimulation={() => setIsAttackModalOpen(true)}
        onHeal={() => setIsHealingModalOpen(true)}
        onAISuggestion={() => setIsAISuggestionModalOpen(true)}
        onTemplates={() => setIsTemplateGalleryOpen(true)}
        onVersionHistory={() => setIsVersioningModalOpen(true)}
        onSecurityDashboard={() => setIsSecurityDashboardOpen(true)}
        onVMAttack={() => setIsVMAttackOpen(true)}
        onCaseStudyAnalysis={() => setIsCaseStudyAnalysisOpen(true)}
        hasNodes={nodes.length > 0}
        architectureName={architectureName}
        onArchitectureNameChange={setArchitectureName}
      />

      {/* Main content */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Sidebar */}
        <ComponentSidebar />

        {/* Canvas */}
        <div className="flex-1 relative">
          <FlowCanvasWrapper
            className="absolute inset-0"
            nodes={nodes}
            edges={edges}
            onNodeSelect={setSelectedNode}
            onEdgeSelect={handleEdgeSelect}
            onArchitectureChange={handleArchitectureChange}
            onConnectionRejected={handleConnectionRejected}
            deleteEnabled={!isOverlayOpen}
            updateNodeRef={updateNodeRef}
            onOpenTemplates={() => setIsTemplateGalleryOpen(true)}
            onOpenQuickStart={() => setIsAISuggestionModalOpen(true)}
          />

        </div>

        {/* Properties panel */}
        <PropertiesPanel selectedNode={selectedNode} onPropertyUpdate={handlePropertyUpdate} />
      </div>

      {/* Architecture Selection Modal - Client only */}
      {isClient && (
        <ArchitectureModal
          isOpen={isLoadModalOpen}
          onClose={() => setIsLoadModalOpen(false)}
          onSelectArchitecture={handleSelectArchitecture}
          onReturnToCurrent={handleReturnToCurrent}
          architectures={savedArchitectures}
          hasCurrentWork={currentWork !== null}
        />
      )}

      {/* Attack Simulation Modal - Client only */}
      {isClient && (
        <AttackSimulationModal
          isOpen={isAttackModalOpen}
          onClose={() => setIsAttackModalOpen(false)}
          nodes={nodes}
          onRunAttack={handleRunAttack}
        />
      )}

      {/* Attack Loading Modal */}
      {isAttackLoading && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[2px] animate-fade-in">
          <div role="status" className="w-full max-w-sm rounded-2xl border border-line-strong bg-surface p-6 text-center shadow-2xl animate-modal-in">
            <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-red-500/12 ring-1 ring-red-400/25">
              <Loader2 className="h-5 w-5 animate-spin text-red-300" />
            </div>
            <h3 className="text-[15px] font-semibold text-zinc-50">Running attack simulation</h3>
            <p className="mt-1 text-[13px] text-zinc-400">{attackLoadingMessage}</p>
          </div>
        </div>
      )}

      {/* Comparison View - Client only */}
      {isClient && originalArchitecture && suggestedArchitecture && (
        <ComparisonView
          isOpen={isComparisonViewOpen}
          onClose={() => setIsComparisonViewOpen(false)}
          originalNodes={originalArchitecture.nodes}
          originalEdges={originalArchitecture.edges}
          suggestedArchitecture={suggestedArchitecture}
          onAccept={handleAcceptSuggestion}
          onReject={handleRejectSuggestion}
        />
      )}

      {/* Architecture Versioning - Client only */}
      {isClient && isVersioningModalOpen && (
        <ArchitectureVersioning
          isOpen={isVersioningModalOpen}
          onClose={() => setIsVersioningModalOpen(false)}
          currentNodes={nodes}
          currentEdges={edges}
          onLoadVersion={handleLoadVersion}
        />
      )}

      {/* Healing Modal - Client only */}
      {isClient && isHealingModalOpen && (
        <HealingModal
          isOpen={isHealingModalOpen}
          onClose={() => setIsHealingModalOpen(false)}
          architecture={{ nodes, edges }}
          onViewComparison={(result) => {
            setHealingResult(result);
            setIsHealingModalOpen(false);
            setIsHealingComparisonOpen(true);
          }}
        />
      )}

      {/* AI Suggestion Modal - Client only */}
      {isClient && (
        <AISuggestionModal
          isOpen={isAISuggestionModalOpen}
          onClose={() => setIsAISuggestionModalOpen(false)}
          onArchitectureGenerated={handleAIArchitectureGenerated}
        />
      )}

      {/* Template Gallery Modal - Client only */}
      {isClient && (
        <TemplateGalleryModal
          isOpen={isTemplateGalleryOpen}
          onClose={() => setIsTemplateGalleryOpen(false)}
          onTemplateSelect={handleTemplateSelect}
        />
      )}

      {/* Healing Comparison View - Client only */}
      {isClient && isHealingComparisonOpen && healingResult && (
        <HealingComparisonView
          healingResult={healingResult}
          originalArchitecture={{ nodes, edges }}
          onAccept={handleAcceptHealing}
          onReject={() => {
            setIsHealingComparisonOpen(false);
            setHealingResult(null);
          }}
          onClose={() => setIsHealingComparisonOpen(false)}
        />
      )}

      {/* Security Dashboard */}
      {isSecurityDashboardOpen && (
        <SecurityDashboard
          architecture={analysisArchitecture}
          isOpen={isSecurityDashboardOpen}
          onClose={() => setIsSecurityDashboardOpen(false)}
        />
      )}

      {/* VM Attack Simulation. Mounted only while open so it always reflects the current canvas. */}
      {isVMAttackOpen && (
        <VMAttackModal
          onClose={() => setIsVMAttackOpen(false)}
          architecture={analysisArchitecture}
        />
      )}

      {/* Case Study Analysis Modal */}
      {isCaseStudyAnalysisOpen && (
        <CaseStudyAnalysisModal
          isOpen={isCaseStudyAnalysisOpen}
          onClose={() => setIsCaseStudyAnalysisOpen(false)}
          nodes={nodes}
          edges={edges}
          architectureName={architectureName}
        />
      )}

      {/* Enhanced Connection Configuration Modal. Keyed by edge so each connection gets its own form state. */}
      {selectedConnectionEdge && (
        <EnhancedConnectionModal
          key={selectedConnectionEdge.id}
          initialConfig={selectedConnectionEdge.data?.enhanced_config}
          onClose={() => setSelectedConnectionEdge(null)}
          onSave={handleEnhancedConnectionSave}
        />
      )}

      <ConfirmDialog
        isOpen={isClearConfirmOpen}
        title="Clear the canvas?"
        message="This removes every component and connection from the canvas. Saved architectures and versions are not affected."
        confirmLabel="Clear canvas"
        destructive
        onConfirm={handleClearConfirmed}
        onCancel={() => setIsClearConfirmOpen(false)}
      />

      <NoticeStack notices={notices} onDismiss={dismiss} />

      {/* Database Test Panel - Development Only */}
      {process.env.NODE_ENV === 'development' && <DatabaseTestPanel />}
    </div>
  );
}
