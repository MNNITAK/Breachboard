/**
 * Zones and trust boundaries.
 *
 * A zone is a resizable frame on the canvas (React Flow node of type "zone").
 * Components are not parented to frames; membership is geometric: a component
 * belongs to the smallest trust-zone frame containing its centre. Location
 * frames (region, availability zone) group components without changing trust.
 *
 * Membership is written into each component's properties when the diagram is
 * sent for analysis (`zone`, `trust_level`, `region`, `availability_zone`), and
 * the frames themselves travel as `network_zones`, so the backend's trust
 * boundary rules can see them.
 *
 * Everything here is pure, so it can be unit-tested without a browser.
 */

import type { Node } from 'reactflow';
import type { CustomNodeData, NetworkZone } from '../types';
import { ZONE_KINDS } from '../catalog/taxonomy';

export const ZONE_NODE_TYPE = 'zone';
export const ZONE_CATEGORY = 'zone';
export const DEFAULT_ZONE_SIZE = { width: 520, height: 320 };
/** Fallback size of a component card before React Flow has measured it */
const COMPONENT_SIZE = { width: 216, height: 64 };

/** Properties written by zone assignment; recomputed on every conversion. */
const ASSIGNED_KEYS = ['zone', 'zone_name', 'trust_level', 'region', 'availability_zone'] as const;
const ASSIGNED_MARKER = 'zone_assigned_by';

type FlowNode = Node<CustomNodeData>;

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function isZoneNode(node: Pick<FlowNode, 'type'>): boolean {
  return node.type === ZONE_NODE_TYPE;
}

export function isZoneKind(kind: unknown): kind is string {
  return typeof kind === 'string' && Object.prototype.hasOwnProperty.call(ZONE_KINDS, kind);
}

/** Trust 0 (untrusted) ... 4 (restricted); null for location frames. */
export function zoneTrust(kind: string): number | null {
  return isZoneKind(kind) ? ZONE_KINDS[kind].trust : null;
}

export function isLocationKind(kind: string): boolean {
  return isZoneKind(kind) && ZONE_KINDS[kind].trust === null;
}

/** The legacy three-level label kept in NetworkZone.trust_level */
export function trustLabel(trust: number | null): NetworkZone['trust_level'] {
  if (trust === null || trust >= 3) return 'high';
  return trust <= 1 ? 'low' : 'medium';
}

function numeric(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return undefined;
}

export function zoneRect(node: FlowNode): Rect {
  return {
    x: node.position.x,
    y: node.position.y,
    width: numeric(node.width) ?? numeric(node.style?.width) ?? DEFAULT_ZONE_SIZE.width,
    height: numeric(node.height) ?? numeric(node.style?.height) ?? DEFAULT_ZONE_SIZE.height,
  };
}

function componentCentre(node: FlowNode): { x: number; y: number } {
  const width = numeric(node.width) ?? COMPONENT_SIZE.width;
  const height = numeric(node.height) ?? COMPONENT_SIZE.height;
  return { x: node.position.x + width / 2, y: node.position.y + height / 2 };
}

function contains(rect: Rect, point: { x: number; y: number }): boolean {
  return point.x >= rect.x && point.x <= rect.x + rect.width && point.y >= rect.y && point.y <= rect.y + rect.height;
}

function containsRect(outer: Rect, inner: Rect): boolean {
  return (
    inner.x >= outer.x &&
    inner.y >= outer.y &&
    inner.x + inner.width <= outer.x + outer.width &&
    inner.y + inner.height <= outer.y + outer.height
  );
}

export function createZoneNode(kind: string, position: { x: number; y: number }, id?: string): FlowNode {
  const zoneId = id ?? `zone-${kind}-${Date.now()}`;
  const label = isZoneKind(kind) ? ZONE_KINDS[kind].label : kind;
  return {
    id: zoneId,
    type: ZONE_NODE_TYPE,
    position,
    style: { ...DEFAULT_ZONE_SIZE },
    data: {
      id: zoneId,
      type: kind,
      component_type: kind,
      name: label,
      icon: '',
      description: '',
      category: ZONE_CATEGORY,
      properties: {},
    },
  };
}

export interface ZoneAssignment {
  zone?: string;
  zone_name?: string;
  trust_level?: number;
  region?: string;
  availability_zone?: string;
}

/** Smallest frame of the given kind filter that contains the point. */
function innermost(frames: FlowNode[], point: { x: number; y: number }, predicate: (kind: string) => boolean) {
  let best: { node: FlowNode; area: number } | null = null;
  for (const frame of frames) {
    if (!predicate(frame.data.type)) continue;
    const rect = zoneRect(frame);
    if (!contains(rect, point)) continue;
    const area = rect.width * rect.height;
    if (!best || area < best.area) best = { node: frame, area };
  }
  return best?.node;
}

/** Which frames each component sits in. */
export function assignZones(nodes: readonly FlowNode[]): Map<string, ZoneAssignment> {
  const frames = nodes.filter(isZoneNode);
  const result = new Map<string, ZoneAssignment>();
  for (const node of nodes) {
    if (isZoneNode(node)) continue;
    const centre = componentCentre(node);
    const assignment: ZoneAssignment = {};
    const trustFrame = innermost(frames, centre, (kind) => isZoneKind(kind) && !isLocationKind(kind));
    if (trustFrame) {
      assignment.zone = trustFrame.data.type;
      assignment.zone_name = trustFrame.data.name;
      assignment.trust_level = zoneTrust(trustFrame.data.type) ?? undefined;
    }
    const region = innermost(frames, centre, (kind) => kind === 'region');
    if (region) assignment.region = region.data.name;
    const az = innermost(frames, centre, (kind) => kind === 'availability_zone');
    if (az) assignment.availability_zone = az.data.name;
    result.set(node.id, assignment);
  }
  return result;
}

/**
 * A component's properties with its zone membership applied. Values a user typed
 * themselves are kept when the component is outside every frame; values written
 * by an earlier assignment are replaced.
 */
export function withZoneProperties(
  properties: Record<string, unknown> | undefined,
  assignment: ZoneAssignment | undefined
): Record<string, unknown> {
  const result: Record<string, unknown> = { ...(properties ?? {}) };
  if (result[ASSIGNED_MARKER] === 'frame') {
    for (const key of ASSIGNED_KEYS) delete result[key];
    delete result[ASSIGNED_MARKER];
  }
  if (assignment && Object.keys(assignment).length > 0) {
    for (const [key, value] of Object.entries(assignment)) {
      if (value !== undefined) result[key] = value;
    }
    result[ASSIGNED_MARKER] = 'frame';
  }
  return result;
}

/** The frames as `network_zones` entries, with the ids of the components inside each. */
export function networkZones(nodes: readonly FlowNode[]): NetworkZone[] {
  const components = nodes.filter((node) => !isZoneNode(node));
  return nodes.filter(isZoneNode).map((frame) => {
    const rect = zoneRect(frame);
    const kind = frame.data.type;
    const trust = zoneTrust(kind);
    return {
      zone_id: frame.id,
      name: frame.data.name,
      kind,
      trust_level: trustLabel(trust),
      trust,
      internet_facing: trust !== null && trust <= 1,
      bounds: rect,
      components: components.filter((node) => contains(rect, componentCentre(node))).map((node) => node.id),
    };
  });
}

/** Rebuild frames from saved `network_zones`. Entries without a kind and bounds are not frames. */
export function zoneNodesFromNetworkZones(zones: readonly NetworkZone[] | undefined): FlowNode[] {
  return (zones ?? [])
    .filter((zone) => isZoneKind(zone.kind) && zone.bounds)
    .map((zone) => {
      const node = createZoneNode(zone.kind as string, { x: zone.bounds!.x, y: zone.bounds!.y }, zone.zone_id);
      node.style = { width: zone.bounds!.width, height: zone.bounds!.height };
      node.data = { ...node.data, name: zone.name || node.data.name };
      return node;
    });
}

/**
 * Nodes that move with a frame: components whose centre is inside it and
 * smaller frames that lie entirely inside it.
 */
export function zoneMembers(frame: FlowNode, nodes: readonly FlowNode[]): FlowNode[] {
  const rect = zoneRect(frame);
  return nodes.filter((node) => {
    if (node.id === frame.id) return false;
    if (isZoneNode(node)) return containsRect(rect, zoneRect(node));
    return contains(rect, componentCentre(node));
  });
}

/** Frames first (largest first, so nested frames draw on top of their parents), then components. */
export function zonesFirst(nodes: readonly FlowNode[]): FlowNode[] {
  const area = (node: FlowNode) => {
    const rect = zoneRect(node);
    return rect.width * rect.height;
  };
  const frames = nodes.filter(isZoneNode).sort((a, b) => area(b) - area(a));
  return [...frames, ...nodes.filter((node) => !isZoneNode(node))];
}

export interface ZoneStyle {
  border: string;
  fill: string;
  text: string;
  dashed: boolean;
}

/** Colour by trust: red for the internet, amber at the edge, blue inside, violet for data, green for management. */
export function zoneStyle(kind: string): ZoneStyle {
  const trust = zoneTrust(kind);
  if (trust === null) return { border: 'rgb(161 161 170 / 0.45)', fill: 'rgb(161 161 170 / 0.025)', text: '#a1a1aa', dashed: true };
  if (trust === 0) return { border: 'rgb(248 113 113 / 0.55)', fill: 'rgb(248 113 113 / 0.05)', text: '#fca5a5', dashed: true };
  if (trust === 1) return { border: 'rgb(251 191 36 / 0.55)', fill: 'rgb(251 191 36 / 0.045)', text: '#fcd34d', dashed: false };
  if (trust === 2) return { border: 'rgb(96 165 250 / 0.5)', fill: 'rgb(96 165 250 / 0.04)', text: '#93c5fd', dashed: false };
  if (kind === 'data_subnet') return { border: 'rgb(167 139 250 / 0.55)', fill: 'rgb(167 139 250 / 0.05)', text: '#c4b5fd', dashed: false };
  return { border: 'rgb(52 211 153 / 0.5)', fill: 'rgb(52 211 153 / 0.04)', text: '#6ee7b7', dashed: false };
}

export const TRUST_NAMES = ['Untrusted', 'Low trust', 'Internal', 'Sensitive', 'Restricted'];
