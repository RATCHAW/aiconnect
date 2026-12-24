// The reasoning a model streams before a tool call, sent back to the provider with that call: through the
// conversation loop, and through a history the site rebuilt itself, as an AI SDK behind `AiConnect.fetch` does.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runConversation } from '../toolLoop.ts';
import type { ChatMessage, ToolSource } from '../types.ts';
import { webSession } from './openAiCompatibleSession.ts';
import { WebAccountSource } from './webAccountSource.ts';
import { WebAccountStore } from './webAccountStore.ts';

interface SentMessage {
  role: string;
  tool_calls?: { id: string }[];
  reasoning_details?: unknown;
}

// An OpenRouter session whose provider answers each call with the next list of chunks, and the messages it was sent.
function played(answers: unknown[][], mixesProviders = false) {
  const sent: SentMessage[][] = [];
  const session = webSession({
    providerId: 'openrouter',
    providerName: 'OpenRouter',
    model: 'openrouter/auto',
    endpoint: 'https://openrouter.test/v1/chat/completions',
    credential: async () => ({ account: 'openrouter', key: 'key-1' }),
    renew: async () => null,
    onRefused: () => undefined,
    mixesProviders,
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

test('two conversations whose calls cannot be told apart send no reasoning, the other\'s included', async () => {
  const block = (text: string) => ({ type: 'reasoning.text', text, signature: `sig ${text}`, index: 0 });
  for (const second of [[thought(block('second')), called('same')], [called('same')]]) {
    const { session, sent } = played([[thought(block('first')), called('same')], second, SAID, SAID]);
    const histories: ChatMessage[][] = [];
    for (const question of ['Is Piranesi in stock?', 'Is Circe in stock?']) {
      const asked: ChatMessage = { role: 'user', content: question };
      const { message } = await session.chat({ messages: [asked] });
      histories.push([asked, message, { role: 'tool', toolCallId: 'same', name: 'stock', content: '3' }]);
    }
    for (const messages of histories) {
      await session.chat({ messages });
    }
    assert.deepEqual([sent[2], sent[3]].map(reasoningSent), [[undefined], [undefined]]);
  }
});

test('a call id the model gives twice in a conversation keeps the reasoning of each call', async () => {
  const block = (text: string) => ({ type: 'reasoning.text', text, signature: `sig ${text}`, index: 0 });
  const { session, sent } = played([
    [thought(block('first')), called('reused')], [thought(block('second')), called('reused')], SAID,
  ]);
  await runConversation({ session, tools: TOOLS, messages: [QUESTION] });
  assert.deepEqual(reasoningSent(sent[2]), [[block('first')], [block('second')]]);
});

test('a session whose next call another provider may answer sends no reasoning back', async () => {
  const { session, sent } = played([
    [thought({ type: 'reasoning.text', text: 'Check the stock.', index: 0 }), called('call_1')], SAID,
  ], true);
  await runConversation({ session, tools: TOOLS, messages: [QUESTION] });
  assert.deepEqual(reasoningSent(sent[1]), [undefined]);
});

test('reasoning the session cannot read is left out, and the answer goes on', async () => {
  const good = { type: 'reasoning.text', text: 'Check the stock.', signature: null, index: 0 };
  const unread = [null, 'text', {}, { type: 'reasoning.text', text: { words: 'x' } }];
  const { session, sent } = played([
    [thought(...unread, good), { choices: [{ delta: { reasoning_details: { type: 'x' } } }] }, called('call_1')], SAID,
  ]);
  const added = await runConversation({ session, tools: TOOLS, messages: [QUESTION] });
  assert.equal(added.at(-1)?.content, 'Three left.');
  assert.deepEqual(reasoningSent(sent[1]), [[good]]);
});

test('the reasoning of a signed out account is not sent under the next one', async () => {
  const sent: { key: string | null; body: string }[] = [];
  const call = { index: 0, id: 'call_1', function: { name: 'stock', arguments: '{}' } };
  const delta = { reasoning_details: [{ type: 'reasoning.text', text: 'Of the first account' }], tool_calls: [call] };
  const answer = `data: ${JSON.stringify({ choices: [{ delta, finish_reason: 'tool_calls' }] })}\n\ndata: [DONE]\n\n`;
  const values = new Map<string, string>();
  const store = new WebAccountStore({
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  });
  const page = new WebAccountSource({ options: {}, onChange: () => undefined, store, fetch: async (url, init) => {
    if (!url.endsWith('/chat/completions')) {
      return Response.json({});
    }
    sent.push({ key: new Headers(init.headers).get('authorization'), body: String(init.body) });
    return new Response(answer);
  } });
  const ask = async (messages: ChatMessage[]) => {
    const state = page.state();
    assert.ok(state.status === 'connected');
    return (await state.session.chat({ messages })).message;
  };
  store.save({ account: 'openrouter', key: 'first' });
  const history = [QUESTION, await ask([QUESTION]),
    { role: 'tool' as const, toolCallId: 'call_1', name: 'stock', content: '3' }];
  await page.signOut();
  assert.equal(page.state().status, 'noWallet');
  store.save({ account: 'openrouter', key: 'second' });
  await ask(history);
  assert.equal(sent[1].key, 'Bearer second');
  assert.doesNotMatch(sent[1].body, /Of the first account/);
});
