/**
 * Node selector filters used by the attack catalog (public/attack_json/at.json).
 *
 * A filter is a comma-separated list of `key:value` clauses, for example
 * `type:api_server,type:web_server`. A node matches when it matches ANY clause.
 * An empty filter matches every node. Unknown keys match nothing rather than
 * everything, so a typo in the catalog cannot silently widen a selector.
 */

export interface NodeSelectorClause {
  key: string;
  value: string;
}

export interface SelectableNode {
  id: string;
  data: {
    type?: string;
    component_type?: string;
    category?: string;
    name?: string;
  };
}

export function parseNodeSelectorFilter(filter: string | null | undefined): NodeSelectorClause[] {
  if (!filter) return [];
  return filter
    .split(',')
    .map((clause) => clause.trim())
    .filter(Boolean)
    .map((clause) => {
      const separator = clause.indexOf(':');
      if (separator === -1) {
        // A bare value is shorthand for a type filter.
        return { key: 'type', value: clause.toLowerCase() };
      }
      return {
        key: clause.slice(0, separator).trim().toLowerCase(),
        value: clause.slice(separator + 1).trim().toLowerCase(),
      };
    })
    .filter((clause) => clause.value.length > 0);
}

function clauseMatches(node: SelectableNode, clause: NodeSelectorClause): boolean {
  const { type, component_type: componentType, category } = node.data;
  switch (clause.key) {
    case 'type':
      return (
        (componentType ?? '').toLowerCase() === clause.value ||
        (type ?? '').toLowerCase() === clause.value
      );
    case 'category':
      return (category ?? '').toLowerCase() === clause.value;
    default:
      return false;
  }
}

export function nodeMatchesFilter(
  node: SelectableNode,
  filter: string | null | undefined
): boolean {
  const clauses = parseNodeSelectorFilter(filter);
  if (clauses.length === 0) return true;
  return clauses.some((clause) => clauseMatches(node, clause));
}

export function filterNodesBySelector<T extends SelectableNode>(
  nodes: readonly T[],
  filter: string | null | undefined
): T[] {
  return nodes.filter((node) => nodeMatchesFilter(node, filter));
}

/** Human-readable option label: the node's name, with its component type for context. */
export function nodeOptionLabel(node: SelectableNode): string {
  const kind = node.data.component_type || node.data.type;
  const name = node.data.name?.trim() || node.id;
  return kind ? `${name} (${kind.replace(/_/g, ' ')})` : name;
}
