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
const STREAMED_FIELDS = new Map<string, 'text' | 'summary'>([
  ['reasoning.text', 'text'],
  ['reasoning.summary', 'summary'],
]);

const isText = (value: unknown) => value === undefined || value === null || typeof value === 'string';

function isReasoning(piece: unknown): piece is ReasoningDetail {
  if (typeof piece !== 'object' || piece === null) {
    return false;
  }
  const { type, text, summary, signature, format } = piece as Record<string, unknown>;
  return typeof type === 'string' && [text, summary, signature, format].every(isText);
}

// Adds the pieces of a chunk to the blocks before them, as OpenRouter's own AI SDK provider joins them: a piece
// continues the last block when both have the same type, and a signature closes the block it signs. A piece in no known
// shape is left out, since the answer does not need it.
export function addReasoning(blocks: ReasoningDetail[], pieces: unknown): void {
  for (const piece of Array.isArray(pieces) ? pieces.filter(isReasoning) : []) {
    const field = STREAMED_FIELDS.get(piece.type);
    const last = blocks.at(-1);
    if (!field || last?.type !== piece.type || last.signature) {
      blocks.push({ ...piece });
      continue;
    }
    last[field] = `${last[field] ?? ''}${piece[field] ?? ''}`;
    last.signature ||= piece.signature;
    last.format ||= piece.format;
  }
}

const KEPT_ANSWERS = 256;

const keyOf = ({ id, name, arguments: args }: ToolCall) => JSON.stringify([id, name, args]);

// The reasoning of the answers one session gave, by the first tool call of each. A provider that sends no call ids, or
// the same ones again, can give two answers the same first call. Neither then gets reasoning, since the wrong one is
// worse than none. Writing or reading an answer moves it last, so the chats still going keep theirs while those of
// older chats leave.
export class SessionReasoning {
  private readonly kept = new Map<string, ReasoningDetail[]>();

  write(calls: ToolCall[] | undefined, blocks: ReasoningDetail[]): void {
    if (calls?.length) {
      const key = keyOf(calls[0]);
      this.keep(key, this.kept.has(key) ? [] : blocks);
    }
  }

  read(calls: ToolCall[]): ReasoningDetail[] | undefined {
    const key = keyOf(calls[0]);
    const blocks = this.kept.get(key);
    if (blocks) {
      this.keep(key, blocks);
    }
    return blocks?.length ? blocks : undefined;
  }

  private keep(key: string, blocks: ReasoningDetail[]): void {
    this.kept.delete(key);
    this.kept.set(key, blocks);
    if (this.kept.size > KEPT_ANSWERS) {
      this.kept.delete(this.kept.keys().next().value!);
    }
  }
}
