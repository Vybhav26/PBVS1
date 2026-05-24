import { GraphData, NodeInfoPayload, RiskScore } from '../types';

export function getUpstream(nodeId: string, graph: GraphData): string[] {
  return graph.edges.filter((e) => e.target === nodeId).map((e) => e.source);
}

export function getDownstream(nodeId: string, graph: GraphData): string[] {
  return graph.edges.filter((e) => e.source === nodeId).map((e) => e.target);
}

export function getImpact(nodeId: string, graph: GraphData): string[] {
  const visited = new Set<string>();
  const queue = [nodeId];

  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const upstream of getUpstream(current, graph)) {
      if (!visited.has(upstream)) {
        visited.add(upstream);
        queue.push(upstream);
      }
    }
  }

  return [...visited];
}

export function getRiskScore(nodeId: string, graph: GraphData): RiskScore {
  const node = graph.nodes.find((n) => n.id === nodeId);
  if (!node) {
    return 'low';
  }

  const fanIn = node.importCount;
  if (fanIn >= 20) return 'critical';
  if (fanIn >= 10) return 'high';
  if (fanIn >= 5) return 'medium';
  return 'low';
}

export function detectCycles(graph: GraphData): string[][] {
  const adjacency = new Map<string, string[]>();
  for (const edge of graph.edges) {
    if (edge.target.startsWith('external:')) continue;
    const list = adjacency.get(edge.source) ?? [];
    list.push(edge.target);
    adjacency.set(edge.source, list);
  }

  const cycles: string[][] = [];
  const visited = new Set<string>();
  const stack = new Set<string>();
  const path: string[] = [];

  function dfs(node: string): void {
    visited.add(node);
    stack.add(node);
    path.push(node);

    for (const neighbor of adjacency.get(node) ?? []) {
      if (!visited.has(neighbor)) {
        dfs(neighbor);
      } else if (stack.has(neighbor)) {
        const start = path.indexOf(neighbor);
        if (start >= 0) {
          cycles.push(path.slice(start).concat(neighbor));
        }
      }
    }

    path.pop();
    stack.delete(node);
  }

  for (const node of graph.nodes) {
    if (node.id.startsWith('external:')) continue;
    if (!visited.has(node.id)) {
      dfs(node.id);
    }
  }

  return cycles;
}

export function buildNodeInfo(nodeId: string, graph: GraphData): NodeInfoPayload | null {
  const node = graph.nodes.find((n) => n.id === nodeId);
  if (!node) {
    return null;
  }

  const upstream = getUpstream(nodeId, graph);
  const downstream = getDownstream(nodeId, graph);

  const labelOf = (id: string) => graph.nodes.find((n) => n.id === id)?.label ?? id;

  return {
    nodeId,
    label: node.label,
    relativePath: node.relativePath,
    type: node.type,
    language: node.language,
    riskScore: getRiskScore(nodeId, graph),
    upstream: upstream.map(labelOf),
    downstream: downstream.map(labelOf),
    imports: downstream.map(labelOf),
    importedBy: upstream.map(labelOf),
  };
}

export function getHighRiskNodes(graph: GraphData): string[] {
  return graph.nodes
    .filter((n) => {
      const score = getRiskScore(n.id, graph);
      return score === 'high' || score === 'critical';
    })
    .map((n) => n.label);
}
