// The cards a page without React draws for a turn's tool results: the element's `renderToolResults` property takes the
// turn and its context, as the modules' prop does, and returns a DOM node, or null to draw nothing. The node goes in a
// child of the element, shown through a slot where the module draws its results, so the page's own styles reach the
// card, as they reach the footer.
// The module draws the last turn again at each piece of its answer. A card the page draws the same way then stays in
// place, so it keeps the focus, what the visitor typed in it and the click under way. A turn that did not change keeps
// its card and calls the page no more. A callback that throws or returns anything else draws nothing and is reported in
// the console, since an error thrown while React draws would take the whole chat off the page.

import { useId, useLayoutEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import type { AiModuleProps, ChatTurn, ToolResultsContext } from '@tensorpass/aiconnect-react';

export type RenderPageResults = (turn: ChatTurn, context: ToolResultsContext) => Node | null | undefined;

interface Card {
  render: RenderPageResults;
  tools: ChatTurn['tools'];
  nodes: Node[];
  // What the page drew, read before the visitor used the card.
  markup: string;
}

const markupOf = (node: Node): string => (node instanceof Element ? node.outerHTML : node.textContent ?? '');

// A fragment empties as it enters the page, so the card holds its children.
function cardOf(node: Node, render: RenderPageResults, tools: ChatTurn['tools']): Card {
  const nodes = node instanceof DocumentFragment ? [...node.childNodes] : [node];
  return { render, tools, nodes, markup: nodes.map(markupOf).join('') };
}

// Whether the card in place stands for the next one: the page gave the same nodes back, or the same callback drew the
// same markup from the same tool results. With other results the card is drawn again, since the data a card holds in
// its listeners or in a custom element's properties does not show in its markup.
function standsFor(shown: Card, next: Card): boolean {
  if (shown.nodes.length === next.nodes.length && shown.nodes.every((node, index) => node === next.nodes[index])) {
    return true;
  }
  return shown.render === next.render && shown.tools === next.tools && shown.markup === next.markup;
}

function PageCard({ host, card }: { host: HTMLElement; card: Card }) {
  const slot = useId();
  const holder = useRef<HTMLElement | null>(null);
  const shown = useRef<Card | null>(null);
  useLayoutEffect(() => {
    const child = document.createElement('div');
    child.slot = slot;
    host.append(child);
    holder.current = child;
    shown.current = null;
    return () => child.remove();
  }, [host, slot]);
  useLayoutEffect(() => {
    if (!shown.current || !standsFor(shown.current, card)) {
      holder.current?.replaceChildren(...card.nodes);
      shown.current = card;
    }
  }, [host, slot, card]);
  return <slot name={slot} />;
}

/** The modules' `renderToolResults` that draws what the page's callback returns, as children of `host`. */
export function pageResults(host: HTMLElement, render: RenderPageResults): AiModuleProps['renderToolResults'] {
  const cards = new WeakMap<ChatTurn, Card | null>();
  // The tool results a failure was reported for, so a long answer reports it once and not at each piece.
  const reported = new WeakSet<ChatTurn['tools']>();
  const report = (turn: ChatTurn, problem: unknown) => {
    if (!reported.has(turn.tools)) {
      reported.add(turn.tools);
      console.error(`<${host.localName}> draws no card, since its renderToolResults failed:`, problem);
    }
  };
  const draw = (turn: ChatTurn, context: ToolResultsContext): Card | null => {
    try {
      const node = render(turn, context);
      if (node instanceof Node) {
        return cardOf(node, render, turn.tools);
      }
      if (node !== null && node !== undefined) {
        report(turn, `it returned ${typeof node}, not a DOM node or null`);
      }
    } catch (error) {
      report(turn, error);
    }
    return null;
  };
  return (turn, context): ReactNode => {
    let card = cards.get(turn);
    if (card === undefined) {
      card = draw(turn, context);
      cards.set(turn, card);
    }
    return card && <PageCard host={host} card={card} />;
  };
}
