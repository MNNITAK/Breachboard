/**
 * Canvas node: a compact card with a category-coloured icon tile, the component name and its type.
 */

'use client';

import React from 'react';
import { Handle, Position, NodeProps } from 'reactflow';
import { CustomNodeData } from '../../types';
import { categoryColor, componentIcon, typeLabel } from '../../utils/componentVisuals';

const HANDLE_CLASS =
  'insightx-handle !h-2.5 !w-2.5 !rounded-full !border-2 !border-[#0e1015] !bg-zinc-400 hover:!bg-indigo-400';

export const CustomNode: React.FC<NodeProps<CustomNodeData>> = ({ data, isConnectable, selected }) => {
  const type = data.component_type || data.type;
  const color = categoryColor(data.category);
  const icon = componentIcon(type, data.category);

  return (
    <div
      className={`group relative w-[216px] rounded-xl border bg-surface-2 transition-[border-color,box-shadow] duration-150 ${
        selected
          ? 'border-indigo-400/70 shadow-[0_0_0_3px_rgb(99_102_241/0.22),0_10px_30px_-10px_rgb(0_0_0/0.8)]'
          : 'border-line-strong shadow-[0_8px_24px_-12px_rgb(0_0_0/0.8)] hover:border-white/25'
      }`}
    >
      {/* category accent */}
      <div className="absolute inset-y-3 left-0 w-[2px] rounded-full" style={{ background: color.hex }} />

      <Handle type="target" position={Position.Top} id="top" isConnectable={isConnectable} className={HANDLE_CLASS} />
      <Handle type="target" position={Position.Left} id="left" isConnectable={isConnectable} className={HANDLE_CLASS} />

      <div className="flex items-center gap-3 px-3.5 py-3">
        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ring-1 ${color.tile}`}>
          {React.createElement(icon, { className: `h-[18px] w-[18px] ${color.text}` })}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-semibold leading-5 text-zinc-50">{data.name}</div>
          <div className="truncate text-[11px] leading-4 text-zinc-500">{typeLabel(type)}</div>
        </div>
        {data.configured && (
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" title="Configured" aria-label="Configured" />
        )}
      </div>

      <Handle type="source" position={Position.Right} id="right" isConnectable={isConnectable} className={HANDLE_CLASS} />
      <Handle type="source" position={Position.Bottom} id="bottom" isConnectable={isConnectable} className={HANDLE_CLASS} />
    </div>
  );
};
