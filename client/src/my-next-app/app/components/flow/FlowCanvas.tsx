/**
 * Main React Flow Canvas Component
 * Handles the drag-and-drop functionality, node management, and connections
 */

'use client';

import React, { useCallback, useMemo, useState, useRef } from 'react';
import ReactFlow, {
  Node,
  XYPosition,
  Edge,
  addEdge,
  useNodesState,
  useEdgesState,
  useReactFlow,
  Connection,
  ReactFlowProvider,
  Controls,
  Background,
  MiniMap,
  BackgroundVariant,
  SelectionMode,
  MarkerType,
  OnConnect,
  Panel
} from 'reactflow';
import 'reactflow/dist/style.css';

import { CustomNode as CustomNodeComponent } from './CustomNode';
import { ZoneActionsContext, ZoneNode, type ZoneActions } from './ZoneNode';
import { createZoneNode, isZoneKind, isZoneNode, zoneMembers, zonesFirst } from '../../utils/zones';
import { ZONE_KINDS } from '../../catalog/taxonomy';
import { CustomNodeData, CustomEdgeData } from '../../types';
import { createNodeFromComponent, calculateOptimalPosition } from '../../utils/flowUtils';
import { CONNECTION_REJECTION_MESSAGES, validateConnection } from '../../utils/connectionRules';
import { useComponentRegistry } from '../../utils/componentRegistry';
import { categoryColor } from '../../utils/componentVisuals';
import { Button } from '../ui/button';
import { Boxes, Cable, Delete, LayoutTemplate, MousePointer2, Sparkles } from 'lucide-react';

interface FlowCanvasProps {
  className?: string;
  nodes?: Node<CustomNodeData>[];
  edges?: Edge<CustomEdgeData>[];
  onNodeSelect?: (node: Node<CustomNodeData> | null) => void;
  onEdgeSelect?: (edge: Edge<CustomEdgeData> | null) => void;
  onArchitectureChange?: (nodes: Node<CustomNodeData>[], edges: Edge<CustomEdgeData>[]) => void;
  /** Set false while a modal is open so Delete/Backspace cannot remove the selection behind it. */
  deleteEnabled?: boolean;
  /** Called with a user-facing reason when a connection attempt is refused. */
  onConnectionRejected?: (message: string) => void;
  updateNodeRef?: React.MutableRefObject<((nodeId: string, data: Partial<CustomNodeData>) => void) | null>;
  /** Empty-state shortcuts */
  onOpenTemplates?: () => void;
  onOpenQuickStart?: () => void;
}

const DELETE_KEYS = ['Backspace', 'Delete'];

const EDGE_COLOR = '#52525b';
const EDGE_COLOR_SELECTED = '#a5b4fc';
const EDGE_MARKER = { type: MarkerType.ArrowClosed, color: EDGE_COLOR, width: 16, height: 16 };
const EDGE_MARKER_SELECTED = { ...EDGE_MARKER, color: EDGE_COLOR_SELECTED };

// Stable references: React Flow warns when these change identity between renders
const nodeTypes = { custom: CustomNodeComponent, zone: ZoneNode };

/**
 * Main Flow Canvas Component
 */
export const FlowCanvas: React.FC<FlowCanvasProps> = ({
  className = '',
  nodes: externalNodes,
  edges: externalEdges,
  onNodeSelect,
  onEdgeSelect,
  onArchitectureChange,
  onConnectionRejected,
  deleteEnabled = true,
  updateNodeRef,
  onOpenTemplates,
  onOpenQuickStart
}) => {
  const { getComponentByType } = useComponentRegistry();
  const { screenToFlowPosition, fitView } = useReactFlow();
  const [nodes, setNodes, onNodesChange] = useNodesState<CustomNodeData>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<CustomEdgeData>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);

  // The parent and the canvas each hold a copy of the graph. `synced*` is the
  // version both sides agree on; `awaiting*` is a parent push that the canvas
  // state has not rendered yet. Together they stop the two copies echoing
  // changes back and forth, and stop a stale canvas state overwriting a push.
  const syncedNodes = useRef<Node<CustomNodeData>[] | undefined>(undefined);
  const syncedEdges = useRef<Edge<CustomEdgeData>[] | undefined>(undefined);
  const awaitingNodes = useRef<Node<CustomNodeData>[] | null>(null);
  const awaitingEdges = useRef<Edge<CustomEdgeData>[] | null>(null);

  // Parent -> canvas
  React.useEffect(() => {
    if (externalNodes !== undefined && externalNodes !== syncedNodes.current) {
      // A whole new graph (template, load, generation, heal): frame it once it has rendered.
      const previousIds = new Set((syncedNodes.current ?? []).map((node) => node.id));
      const replaced = externalNodes.length > 0 && !externalNodes.some((node) => previousIds.has(node.id));
      if (replaced) {
        setTimeout(() => fitView({ padding: 0.15, maxZoom: 1, duration: 350 }), 60);
      }
      syncedNodes.current = externalNodes;
      awaitingNodes.current = externalNodes;
      setNodes(externalNodes);
    }
  }, [externalNodes, setNodes, fitView]);

  React.useEffect(() => {
    if (externalEdges !== undefined && externalEdges !== syncedEdges.current) {
      syncedEdges.current = externalEdges;
      awaitingEdges.current = externalEdges;
      setEdges(externalEdges);
    }
  }, [externalEdges, setEdges]);

  // Canvas -> parent. Runs for every change, including the canvas becoming empty.
  React.useEffect(() => {
    if (awaitingNodes.current) {
      if (nodes !== awaitingNodes.current) return;
      awaitingNodes.current = null;
    }
    if (awaitingEdges.current) {
      if (edges !== awaitingEdges.current) return;
      awaitingEdges.current = null;
    }
    if (nodes === syncedNodes.current && edges === syncedEdges.current) return;
    syncedNodes.current = nodes;
    syncedEdges.current = edges;
    onArchitectureChange?.(nodes, edges);
  }, [nodes, edges, onArchitectureChange]);

  // Handle node connection
  const onConnect: OnConnect = useCallback((connection: Connection) => {
    const rejection = validateConnection(edges, connection.source, connection.target);
    if (rejection) {
      onConnectionRejected?.(CONNECTION_REJECTION_MESSAGES[rejection]);
      return;
    }
    const source = connection.source as string;
    const target = connection.target as string;
    const id = `edge-${source}-${target}-${Date.now()}`;

    const newEdge: Edge<CustomEdgeData> = {
      id,
      source,
      target,
      sourceHandle: connection.sourceHandle,
      targetHandle: connection.targetHandle,
      type: 'smoothstep',
      markerEnd: EDGE_MARKER,
      data: {
        id,
        type: 'network',
        properties: {}
      }
    };

    setEdges(eds => addEdge(newEdge, eds));
  }, [edges, setEdges, onConnectionRejected]);

  // Handle node selection
  const handleNodeClick = useCallback((_event: React.MouseEvent, node: Node<CustomNodeData>) => {
    setSelectedNodeId(node.id);
    setSelectedEdgeId(null);
    // A zone frame is edited in place (name, type, size), not in the properties panel
    onNodeSelect?.(isZoneNode(node) ? null : node);
  }, [onNodeSelect]);

  // Moving a zone frame carries everything inside it
  const zoneDrag = useRef<{ id: string; start: XYPosition; members: Map<string, XYPosition> } | null>(null);

  const handleNodeDragStart = useCallback((_event: React.MouseEvent, node: Node<CustomNodeData>) => {
    if (!isZoneNode(node)) {
      zoneDrag.current = null;
      return;
    }
    const frame = nodes.find((candidate) => candidate.id === node.id) ?? node;
    // Nodes selected together with the frame are already moved by React Flow
    const members = zoneMembers(frame, nodes).filter((member) => !member.selected);
    zoneDrag.current = {
      id: node.id,
      start: { ...frame.position },
      members: new Map(members.map((member) => [member.id, { ...member.position }])),
    };
  }, [nodes]);

  const handleNodeDrag = useCallback((_event: React.MouseEvent, node: Node<CustomNodeData>) => {
    const drag = zoneDrag.current;
    if (!drag || drag.id !== node.id || drag.members.size === 0) return;
    const dx = node.position.x - drag.start.x;
    const dy = node.position.y - drag.start.y;
    setNodes((current) =>
      current.map((candidate) => {
        const origin = drag.members.get(candidate.id);
        return origin ? { ...candidate, position: { x: origin.x + dx, y: origin.y + dy } } : candidate;
      })
    );
  }, [setNodes]);

  const handleNodeDragStop = useCallback(() => {
    zoneDrag.current = null;
  }, []);

  const zoneActions = useMemo<ZoneActions>(() => ({
    update: (id, changes) => {
      setNodes((current) =>
        current.map((node) => {
          if (node.id !== id || !isZoneNode(node)) return node;
          const data = { ...node.data };
          if (changes.kind && isZoneKind(changes.kind) && changes.kind !== data.type) {
            // Keep a custom name; follow the type when the name was the old default
            const oldLabel = isZoneKind(data.type) ? ZONE_KINDS[data.type].label : '';
            if (data.name === oldLabel) data.name = ZONE_KINDS[changes.kind].label;
            data.type = changes.kind;
            data.component_type = changes.kind;
          }
          if (changes.name) data.name = changes.name;
          return { ...node, data };
        })
      );
    },
  }), [setNodes]);

  // Handle edge selection
  const handleEdgeClick = useCallback((_event: React.MouseEvent, edge: Edge<CustomEdgeData>) => {
    setSelectedEdgeId(edge.id);
    setSelectedNodeId(null);
    // Hand the parent the stored edge, not the restyled copy React Flow renders
    onEdgeSelect?.(edges.find(e => e.id === edge.id) ?? edge);
  }, [onEdgeSelect, edges]);

  // Handle canvas click (deselect)
  const handlePaneClick = useCallback(() => {
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    onNodeSelect?.(null);
    onEdgeSelect?.(null);
  }, [onNodeSelect, onEdgeSelect]);

  // Deleting happens through React Flow (Delete/Backspace on the selection; it
  // ignores key presses made inside inputs). These keep our selection in step.
  const handleNodesDelete = useCallback((deleted: Node[]) => {
    if (deleted.some(node => node.id === selectedNodeId)) {
      setSelectedNodeId(null);
      onNodeSelect?.(null);
    }
  }, [selectedNodeId, onNodeSelect]);

  const handleEdgesDelete = useCallback((deleted: Edge[]) => {
    if (deleted.some(edge => edge.id === selectedEdgeId)) {
      setSelectedEdgeId(null);
      onEdgeSelect?.(null);
    }
  }, [selectedEdgeId, onEdgeSelect]);

  // Handle drag over (required for drop)
  const handleDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  // Handle component drop
  const handleDrop = useCallback((event: React.DragEvent) => {
    event.preventDefault();

    const dragData = event.dataTransfer.getData('application/reactflow');
    if (!dragData) return;

    let parsed: { componentType?: string; componentConfig?: unknown; zoneKind?: string };
    try {
      parsed = JSON.parse(dragData);
    } catch {
      return; // Not one of our drags
    }

    // A zone frame: its top-left corner lands at the pointer
    if (isZoneKind(parsed.zoneKind)) {
      const pointer = screenToFlowPosition({ x: event.clientX, y: event.clientY });
      const zone = createZoneNode(parsed.zoneKind, { x: Math.round(pointer.x / 20) * 20, y: Math.round(pointer.y / 20) * 20 });
      setNodes(nds => zonesFirst([...nds, zone]));
      return;
    }

    // Only accept components the registry knows; never trust the dragged payload itself.
    const component = parsed.componentType ? getComponentByType(parsed.componentType) : undefined;
    if (!component) return;

    // Convert screen coordinates to canvas coordinates so the node lands under
    // the cursor at any pan or zoom, then centre it on the pointer.
    const pointer = screenToFlowPosition({ x: event.clientX, y: event.clientY });
    const position = calculateOptimalPosition(nodes, { x: pointer.x - 110, y: pointer.y - 40 });

    setNodes(nds => [...nds, createNodeFromComponent(component, position)]);
  }, [nodes, setNodes, getComponentByType, screenToFlowPosition]);

  // Handle node updates from properties panel
  const handleNodeUpdate = React.useCallback((nodeId: string, data: Partial<CustomNodeData>) => {
    setNodes(prevNodes =>
      prevNodes.map(node =>
        node.id === nodeId
          ? { ...node, data: { ...node.data, ...data } }
          : node
      )
    );
  }, [setNodes]);

  // Pass the update function to the parent via ref
  React.useEffect(() => {
    if (updateNodeRef) {
      updateNodeRef.current = handleNodeUpdate;
    }
  }, [handleNodeUpdate, updateNodeRef]);

  // Update node selection highlighting
  const nodesWithSelection = useMemo(() => {
    return nodes.map(node => ({
      ...node,
      selected: node.id === selectedNodeId
    }));
  }, [nodes, selectedNodeId]);

  // Update edge selection highlighting with gradient animated styling
  const edgesWithSelection = useMemo(() => {
    return edges.map(edge => {
      const selected = edge.id === selectedEdgeId;
      // Connections explicitly marked unencrypted are drawn dashed
      const encrypted = edge.data?.encrypted ?? edge.data?.properties?.encrypted;
      return {
        ...edge,
        selected,
        type: 'smoothstep',
        animated: false,
        markerEnd: selected ? EDGE_MARKER_SELECTED : EDGE_MARKER,
        style: {
          ...edge.style,
          stroke: selected ? EDGE_COLOR_SELECTED : EDGE_COLOR,
          strokeWidth: selected ? 2 : 1.5,
          strokeDasharray: encrypted === false ? '5 4' : undefined,
          opacity: 1
        }
      };
    });
  }, [edges, selectedEdgeId]);

  const componentCount = nodes.filter(node => !isZoneNode(node)).length;
  const zoneCount = nodes.length - componentCount;
  const connectionCount = edges.length;

  return (
    <div
      className={`h-full flex-1 bg-canvas ${className}`}
      onDrop={handleDrop}
      onDragOver={handleDragOver}
    >
      <ZoneActionsContext.Provider value={zoneActions}>
      <ReactFlow
        nodes={nodesWithSelection}
        edges={edgesWithSelection}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeClick={handleNodeClick}
        onNodeDragStart={handleNodeDragStart}
        onNodeDrag={handleNodeDrag}
        onNodeDragStop={handleNodeDragStop}
        elevateNodesOnSelect={false}
        onEdgeClick={handleEdgeClick}
        onPaneClick={handlePaneClick}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.15, maxZoom: 1 }}
        selectionMode={SelectionMode.Partial}
        multiSelectionKeyCode="shift"
        onNodesDelete={handleNodesDelete}
        onEdgesDelete={handleEdgesDelete}
        deleteKeyCode={deleteEnabled ? DELETE_KEYS : null}
        snapToGrid
        snapGrid={[20, 20]}
        attributionPosition="bottom-left"
        defaultViewport={{ x: 0, y: 0, zoom: 0.8 }}
        minZoom={0.1}
        maxZoom={2}
        nodesDraggable={true}
        nodesConnectable={true}
        elementsSelectable={true}
        connectOnClick={false}
        edgesUpdatable={true}
        edgesFocusable={true}
        style={{ background: 'transparent' }}
        connectionLineStyle={{ stroke: '#818cf8', strokeWidth: 2 }}
        defaultEdgeOptions={{ type: 'smoothstep', markerEnd: EDGE_MARKER, style: { stroke: EDGE_COLOR, strokeWidth: 1.5 } }}
      >
        <Background variant={BackgroundVariant.Dots} gap={22} size={1.2} color="#27272a" />

        <Controls showZoom showFitView showInteractive={false} position="bottom-left" />

        {nodes.length > 0 && (
          <MiniMap
            nodeColor={(node) => (isZoneNode(node) ? 'rgba(161, 161, 170, 0.12)' : categoryColor(node.data?.category).hex)}
            nodeStrokeWidth={0}
            nodeBorderRadius={6}
            maskColor="rgba(8, 9, 12, 0.72)"
            position="bottom-right"
            style={{ width: 168, height: 112 }}
            pannable
            zoomable
          />
        )}

        {nodes.length > 0 && (
          <Panel position="top-left">
            <div className="flex items-center gap-3 rounded-lg border border-line bg-surface/90 px-3 py-1.5 text-[12px] text-zinc-400 shadow-lg backdrop-blur">
              <span><span className="font-medium tabular-nums text-zinc-100">{componentCount}</span> components</span>
              <span className="h-3 w-px bg-line-strong" />
              <span><span className="font-medium tabular-nums text-zinc-100">{connectionCount}</span> connections</span>
              {zoneCount > 0 && (
                <>
                  <span className="h-3 w-px bg-line-strong" />
                  <span><span className="font-medium tabular-nums text-zinc-100">{zoneCount}</span> {zoneCount === 1 ? 'zone' : 'zones'}</span>
                </>
              )}
              {(selectedNodeId || selectedEdgeId) && (
                <>
                  <span className="h-3 w-px bg-line-strong" />
                  <span className="text-indigo-300">{selectedEdgeId ? 'Connection selected' : nodes.some(node => node.id === selectedNodeId && isZoneNode(node)) ? 'Zone selected' : 'Component selected'}</span>
                </>
              )}
            </div>
          </Panel>
        )}
      </ReactFlow>
      </ZoneActionsContext.Provider>

      {nodes.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
          <div className="pointer-events-auto w-full max-w-md rounded-2xl border border-line bg-surface/95 p-7 text-center shadow-2xl backdrop-blur">
            <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-accent-soft ring-1 ring-indigo-400/25">
              <Boxes className="h-5 w-5 text-indigo-300" />
            </div>
            <h3 className="text-[15px] font-semibold text-zinc-50">Start Building Your Architecture</h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-zinc-400">
              Drag components from the library, start from a template, or describe the system you want.
            </p>
            {(onOpenTemplates || onOpenQuickStart) && (
              <div className="mt-5 flex justify-center gap-2">
                {onOpenTemplates && (
                  <Button size="sm" variant="secondary" onClick={onOpenTemplates}>
                    <LayoutTemplate className="h-4 w-4" /> Browse templates
                  </Button>
                )}
                {onOpenQuickStart && (
                  <Button size="sm" onClick={onOpenQuickStart}>
                    <Sparkles className="h-4 w-4" /> Describe a system
                  </Button>
                )}
              </div>
            )}
            <div className="mt-6 grid grid-cols-3 gap-2 border-t border-line pt-5 text-[11px] text-zinc-500">
              <div className="flex flex-col items-center gap-1.5"><MousePointer2 className="h-4 w-4 text-zinc-400" />Drag to add</div>
              <div className="flex flex-col items-center gap-1.5"><Cable className="h-4 w-4 text-zinc-400" />Drag handles to connect</div>
              <div className="flex flex-col items-center gap-1.5"><Delete className="h-4 w-4 text-zinc-400" />Delete removes</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * Wrapped FlowCanvas with ReactFlowProvider
 */
export const FlowCanvasWrapper: React.FC<FlowCanvasProps> = (props) => {
  return (
    <ReactFlowProvider>
      <FlowCanvas {...props} />
    </ReactFlowProvider>
  );
};

