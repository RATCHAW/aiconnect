// A conversation longer than an OpenRouter model reads, refused by OpenRouter or by the provider behind it: the chat
// names it so, whether the refusal comes by status or inside the stream, and reads no other refusal as one.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { webSession } from './openAiCompatibleSession.ts';
import type { ProviderSession } from '../types.ts';

const stream = (...events: unknown[]) => new Response(
  events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join('') + 'data: [DONE]\n\n',
  { headers: { 'content-type': 'text/event-stream' } },
);

// An OpenRouter session whose provider gives this answer.
const answering = (response: Response): ProviderSession => webSession({
  providerId: 'openrouter', providerName: 'OpenRouter', model: 'openrouter/auto',
  endpoint: 'https://openrouter.test/v1/chat/completions',
  credential: async () => ({ account: 'openrouter', key: 'key-1' }),
  renew: async () => null, onRefused: () => undefined, fetch: async () => response,
});

const TEXT = { choices: [{ delta: { content: 'Read ' } }] };
const BUDGET = { limit_source: 'openrouter_key_limit', limit_usd: 5, spend_usd: 5 };

// The refusals of a conversation longer than the model reads, as OpenRouter answered them on 22 December 2026: its own
// check gives no code (microsoft/phi-4, then openrouter/auto), and a provider's refusal carries the provider's code
// (meta-llama/llama-3.1-8b-instruct at DeepInfra). The last two are the fields its error reference documents.
const TOO_LONG = [
  {
    code: 400, metadata: { provider_name: null },
    message: 'This endpoint\'s maximum context length is 16384 tokens. However, you requested about 31250 tokens '
      + '(31250 of text input). Please reduce the length of the input, or use the context-compression plugin to '
      + 'compress your prompt automatically.',
  },
  {
    code: 400,
    message: 'No jev-router pool model fits the input: maximum context length is 1050000 tokens, so the prompt is too '
      + 'long (estimated 2250007 input tokens); reduce the input length',
  },
  {
    code: 400, message: 'Provider returned error',
    metadata: {
      raw: '{"error":{"message":"Input too long: 333417 input tokens, limit is 131072 for this model",'
        + '"type":"invalid_request_error","param":null,"code":"context_length_exceeded"}}',
      provider_name: 'DeepInfra', is_byok: false, provider_error_code: 'context_length_exceeded',
    },
  },
  { code: 400, message: 'Provider returned error', metadata: { provider_code: 'context_length_exceeded' } },
  { code: 400, message: 'Provider returned error', metadata: { error_type: 'context_length_exceeded' } },
];

test('a conversation longer than an OpenRouter model reads is named so, refused by status or inside the stream',
  async () => {
    for (const error of TOO_LONG) {
      const expected = { status: 400, message: `OpenRouter: ${error.message}`, code: 'conversation_too_long' };
      const label = JSON.stringify(error);
      const refused = answering(Response.json({ error }, { status: 400 }));
      await assert.rejects(refused.chat({ messages: [] }), expected, label);
      const failed = answering(stream({ choices: [], error }));
      await assert.rejects(failed.chat({ messages: [] }), expected, label);
      const cut = answering(stream(TEXT, { choices: [], error }));
      await assert.rejects(cut.chat({ messages: [] }), { code: 'answer_interrupted' }, label);
    }
  });

test('a string code and a budget are read before a length, and a provider\'s other codes leave the status to say',
  async () => {
    const metadata = { error_type: 'context_length_exceeded' };
    const answers: [number, unknown, string][] = [
      [429, { code: 'plan_site_rate_limited', message: 'Too many requests', metadata }, 'site_busy'],
      [403, { code: 403, message: 'Budget limit exceeded', metadata: { ...BUDGET, ...metadata } }, 'account_limit'],
      // The quota and the key these two name are the ones OpenRouter holds at the provider, not the visitor's.
      [429, { code: 429, metadata: { provider_error_code: 'insufficient_quota' } }, 'account_limit'],
      [400, { code: 400, metadata: { provider_code: 'invalid_api_key' } }, 'provider_refused'],
      [400, { code: 400, message: 'Bad request', metadata: { error_type: 'invalid_request' } }, 'provider_refused'],
      [400, { code: 400, message: 'Bad request', metadata: null }, 'provider_refused'],
      [400, { code: 400, message: 'max_tokens is above the maximum context length of this model' }, 'provider_refused'],
      [400, { code: 400, message: 'max_tokens is too long for the context' }, 'provider_refused'],
      [402, { code: 402, message: 'No credits left (maximum context length is 16384 tokens)' }, 'account_no_credit'],
    ];
    for (const [status, error, code] of answers) {
      const session = answering(Response.json({ error }, { status }));
      await assert.rejects(session.chat({ messages: [] }), { status, code }, JSON.stringify(error));
    }
  });
