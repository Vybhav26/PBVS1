import Anthropic from '@anthropic-ai/sdk';
import * as vscode from 'vscode';
import { AIMessage, GraphData } from '../types';
import { buildUserPrompt, SYSTEM_PROMPT } from './prompts';
import { summarizeGraph } from './summarizer';

export async function askAI(
  question: string,
  graph: GraphData,
  focusedNodeId: string | undefined,
  history: AIMessage[],
  onChunk: (text: string, done: boolean) => void
): Promise<void> {
  const apiKey = vscode.workspace.getConfiguration('prebase').get<string>('anthropicApiKey', '');

  if (!apiKey) {
    onChunk(
      'Set your Anthropic API key in Settings → Extensions → PreBase → Anthropic API Key to use the AI assistant.',
      true
    );
    return;
  }

  const summary = summarizeGraph(graph);
  const focusedLabel = focusedNodeId
    ? graph.nodes.find((n) => n.id === focusedNodeId)?.label
    : undefined;

  const client = new Anthropic({ apiKey });
  const messages = [
    ...history.slice(-6).map((m) => ({ role: m.role, content: m.content })),
    {
      role: 'user' as const,
      content: buildUserPrompt(question, JSON.stringify(summary, null, 2), focusedLabel),
    },
  ];

  try {
    const stream = await client.messages.stream({
      model: 'claude-3-5-haiku-latest',
      max_tokens: 1024,
      system: SYSTEM_PROMPT,
      messages,
    });

    for await (const event of stream) {
      if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
        onChunk(event.delta.text, false);
      }
    }

    onChunk('', true);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown AI error';
    onChunk(`AI request failed: ${message}`, true);
  }
}
