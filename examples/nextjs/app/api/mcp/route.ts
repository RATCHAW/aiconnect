// The bookshop's MCP server, served on the site's own origin at /api/mcp, so the browser needs no CORS setup. It is
// stateless: each POST gets a new McpServer and a new transport with no session id, and the transport answers it with
// an event stream that carries a call's progress before its result. The one tool reads published data, so the route
// asks for no login. It limits each visitor address to 60 requests a minute, caps the request body, and checks each
// result against the chat policy before it leaves, since anyone can call this route without the page.
// The imports are relative, with their extensions, so `npm test` can load this file in plain Node.

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import {
  WebStandardStreamableHTTPServerTransport,
} from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { checkToolResult } from '@tensorpass/aiconnect/guards';
import { z } from 'zod';
import { LONGEST_BOOK, MOODS, pagesFromText, searchBooks } from '../../../lib/catalog.ts';
import { chatPolicy } from '../../../lib/chatPolicy.ts';
import { createRateLimit, tooManyRequests, visitorAddress } from '../../../lib/rateLimit.mjs';

// A JSON-RPC call to one tool is far below 16 KB. The transport counts the bytes as it reads them, whatever length
// the request declares.
const MAX_BODY_BYTES = 16_384;
const READ_ONLY = { readOnlyHint: true, openWorldHint: false };
// The counts live in this process's memory, which fits one server process. A site that runs several copies keeps
// them in a shared store with the same window and limit.
const rateLimit = createRateLimit({ limit: 60, windowMs: 60_000 });

const text = (value: string, isError = false) => ({ content: [{ type: 'text' as const, text: value }], isError });

// A result that names something the policy keeps internal never leaves the server.
const checked = (value: string) => (checkToolResult(value, chatPolicy).ok
  ? text(value)
  : text('This result is not available.', true));

function bookServer(): McpServer {
  const server = new McpServer({ name: 'bookshop', version: '0.1.0' });
  server.registerTool('search_books', {
    title: 'Search the catalog',
    // A model asked for the whole catalog would otherwise search mood by mood.
    description: 'Find books in the catalog by mood and maximum length, as JSON with each book\'s title, author, '
      + 'moods and pages. Each filter narrows the results, so send only the ones the visitor named. With no '
      + 'arguments it lists every book. If nothing matches, the answer is [] and a relaxed filter is the next try.',
    inputSchema: {
      mood: z.enum(MOODS).optional().describe('The mood the visitor asks for. Leave it out for any mood.'),
      maxPages: z.preprocess(pagesFromText, z.number().positive().max(LONGEST_BOOK).optional())
        .describe('The most pages a book may have. Leave it out for any length.'),
    },
    annotations: READ_ONLY,
  }, async ({ mood, maxPages }) => checked(JSON.stringify(searchBooks({ mood, maxPages }))));
  return server;
}

export async function POST(request: Request): Promise<Response> {
  // X-Real-IP is the header Vercel and nginx overwrite with the visitor's address. Behind another proxy, name the
  // header that proxy sets, since a header the visitor sends unchanged lets one visitor invent addresses.
  const allowed = rateLimit(visitorAddress(request.headers, 'x-real-ip'));
  if (!allowed.ok) {
    return tooManyRequests(allowed.retryAfterSeconds);
  }
  // enableJsonResponse stays out: with it the transport drops a call's progress notifications, and a tool that runs
  // past 60 seconds would be cut.
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    maxRequestBodySize: MAX_BODY_BYTES,
  });
  await bookServer().connect(transport);
  return transport.handleRequest(request);
}

// A stateless server opens no stream for GET and keeps no session for DELETE to end.
function methodNotAllowed(): Response {
  return Response.json({ error: 'Method not allowed' }, { status: 405, headers: { Allow: 'POST' } });
}

export const GET = methodNotAllowed;
export const DELETE = methodNotAllowed;
