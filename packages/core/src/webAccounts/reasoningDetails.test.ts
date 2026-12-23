// The reasoning a model streams before a tool call, sent back to the provider with that call: through the
// conversation loop, and through a history the site rebuilt itself, as an AI SDK behind `AiConnect.fetch` does.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runConversation } from '../toolLoop.ts';
import type { ChatMessage, ToolSource } from '../types.ts';
import { webSession } from './openAiCompatibleSession.ts';

interface SentMessage {
  role: string;
  tool_calls?: { id: string }[];
  reasoning_details?: unknown;
}

// An OpenRouter session whose provider answers each call with the next list of chunks, and the messages it was sent.
function played(answers: unknown[][]) {
  const sent: SentMessage[][] = [];
  const session = webSession({
    providerId: 'openrouter',
    providerName: 'OpenRouter',
    model: 'openrouter/auto',
    endpoint: 'https://openrouter.test/v1/chat/completions',
    credential: async () => ({ account: 'openrouter', key: 'key-1' }),
    renew: async () => null,
    onRefused: () => undefined,
    fetch: async (_url, init) => {
      sent.push((JSON.parse(String(init.body)) as { messages: SentMessage[] }).messages);
      const events = answers.shift()!.map((event) => `data: ${JSON.stringify(event)}\n\n`).join('');
      return new Response(`${events}data: [DONE]\n\n`);
    },
  });
  return { session, sent };
}

const thought = (...details: unknown[]) => ({ choices: [{ delta: { reasoning_details: details } }] });
const STOCK = { name: 'stock', arguments: '{"q":"calm"}' };
const called = (...ids: string[]) => ({ choices: [{
  delta: { tool_calls: ids.map((id, index) => ({ index, id, function: STOCK })) }, finish_reason: 'tool_calls',
}] });
const SAID = [{ choices: [{ delta: { content: 'Three left.' }, finish_reason: 'stop' }] }];

const QUESTION: ChatMessage = { role: 'user', content: 'Is Piranesi in stock?' };
const TOOLS: ToolSource = {
  listTools: async () => [{ name: 'stock', description: 'Copies left', inputSchema: { type: 'object' } }],
  callTool: async () => '3',
};
const reasoningSent = (messages: SentMessage[]) => messages
  .filter((message) => message.role === 'assistant')
  .map((message) => message.reasoning_details);

test('the reasoning streamed before a tool call goes back with it, its pieces joined into the blocks the model wrote',
  async () => {
    const encrypted = { type: 'reasoning.encrypted', data: 'opaque', id: 'call_1', index: 2 };
    const { session, sent } = played([[
      thought({ type: 'reasoning.text', text: 'Check ', index: 0 }),
      thought({ type: 'reasoning.text', text: 'the stock.', index: 0 }),
      thought({ type: 'reasoning.text', signature: 'sig-1', index: 0 }),
      thought({ type: 'reasoning.text', text: 'Then answer.', signature: 'sig-2', index: 1 }),
      thought(encrypted, { ...encrypted, data: 'opaque too' }),
      thought({ type: 'reasoning.summary', summary: 'Checking', index: 3 }),
      thought({ type: 'reasoning.summary', summary: ' stock', index: 3 }),
      called('call_1'),
    ], SAID]);
    await runConversation({ session, tools: TOOLS, messages: [QUESTION] });
    assert.deepEqual(reasoningSent(sent[1]), [[
      { type: 'reasoning.text', text: 'Check the stock.', signature: 'sig-1', index: 0 },
      { type: 'reasoning.text', text: 'Then answer.', signature: 'sig-2', index: 1 },
      encrypted,
      { ...encrypted, data: 'opaque too' },
      { type: 'reasoning.summary', summary: 'Checking stock', index: 3 },
    ]]);
  });

test('each tool call of a conversation goes back with its own reasoning, in a history the site rebuilt', async () => {
  const block = (text: string) => ({ type: 'reasoning.text', text, signature: `sig ${text}`, index: 0 });
  const { session, sent } = played([
    [thought(block('first')), called('call_1', 'call_2')], [thought(block('second')), called('call_3')], SAID,
  ]);
  const ask = async (messages: ChatMessage[]) => (await session.chat({ messages })).message;
  const results = (...ids: string[]): ChatMessage[] => ids.map((id) => (
    { role: 'tool', toolCallId: id, name: 'stock', content: '3' }
  ));
  const history: ChatMessage[] = [QUESTION];
  history.push(await ask(history), ...results('call_1', 'call_2'));
  history.push(await ask(history), ...results('call_3'));
  await ask(JSON.parse(JSON.stringify(history)) as ChatMessage[]);
  assert.deepEqual(reasoningSent(sent[2]), [[block('first')], [block('second')]]);
});

test('a call the session has no reasoning for goes back without any', async () => {
  const { session, sent } = played([[called('call_1')], SAID]);
  await runConversation({ session, tools: TOOLS, messages: [
    QUESTION,
    { role: 'assistant', content: '', toolCalls: [{ id: 'other', name: 'stock', arguments: {} }] },
    { role: 'tool', toolCallId: 'other', name: 'stock', content: '3' },
    QUESTION,
  ] });
  const assistants = sent[1].filter((message) => message.role === 'assistant');
  assert.deepEqual(assistants.map((message) => Object.hasOwn(message, 'reasoning_details')), [false, false]);
});
