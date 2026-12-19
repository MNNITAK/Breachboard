/**
 * Pure rules for creating connections on the canvas.
 */

export interface EdgeEndpoints {
  source: string;
  target: string;
}

export type ConnectionRejection = 'missing-endpoint' | 'self-connection' | 'duplicate';

/** True when an edge with the same source and target already exists. */
export function isDuplicateEdge(
  existingEdges: readonly EdgeEndpoints[],
  source: string,
  target: string
): boolean {
  return existingEdges.some((edge) => edge.source === source && edge.target === target);
}

/**
 * Decide whether a new connection may be created.
 * Returns null when the connection is allowed, otherwise the reason it is not.
 * A reverse connection (B to A when A to B exists) is allowed: direction matters
 * in an architecture diagram.
 */
export function validateConnection(
  existingEdges: readonly EdgeEndpoints[],
  source: string | null | undefined,
  target: string | null | undefined
): ConnectionRejection | null {
  if (!source || !target) return 'missing-endpoint';
  if (source === target) return 'self-connection';
  if (isDuplicateEdge(existingEdges, source, target)) return 'duplicate';
  return null;
}

export const CONNECTION_REJECTION_MESSAGES: Record<ConnectionRejection, string> = {
  'missing-endpoint': 'A connection needs both a source and a target.',
  'self-connection': 'A component cannot be connected to itself.',
  duplicate: 'These components are already connected in that direction.',
};
