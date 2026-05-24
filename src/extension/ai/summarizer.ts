import { GraphData, GraphSummary } from '../types';
import { detectCycles, getDownstream, getHighRiskNodes, getUpstream } from '../graph/analyzer';

const MAX_NODES = 80;
const MAX_NEIGHBORS = 5;

export function summarizeGraph(graph: GraphData): GraphSummary {
  const cycles = detectCycles(graph);
  const highRiskNodes = getHighRiskNodes(graph);

  const sorted = [...graph.nodes]
    .filter((n) => !n.id.startsWith('external:'))
    .sort((a, b) => b.importCount - a.importCount)
    .slice(0, MAX_NODES);

  const nodes = sorted.map((node) => {
    const upstream = getUpstream(node.id, graph).slice(0, MAX_NEIGHBORS);
    const downstream = getDownstream(node.id, graph).slice(0, MAX_NEIGHBORS);

    const labelOf = (id: string) => graph.nodes.find((n) => n.id === id)?.label ?? id;

    return {
      label: node.label,
      type: node.type,
      importCount: node.importCount,
      importsFrom: downstream.map(labelOf),
      importedBy: upstream.map(labelOf),
    };
  });

  return {
    totalFiles: graph.meta.fileCount,
    nodes,
    cycles: cycles.map((cycle) => cycle.map((id) => graph.nodes.find((n) => n.id === id)?.label ?? id)),
    highRiskNodes,
  };
}
