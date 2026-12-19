/**
 * Component library: searchable, categorised list of components to drag onto the canvas.
 */

'use client';

import React, { useMemo, useState } from 'react';
import { ChevronRight, GripVertical, Search, SquareDashed, X } from 'lucide-react';
import { ComponentCategory, ComponentConfiguration } from '../../types';
import { useComponentRegistry } from '../../utils/componentRegistry';
import { categoryColor, categoryIcon, componentIcon, humanize, typeLabel } from '../../utils/componentVisuals';
import { CATEGORIES, ZONE_KINDS } from '../../catalog/taxonomy';
import { TRUST_NAMES, zoneStyle } from '../../utils/zones';

interface ComponentSidebarProps {
  className?: string;
}

const DraggableComponent: React.FC<{ component: ComponentConfiguration }> = ({ component }) => {
  const color = categoryColor(component.category);
  const icon = componentIcon(component.component_type, component.category);

  const handleDragStart = (e: React.DragEvent) => {
    e.dataTransfer.setData(
      'application/reactflow',
      JSON.stringify({ type: 'component', componentType: component.component_type, componentConfig: component })
    );
    e.dataTransfer.effectAllowed = 'move';
  };

  return (
    <div
      draggable
      onDragStart={handleDragStart}
      title={component.description}
      className="group flex cursor-grab items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-white/[0.04] active:cursor-grabbing"
    >
      <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md ring-1 ${color.tile}`}>
        {React.createElement(icon, { className: `h-3.5 w-3.5 ${color.text}` })}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] text-zinc-200 group-hover:text-zinc-50">{typeLabel(component.component_type)}</div>
        <div className="truncate text-[11px] text-zinc-500">{component.description}</div>
      </div>
      <GripVertical className="h-3.5 w-3.5 shrink-0 text-zinc-600 opacity-0 transition-opacity group-hover:opacity-100" />
    </div>
  );
};

const ZONE_SECTION_ID = 'zones';

const DraggableZone: React.FC<{ kind: string }> = ({ kind }) => {
  const entry = ZONE_KINDS[kind];
  const style = zoneStyle(kind);
  const handleDragStart = (e: React.DragEvent) => {
    e.dataTransfer.setData('application/reactflow', JSON.stringify({ type: 'zone', zoneKind: kind }));
    e.dataTransfer.effectAllowed = 'move';
  };
  return (
    <div
      draggable
      onDragStart={handleDragStart}
      title={`Drop on the canvas, then resize it around the components that belong in the ${entry.label}`}
      className="group flex cursor-grab items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-white/[0.04] active:cursor-grabbing"
    >
      <div
        className="h-7 w-7 shrink-0 rounded-md"
        style={{ border: `1.5px ${style.dashed ? 'dashed' : 'solid'} ${style.border}`, background: style.fill }}
      />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] text-zinc-200 group-hover:text-zinc-50">{entry.label}</div>
        <div className="truncate text-[11px]" style={{ color: style.text }}>
          {entry.trust === null ? 'Location frame' : `Trust ${entry.trust} · ${TRUST_NAMES[entry.trust]}`}
        </div>
      </div>
      <GripVertical className="h-3.5 w-3.5 shrink-0 text-zinc-600 opacity-0 transition-opacity group-hover:opacity-100" />
    </div>
  );
};

const ZoneSection: React.FC<{ kinds: string[]; isExpanded: boolean; onToggle: () => void }> = ({ kinds, isExpanded, onToggle }) => (
  <div>
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={isExpanded}
      className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-white/[0.04]"
    >
      <ChevronRight className={`h-3.5 w-3.5 text-zinc-500 transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
      <SquareDashed className="h-4 w-4 text-amber-300" />
      <span className="flex-1 text-[13px] font-medium text-zinc-200">Zones &amp; boundaries</span>
      <span className="text-[11px] tabular-nums text-zinc-500">{kinds.length}</span>
    </button>
    {isExpanded && (
      <div className="mb-1 ml-[13px] space-y-0.5 border-l border-line pl-2">
        {kinds.map((kind) => (
          <DraggableZone key={kind} kind={kind} />
        ))}
      </div>
    )}
  </div>
);

const CategorySection: React.FC<{ category: ComponentCategory; isExpanded: boolean; onToggle: () => void }> = ({
  category,
  isExpanded,
  onToggle,
}) => {
  const icon = categoryIcon(category.id);
  const color = categoryColor(category.id);
  return (
    <div>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isExpanded}
        className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-white/[0.04]"
      >
        <ChevronRight className={`h-3.5 w-3.5 text-zinc-500 transition-transform ${isExpanded ? 'rotate-90' : ''}`} />
        {React.createElement(icon, { className: `h-4 w-4 ${color.text}` })}
        <span className="flex-1 text-[13px] font-medium text-zinc-200">{category.name}</span>
        <span className="text-[11px] tabular-nums text-zinc-500">{category.components.length}</span>
      </button>
      {isExpanded && (
        <div className="mb-1 ml-[13px] space-y-0.5 border-l border-line pl-2">
          {category.components.map((component) => (
            <DraggableComponent key={component.component_type} component={component} />
          ))}
        </div>
      )}
    </div>
  );
};

export const ComponentSidebar: React.FC<ComponentSidebarProps> = ({ className = '' }) => {
  const { getComponentsByCategory, searchComponents } = useComponentRegistry();
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(() => new Set(['zones', 'clients']));
  const searching = searchQuery.trim().length > 0;

  const categories = useMemo<ComponentCategory[]>(() => {
    const grouped: Record<string, ComponentConfiguration[]> = searching
      ? searchComponents(searchQuery).reduce<Record<string, ComponentConfiguration[]>>((acc, component) => {
          (acc[component.category] ||= []).push(component);
          return acc;
        }, {})
      : getComponentsByCategory();
    return Object.entries(grouped)
      .filter(([, components]) => components.length > 0)
      .map(([id, components]) => ({ id, name: CATEGORIES[id] ?? humanize(id), icon: '', components }));
  }, [getComponentsByCategory, searchComponents, searchQuery, searching]);

  const zoneKinds = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return Object.keys(ZONE_KINDS).filter(
      (kind) => !query || ZONE_KINDS[kind].label.toLowerCase().includes(query) || 'zone trust boundary'.includes(query)
    );
  }, [searchQuery]);

  const total = useMemo(() => categories.reduce((sum, category) => sum + category.components.length, 0), [categories]);

  const toggleCategory = (id: string) =>
    setExpandedCategories((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const allExpanded = categories.length > 0 && categories.every((category) => expandedCategories.has(category.id));

  return (
    <aside className={`flex h-full w-[264px] shrink-0 flex-col border-r border-line bg-surface ${className}`}>
      <div className="shrink-0 space-y-2.5 border-b border-line p-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-[13px] font-semibold text-zinc-100">Components</h2>
          {!searching && (
            <button
              type="button"
              onClick={() => setExpandedCategories(allExpanded ? new Set() : new Set([ZONE_SECTION_ID, ...categories.map((c) => c.id)]))}
              className="rounded px-1.5 py-0.5 text-[11px] text-zinc-500 transition-colors hover:bg-white/[0.05] hover:text-zinc-200"
            >
              {allExpanded ? 'Collapse all' : 'Expand all'}
            </button>
          )}
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            placeholder="Search components…"
            aria-label="Search components"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-8 w-full rounded-md border border-line-strong bg-surface-2 pl-8 pr-7 text-[13px] text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-400/60 focus:outline-none focus:ring-2 focus:ring-indigo-500/25"
          />
          {searching && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-1.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-zinc-500 hover:text-zinc-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {categories.length === 0 && zoneKinds.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <Search className="mx-auto mb-2 h-5 w-5 text-zinc-600" />
            <p className="text-[13px] text-zinc-300">No components found</p>
            <p className="mt-1 text-[12px] text-zinc-500">Try a different search term</p>
          </div>
        ) : (
          <div className="space-y-0.5">
            {zoneKinds.length > 0 && (
              <ZoneSection
                kinds={zoneKinds}
                isExpanded={searching || expandedCategories.has(ZONE_SECTION_ID)}
                onToggle={() => toggleCategory(ZONE_SECTION_ID)}
              />
            )}
            {categories.map((category) => (
              <CategorySection
                key={category.id}
                category={category}
                isExpanded={searching || expandedCategories.has(category.id)}
                onToggle={() => toggleCategory(category.id)}
              />
            ))}
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-line px-4 py-2.5 text-[11px] text-zinc-500">
        {searching ? `${total} matching` : `${total} components`} · drag onto the canvas
      </div>
    </aside>
  );
};
