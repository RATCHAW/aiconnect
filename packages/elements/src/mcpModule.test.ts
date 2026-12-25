// The MCP client and its schema library stay out of the Web Components script: the script beside it brings them
// on the first question to a site's MCP server, so a chat draws without them.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';
import { elementsBundle, mcpBundle } from '../bundles.ts';

// The inputs of a bundle that come from `pkg` in node_modules.
async function inputsFrom(options: typeof elementsBundle | typeof mcpBundle, pkg: string): Promise<string[]> {
  const { metafile } = await build({ ...options, write: false, sourcemap: false });
  const output = Object.values(metafile.outputs)[0];
  return Object.keys(output.inputs).filter((input) => input.includes(`node_modules/${pkg}/`));
}

test('the Web Components script loads the MCP client from the script beside it', async () => {
  assert.deepEqual(await inputsFrom(elementsBundle, '@modelcontextprotocol'), []);
  assert.deepEqual(await inputsFrom(elementsBundle, 'zod'), []);
  assert.ok((await inputsFrom(mcpBundle, '@modelcontextprotocol')).length > 0);
  const { outputFiles } = await build({ ...elementsBundle, write: false, sourcemap: false, metafile: false });
  assert.ok(outputFiles[0].text.includes('aiconnect-mcp.js'), 'the script names the MCP client beside it');
});

test('the MCP client beside the Web Components script exports McpToolSource', async () => {
  const { metafile } = await build({ ...mcpBundle, write: false });
  assert.deepEqual(Object.values(metafile.outputs)[0].exports, ['McpToolSource']);
});
