// The Web Components' MCP client: the copy published beside their script (mcpEntry.ts), loaded on the first
// question to a site's MCP server, in place of the module of the same name in the React package.

import { besideElements } from './besideElements.ts';

export async function loadMcp(): Promise<typeof import('@tensorpass/aiconnect/mcp')> {
  return import(besideElements('aiconnect-mcp.js')) as Promise<typeof import('@tensorpass/aiconnect/mcp')>;
}
