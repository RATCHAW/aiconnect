// The reasoning a model wrote before its tool calls, which OpenRouter asks to get back unchanged with those calls, so
// the model continues its reasoning once it reads their results. The session keeps it instead of the chat's messages:
// an AI SDK behind `AiConnect.fetch` rebuilds those in its own format, which has no place for it.
// https://openrouter.ai/docs/guides/best-practices/reasoning-tokens#preserving-reasoning

import type { ToolCall } from '../types.ts';

// A block of reasoning, or a streamed piece of one. Fields not named here go back as they came.
export interface ReasoningDetail {
  type: string;
  text?: string | null;
  summary?: string | null;
  signature?: string | null;
  format?: string | null;
}

// The field each type streams in pieces. Any other type, such as `reasoning.encrypted`, comes whole.
const STREAMED_FIELDS: Record<string, 'text' | 'summary' | undefined> = {
  'reasoning.text': 'text',
  'reasoning.summary': 'summary',
};

// Adds a streamed piece to the blocks before it, as OpenRouter's own AI SDK provider joins them: a piece continues the
// last block when both have the same type, and a signature closes the block it signs.
export function addReasoning(blocks: ReasoningDetail[], piece: ReasoningDetail): void {
  const field = STREAMED_FIELDS[piece.type];
  const last = blocks.at(-1);
  if (!field || last?.type !== piece.type || last.signature) {
    blocks.push({ ...piece });
    return;
  }
  last[field] = `${last[field] ?? ''}${piece[field] ?? ''}`;
  last.signature ||= piece.signature;
  last.format ||= piece.format;
}

const KEPT_ANSWERS = 256;

// A provider that sends no call ids gets the same ones in each answer (openAiWire.ts), so the name and the arguments
// tell those calls apart.
const keyOf = ({ id, name, arguments: args }: ToolCall) => JSON.stringify([id, name, args]);

// The reasoning of the answers one session gave, by the first tool call of each. Writing or reading an answer's
// reasoning moves it last, so the chats still going keep theirs while those of older chats leave.
export class SessionReasoning {
  private readonly kept = new Map<string, ReasoningDetail[]>();

  write(calls: ToolCall[] | undefined, blocks: ReasoningDetail[]): void {
    if (!calls?.length || !blocks.length) {
      return;
    }
    const key = keyOf(calls[0]);
    this.kept.delete(key);
    this.kept.set(key, blocks);
    if (this.kept.size > KEPT_ANSWERS) {
      this.kept.delete(this.kept.keys().next().value!);
    }
  }

  read(calls: ToolCall[]): ReasoningDetail[] | undefined {
    const blocks = this.kept.get(keyOf(calls[0]));
    if (blocks) {
      this.write(calls, blocks);
    }
    return blocks;
  }
}
