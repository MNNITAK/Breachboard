/**
 * A zone / trust-boundary frame on the canvas. Only its header and resize
 * handles take pointer events, so connections and components inside stay
 * clickable (see `.react-flow__node-zone` in globals.css).
 */

'use client';

import React, { createContext, memo, useContext, useState } from 'react';
import { NodeProps, NodeResizer } from 'reactflow';
import { ShieldCheck, ShieldAlert, ShieldHalf, MapPin, Globe } from 'lucide-react';
import type { CustomNodeData } from '../../types';
import { ZONE_KINDS } from '../../catalog/taxonomy';
import { TRUST_NAMES, zoneStyle, zoneTrust } from '../../utils/zones';

export interface ZoneActions {
  update: (id: string, changes: { name?: string; kind?: string }) => void;
}

export const ZoneActionsContext = createContext<ZoneActions | null>(null);

function trustIcon(kind: string) {
  const trust = zoneTrust(kind);
  if (kind === 'internet') return Globe;
  if (trust === null) return MapPin;
  if (trust <= 1) return ShieldAlert;
  if (trust === 2) return ShieldHalf;
  return ShieldCheck;
}

function ZoneNodeComponent({ id, data, selected }: NodeProps<CustomNodeData>) {
  const actions = useContext(ZoneActionsContext);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(data.name);
  const kind = data.type;
  const style = zoneStyle(kind);
  const trust = zoneTrust(kind);

  const commit = () => {
    setEditing(false);
    const name = draft.trim();
    if (name && name !== data.name) actions?.update(id, { name });
    else setDraft(data.name);
  };

  return (
    <>
      <NodeResizer
        isVisible={selected}
        minWidth={240}
        minHeight={140}
        color={style.text}
        lineClassName="zone-resize-line"
        handleClassName="zone-resize-handle"
      />
      <div
        className="h-full w-full rounded-2xl"
        style={{
          border: `1.5px ${style.dashed ? 'dashed' : 'solid'} ${selected ? style.text : style.border}`,
          background: style.fill,
        }}
        data-zone-kind={kind}
      >
        <div
          className="zone-header absolute left-0 top-0 flex max-w-full -translate-y-1/2 items-center gap-1.5 rounded-md border bg-surface px-2 py-1 text-[11px] font-medium shadow-sm"
          style={{ borderColor: style.border, color: style.text, marginLeft: 14 }}
          onDoubleClick={() => {
            setDraft(data.name);
            setEditing(true);
          }}
          title="Drag to move the zone and everything in it. Double-click to rename."
        >
          {React.createElement(trustIcon(kind), { className: 'h-3.5 w-3.5 shrink-0' })}
          {editing ? (
            <input
              autoFocus
              aria-label="Zone name"
              className="nodrag w-40 rounded bg-surface-2 px-1 text-[11px] text-zinc-100 outline-none ring-1 ring-line-strong"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onBlur={commit}
              onKeyDown={(event) => {
                if (event.key === 'Enter') commit();
                if (event.key === 'Escape') {
                  setDraft(data.name);
                  setEditing(false);
                }
              }}
            />
          ) : (
            <span className="truncate">{data.name}</span>
          )}
          <span className="shrink-0 font-normal text-zinc-500">
            · {trust === null ? 'Location' : TRUST_NAMES[trust]}
          </span>
          {selected && actions && (
            <select
              aria-label="Zone type"
              className="nodrag ml-1 rounded border border-line bg-surface-2 px-1 py-0.5 text-[11px] text-zinc-300"
              value={kind}
              onChange={(event) => actions.update(id, { kind: event.target.value })}
            >
              {Object.entries(ZONE_KINDS).map(([value, entry]) => (
                <option key={value} value={value}>
                  {entry.label}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>
    </>
  );
}

export const ZoneNode = memo(ZoneNodeComponent);
