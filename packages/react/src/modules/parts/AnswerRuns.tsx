// The inline runs of an answer as elements: bold, italic, code and links, shared by the blocks that hold text
// (paragraphs, lists, table cells), with the caret that follows the last run while the answer streams. A link
// labelled with its address carries dir="ltr", which also isolates it, so an address reads host first in a Hebrew
// answer and a U+202E that the answer writes before it leaves the address in its written order. Its segments in
// another script are drawn in a <bdi>, which isolates them with no invisible character in the text a visitor copies.
// So are the phone numbers and the amounts written with spaces that numberOrder.ts finds in the runs.

import type { ReactNode } from 'react';
import { onSite } from './answerInline.ts';
import type { InlineRun } from './answerInline.ts';
import { numbersApart } from './numberOrder.ts';

function Run({ run }: { run: InlineRun }) {
  switch (run.kind) {
    case 'strong':
      return <strong><RunList runs={run.runs} /></strong>;
    case 'em':
      return <em><RunList runs={run.runs} /></em>;
    case 'code':
      return <code>{run.text}</code>;
    case 'link': {
      const external = !onSite(run.href);
      return (
        <a
          href={run.href}
          dir={run.address ? 'ltr' : undefined}
          target={external ? '_blank' : undefined}
          rel={external ? 'noreferrer' : undefined}
        >
          <RunList runs={run.runs} />
        </a>
      );
    }
    default:
      return run.isolated ? <bdi>{run.text}</bdi> : <>{run.text}</>;
  }
}

function RunList({ runs }: { runs: InlineRun[] }) {
  return <>{runs.map((run, index) => <Run key={index} run={run} />)}</>;
}

export function Runs({ runs, caret }: { runs: InlineRun[]; caret: ReactNode }) {
  return <><RunList runs={numbersApart(runs)} />{caret}</>;
}
