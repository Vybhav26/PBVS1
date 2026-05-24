import * as fs from 'fs';
import * as path from 'path';

import { parseFile } from '../parser';

import { classifyNode } from '../parser/classifier';

import { detectLanguage, toRelativePath } from '../parser/resolver';

import { discoverProjectFiles } from '../indexing';

import { GraphData, GraphEdge, GraphNode, GraphPatch, ParseResult } from '../types';



export async function buildGraph(

  projectRoot: string,

  excludePatterns: string[],

  includePatterns: string[],

  maxFiles: number

): Promise<GraphData> {

  const files = await discoverProjectFiles(projectRoot, includePatterns, excludePatterns, maxFiles);



  const knownFiles = new Set(files);

  const parseResults: ParseResult[] = [];



  for (const filePath of files) {

    try {

      const content = fs.readFileSync(filePath, 'utf8');

      parseResults.push(parseFile(filePath, content, projectRoot, knownFiles));

    } catch {

      // Skip unreadable files

    }

  }



  return assembleGraph(parseResults, projectRoot);

}



export function assembleGraph(parseResults: ParseResult[], projectRoot: string): GraphData {

  const nodeMap = new Map<string, GraphNode>();

  const edges: GraphEdge[] = [];

  const importCounts = new Map<string, number>();



  for (const result of parseResults) {

    const relativePath = toRelativePath(result.filePath, projectRoot);

    nodeMap.set(result.filePath, {

      id: result.filePath,

      label: path.basename(result.filePath),

      relativePath,

      type: 'util',

      importCount: 0,

      exportCount: result.imports.length,

      language: detectLanguage(result.filePath),

    });

  }



  for (const result of parseResults) {

    for (const imp of result.imports) {

      const targetId = imp.isExternal ? `external:${imp.source}` : imp.resolvedPath;



      if (!nodeMap.has(targetId)) {

        nodeMap.set(targetId, {

          id: targetId,

          label: imp.isExternal ? imp.source : path.basename(targetId),

          relativePath: imp.isExternal ? imp.source : toRelativePath(targetId, projectRoot),

          type: 'external',

          importCount: 0,

          exportCount: 0,

          language: detectLanguage(result.filePath),

        });

      }



      importCounts.set(targetId, (importCounts.get(targetId) ?? 0) + 1);



      edges.push({

        id: `${result.filePath}__${targetId}`,

        source: result.filePath,

        target: targetId,

        importedNames: imp.importedNames,

      });

    }

  }



  for (const [id, node] of nodeMap) {

    node.importCount = importCounts.get(id) ?? 0;

    node.type = classifyNode(id, node.relativePath, node.importCount, id.startsWith('external:'));

  }



  const langSet = new Set(parseResults.map((r) => detectLanguage(r.filePath)));

  const jsLangs = new Set(['js', 'jsx', 'mjs', 'cjs']);

  const tsLangs = new Set(['ts', 'tsx']);

  const onlyJs = [...langSet].every((l) => jsLangs.has(l));

  const onlyTs = [...langSet].every((l) => tsLangs.has(l) || l === 'js' || l === 'jsx');



  let language: GraphData['meta']['language'] = 'mixed';

  if (langSet.size === 1) {

    const sole = [...langSet][0];

    language = jsLangs.has(sole) ? 'javascript' : tsLangs.has(sole) ? 'typescript' : 'mixed';

  } else if (onlyJs) {

    language = 'javascript';

  } else if (onlyTs) {

    language = 'typescript';

  }



  return {

    nodes: [...nodeMap.values()],

    edges,

    meta: {

      projectRoot,

      fileCount: parseResults.length,

      builtAt: Date.now(),

      language,

      languages: [...langSet].sort(),

    },

  };

}



export function patchGraphForFile(

  graph: GraphData,

  parseResult: ParseResult

): GraphPatch {

  const remainingEdges = graph.edges.filter((e) => e.source !== parseResult.filePath);

  const removedEdgeIds = graph.edges

    .filter((e) => e.source === parseResult.filePath)

    .map((e) => e.id);



  const partial = assembleGraph(

    [

      ...graph.nodes

        .filter((n) => !n.id.startsWith('external:') && n.id !== parseResult.filePath)

        .map((n) => ({

          filePath: n.id,

          imports: remainingEdges

            .filter((e) => e.source === n.id)

            .map((e) => ({

              source: e.target,

              resolvedPath: e.target,

              isExternal: e.target.startsWith('external:'),

              importedNames: e.importedNames,

            })),

          exports: [],

        })),

      parseResult,

    ],

    graph.meta.projectRoot

  );



  const oldNodeIds = new Set(graph.nodes.map((n) => n.id));

  const newNodeIds = new Set(partial.nodes.map((n) => n.id));



  const addedNodes = partial.nodes.filter((n) => !oldNodeIds.has(n.id));

  const removedNodeIds = graph.nodes

    .filter((n) => n.id === parseResult.filePath || !newNodeIds.has(n.id))

    .map((n) => n.id);



  const addedEdges = partial.edges.filter((e) => !graph.edges.some((old) => old.id === e.id));

  const updated = partial.nodes.filter((n) => oldNodeIds.has(n.id));



  return {

    added: { nodes: addedNodes, edges: addedEdges },

    removed: { nodeIds: removedNodeIds, edgeIds: removedEdgeIds },

    updated,

  };

}



export function applyPatch(graph: GraphData, patch: GraphPatch): GraphData {

  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));



  for (const id of patch.removed.nodeIds) {

    nodeMap.delete(id);

  }



  for (const node of patch.added.nodes) {

    nodeMap.set(node.id, node);

  }



  for (const node of patch.updated) {

    nodeMap.set(node.id, node);

  }



  const removedEdgeIds = new Set(patch.removed.edgeIds);

  let edges = graph.edges.filter((e) => !removedEdgeIds.has(e.id));

  edges = edges.filter((e) => nodeMap.has(e.source) && nodeMap.has(e.target));

  edges.push(...patch.added.edges.filter((e) => nodeMap.has(e.source) && nodeMap.has(e.target)));



  return {

    nodes: [...nodeMap.values()],

    edges,

    meta: { ...graph.meta, builtAt: Date.now() },

  };

}


