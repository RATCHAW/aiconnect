'use client';

// The bookshop's chat: AI Connect's side panel, answered by the visitor's own AI account, with the tools of the MCP
// route at /api/mcp. This file is the client boundary of the example. The provider holds React state and reaches the
// visitor's wallet, and the panel builds its McpToolSource and calls the tools from the browser, so both live in a
// client component. The layout and the page stay server components and render this one where the chat belongs.

import { useState } from 'react';
import { AiConnect } from '@tensorpass/aiconnect';
import { AiChatPanel, AiConnectProvider } from '@tensorpass/aiconnect-react';
import '@tensorpass/aiconnect-react/styles.css';
import { chatPolicy } from '../lib/chatPolicy.ts';

// The site key is public, so the NEXT_PUBLIC_ prefix that inlines it in the browser bundle fits it. Without one the
// chat still works with AI Wallet or a sign in to OpenRouter, and the console warns that the key is missing.
function createClient() {
  return new AiConnect({ siteKey: process.env.NEXT_PUBLIC_TENSORPASS_SITE_KEY });
}

export function BookChat() {
  // A lazy initial state builds one client for each page load. The server render builds one too, which sends
  // nothing and stays in the checking state until the browser takes over.
  const [client] = useState(createClient);
  return (
    <AiConnectProvider client={client} locale="en">
      <AiChatPanel
        mcp="/api/mcp"
        system={chatPolicy.instructions}
        guards={chatPolicy}
        title="Bookshop assistant"
        suggestions={chatPolicy.sampleQuestions}
        toolLabels={{ search_books: 'Searching the catalog' }}
        credit
      />
    </AiConnectProvider>
  );
}
