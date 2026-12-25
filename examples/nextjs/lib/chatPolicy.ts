// The bookshop's values for its chat guards. The panel in app/BookChat.tsx takes this object as `guards`, and the MCP
// route checks each tool result with it before the result leaves the server, so one change here reaches both.
// Public facts only: the page sends the instructions from the visitor's browser, where anyone can read them.

import type { GuardPolicy } from '@tensorpass/aiconnect/guards';

export const chatPolicy = {
  instructions: [
    'You recommend books from the catalog of this bookshop.',
    'Call search_books before each recommendation and recommend only the books it returns.',
    'Send only the filters the visitor named. If nothing matches, relax one filter and search again.',
    'Answer in the visitor\'s language.',
  ].join(' '),
  scope: 'The books of this bookshop',
  // Internal names kept out of the answers and the tool results. The tool's name is one: a visitor needs only what
  // the tool found.
  denyPatterns: ['search_books'],
  sampleQuestions: ['A calm book for tonight', 'An adventure under 320 pages'],
} satisfies GuardPolicy & { instructions: string; sampleQuestions: string[] };
