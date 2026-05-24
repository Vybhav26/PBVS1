import cytoscape from 'cytoscape';
import coseBilkent from 'cytoscape-cose-bilkent';
import { sendMessage } from './bridge.js';

cytoscape.use(coseBilkent);

const NODE_COLORS = {
  entry: '#569cd6',
  service: '#6dbf6d',
  util: '#dcb67a',
  component: '#4ec9b0',
  config: '#888888',
  external: '#a78bfa',
};

let cy = null;

export function initGraph(container) {
  cy = cytoscape({
    container,
    style: [
      {
        selector: 'node',
        style: {
          label: 'data(label)',
          'background-color': 'data(color)',
          color: '#cccccc',
          'font-size': 10,
          'text-valign': 'bottom',
          'text-margin-y': 6,
          width: 24,
          height: 24,
        },
      },
      {
        selector: 'edge',
        style: {
          width: 1,
          'line-color': '#555',
          'target-arrow-color': '#555',
          'target-arrow-shape': 'triangle',
          'curve-style': 'bezier',
          opacity: 0.6,
        },
      },
      {
        selector: '.highlighted',
        style: {
          'border-width': 2,
          'border-color': '#ffffff',
        },
      },
      {
        selector: 'edge.highlighted',
        style: {
          width: 2,
          'line-color': '#569cd6',
          'target-arrow-color': '#569cd6',
          opacity: 1,
        },
      },
    ],
    layout: { name: 'cose-bilkent', animate: false, randomize: true },
  });

  cy.on('tap', 'node', (event) => {
    const node = event.target;
    highlightNode(node.id());
    sendMessage('nodeSelected', { nodeId: node.id() });
  });

  return cy;
}

function highlightNode(nodeId) {
  if (!cy) return;

  cy.elements().removeClass('highlighted');
  const node = cy.getElementById(nodeId);
  node.addClass('highlighted');
  node.connectedEdges().addClass('highlighted');
}

export function renderGraph(graphData) {
  if (!cy) return;

  const elements = [];

  for (const node of graphData.nodes) {
    elements.push({
      data: {
        id: node.id,
        label: node.label,
        color: NODE_COLORS[node.type] ?? NODE_COLORS.util,
      },
    });
  }

  for (const edge of graphData.edges) {
    elements.push({
      data: {
        id: edge.id,
        source: edge.source,
        target: edge.target,
      },
    });
  }

  cy.elements().remove();
  cy.add(elements);
  cy.layout({ name: 'cose-bilkent', animate: false, randomize: true }).run();
}

export function applyPatch(patch) {
  if (!cy) return;

  for (const id of patch.removed?.nodeIds ?? []) {
    cy.getElementById(id).remove();
  }

  for (const id of patch.removed?.edgeIds ?? []) {
    cy.getElementById(id).remove();
  }

  for (const node of patch.added?.nodes ?? []) {
    cy.add({
      data: {
        id: node.id,
        label: node.label,
        color: NODE_COLORS[node.type] ?? NODE_COLORS.util,
      },
    });
  }

  for (const edge of patch.added?.edges ?? []) {
    cy.add({
      data: {
        id: edge.id,
        source: edge.source,
        target: edge.target,
      },
    });
  }

  for (const node of patch.updated ?? []) {
    const el = cy.getElementById(node.id);
    if (el.length) {
      el.data('label', node.label);
      el.data('color', NODE_COLORS[node.type] ?? NODE_COLORS.util);
    }
  }
}

export function getCy() {
  return cy;
}
