import { onMessage } from './bridge.js';
import { initGraph, renderGraph, applyPatch } from './graph.js';
import { initPanels, setStatus, renderNodeInfo, appendAIChunk } from './panels.js';

const container = document.getElementById('graph-container');

initPanels();
initGraph(container);

onMessage((message) => {
  switch (message.type) {
    case 'graphData':
      renderGraph(message.payload);
      break;
    case 'graphPatch':
      applyPatch(message.payload);
      break;
    case 'nodeInfo':
      renderNodeInfo(message.payload);
      break;
    case 'aiResponse':
      appendAIChunk(message.payload.text ?? '', message.payload.done ?? false);
      break;
    case 'status':
      setStatus(message.payload.state, message.payload.message);
      break;
  }
});
