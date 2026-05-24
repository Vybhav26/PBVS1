export interface ImportEntry {
  source: string;
  resolvedPath: string;
  isExternal: boolean;
  importedNames: string[];
}

export interface ParseResult {
  filePath: string;
  imports: ImportEntry[];
  exports: string[];
}

export type NodeType = 'entry' | 'service' | 'util' | 'component' | 'config' | 'external';
export type FileLanguage = string;

export interface GraphNode {
  id: string;
  label: string;
  relativePath: string;
  type: NodeType;
  importCount: number;
  exportCount: number;
  language: FileLanguage;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  importedNames: string[];
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
  meta: {
    projectRoot: string;
    fileCount: number;
    builtAt: number;
    language: 'typescript' | 'javascript' | 'mixed';
    languages: string[];
  };
}

export interface GraphSummary {
  totalFiles: number;
  nodes: Array<{
    label: string;
    type: string;
    importCount: number;
    importsFrom: string[];
    importedBy: string[];
  }>;
  cycles: string[][];
  highRiskNodes: string[];
}

export interface NodeInfoPayload {
  nodeId: string;
  label: string;
  relativePath: string;
  type: NodeType;
  language: FileLanguage;
  riskScore: RiskScore;
  upstream: string[];
  downstream: string[];
  imports: string[];
  importedBy: string[];
}

export type RiskScore = 'low' | 'medium' | 'high' | 'critical';

export interface GraphPatch {
  added: { nodes: GraphNode[]; edges: GraphEdge[] };
  removed: { nodeIds: string[]; edgeIds: string[] };
  updated: GraphNode[];
}

export interface WebviewMessage {
  type: string;
  payload?: unknown;
}

export interface AIMessage {
  role: 'user' | 'assistant';
  content: string;
}
