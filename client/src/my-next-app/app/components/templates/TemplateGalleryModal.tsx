"use client";

import React, { useState } from 'react';
import {
  Cloud, Cpu, Hospital, Landmark, LayoutTemplate, MessagesSquare, Network, Search, ShoppingCart, Wallet,
  Workflow, type LucideIcon,
} from 'lucide-react';
import { ArchitectureTemplate, allTemplates } from '../../utils/architectureTemplates';
import { Modal } from '../ui/modal';
import { Button } from '../ui/button';
import { Badge, type BadgeTone } from '../ui/badge';
import { cn } from '../../utils/cn';

interface TemplateGalleryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTemplateSelect: (template: ArchitectureTemplate) => void;
}

/** Icons per template, so the gallery does not depend on the emoji in the template data. */
const TEMPLATE_ICONS: Record<string, LucideIcon> = {
  template_ecommerce: ShoppingCart,
  template_healthcare: Hospital,
  template_banking: Landmark,
  template_saas: Cloud,
  template_social: MessagesSquare,
  template_iot: Cpu,
};

const TYPE_ICONS: Record<string, LucideIcon> = {
  'e-commerce': ShoppingCart,
  healthcare: Hospital,
  financial: Landmark,
  saas: Cloud,
  social: MessagesSquare,
  iot: Cpu,
};

function templateIcon(template: ArchitectureTemplate): LucideIcon {
  return TEMPLATE_ICONS[template.id] || TYPE_ICONS[template.type] || LayoutTemplate;
}

const COMPLEXITY_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'simple', label: 'Simple' },
  { id: 'medium', label: 'Medium' },
  { id: 'complex', label: 'Complex' },
] as const;

const COMPLEXITY_TONES: Record<string, BadgeTone> = {
  simple: 'success',
  medium: 'warning',
  complex: 'danger',
};

function count(list: unknown[] | undefined): number {
  return Array.isArray(list) ? list.length : 0;
}

export const TemplateGalleryModal: React.FC<TemplateGalleryModalProps> = ({
  isOpen,
  onClose,
  onTemplateSelect
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedComplexity, setSelectedComplexity] = useState<string>('all');

  if (!isOpen) return null;

  const query = searchQuery.trim().toLowerCase();
  const filteredTemplates = allTemplates.filter(template => {
    const matchesSearch =
      !query ||
      template.name.toLowerCase().includes(query) ||
      template.description.toLowerCase().includes(query) ||
      template.category.toLowerCase().includes(query) ||
      template.tags.some(tag => tag.toLowerCase().includes(query));

    const matchesComplexity =
      selectedComplexity === 'all' || template.complexity === selectedComplexity;

    return matchesSearch && matchesComplexity;
  });

  const toolbar = (
    <div className="flex flex-col gap-3 px-6 py-3 sm:flex-row sm:items-center">
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search by name, industry or tag"
          aria-label="Search templates"
          className="h-9 w-full rounded-lg border border-line-strong bg-surface-2 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-400/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/25"
        />
      </div>
      <div
        role="radiogroup"
        aria-label="Complexity"
        className="inline-flex shrink-0 rounded-lg border border-line-strong bg-surface-2 p-0.5"
      >
        {COMPLEXITY_FILTERS.map(({ id, label }) => {
          const active = selectedComplexity === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setSelectedComplexity(id)}
              className={cn(
                'h-8 rounded-md px-3 text-[13px] font-medium transition-colors',
                active ? 'bg-surface-3 text-zinc-50 shadow-sm ring-1 ring-white/10' : 'text-zinc-400 hover:text-zinc-100'
              )}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <Modal
      onClose={onClose}
      icon={LayoutTemplate}
      tone="accent"
      size="xl"
      title="Architecture Templates"
      description="Pre-built architectures for common systems. Everything stays editable after loading."
      headerExtra={
        <Badge tone="neutral" className="tabular-nums">
          {filteredTemplates.length} of {allTemplates.length}
        </Badge>
      }
      subheader={toolbar}
      footer={
        <>
          <p className="mr-auto text-[13px] text-zinc-500">Loading a template replaces the current canvas.</p>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </>
      }
    >
      {filteredTemplates.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredTemplates.map((template) => {
            const Icon = templateIcon(template);
            const nodeCount = count(template.nodes);
            const connectionCount = count(template.connections);
            const tags = (template.tags ?? []).filter(Boolean);
            return (
              <div
                key={template.id}
                role="button"
                tabIndex={0}
                aria-label={`Use the ${template.name} template`}
                onClick={() => onTemplateSelect(template)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onTemplateSelect(template);
                  }
                }}
                className="group flex cursor-pointer flex-col rounded-xl border border-line bg-surface-2 p-4 transition-colors hover:border-line-strong hover:bg-surface-3 focus-visible:border-indigo-400/50"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-500/12 text-indigo-300 ring-1 ring-indigo-400/25">
                    <Icon className="h-[18px] w-[18px]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-semibold text-zinc-50">{template.name}</h3>
                    {template.category && <p className="mt-0.5 text-xs text-zinc-500">{template.category}</p>}
                  </div>
                  {template.complexity && (
                    <Badge tone={COMPLEXITY_TONES[template.complexity] ?? 'neutral'} className="capitalize">
                      {template.complexity}
                    </Badge>
                  )}
                </div>

                {template.description && (
                  <p className="mt-3 line-clamp-2 text-[13px] leading-relaxed text-zinc-400">{template.description}</p>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-zinc-400">
                  <span className="inline-flex items-center gap-1.5">
                    <Network className="h-3.5 w-3.5 text-zinc-500" />
                    <span className="font-mono tabular-nums text-zinc-200">{nodeCount}</span> components
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Workflow className="h-3.5 w-3.5 text-zinc-500" />
                    <span className="font-mono tabular-nums text-zinc-200">{connectionCount}</span> connections
                  </span>
                </div>

                <div className="mt-auto pt-4">
                  {tags.length > 0 && (
                    <div className="mb-3 flex flex-wrap gap-1.5">
                      {tags.slice(0, 4).map((tag) => (
                        <span
                          key={tag}
                          className="rounded-md bg-white/[0.04] px-1.5 py-0.5 text-[11px] text-zinc-400 ring-1 ring-inset ring-white/[0.06]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center justify-between border-t border-line pt-3">
                    {template.estimatedCost ? (
                      <span className="inline-flex items-center gap-1 text-xs text-zinc-400">
                        <Wallet className="h-3.5 w-3.5 text-zinc-500" />
                        <span className="text-zinc-500">Est.</span>
                        <span className="tabular-nums text-zinc-200">{template.estimatedCost}</span>
                      </span>
                    ) : (
                      <span />
                    )}
                    <span className="text-xs font-medium text-indigo-300 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                      Use template
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.04]">
            <Search className="h-4 w-4 text-zinc-400" />
          </div>
          <p className="mt-3 text-sm text-zinc-300">No templates match your filters</p>
          <p className="mt-1 text-[13px] text-zinc-500">Try a different search term or complexity.</p>
        </div>
      )}
    </Modal>
  );
};
