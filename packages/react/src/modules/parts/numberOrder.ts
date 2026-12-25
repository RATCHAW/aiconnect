// The numbers of an answer that a right to left text would draw out of order. Between Arabic or Hebrew words the
// browser lays out the groups of `0555 12 34 56` from right to left and moves the plus of `+213555123456` to its
// other end. A phone number and an amount whose thousands are set apart by spaces become runs of their own here,
// marked `isolated`, for AnswerRuns.tsx to draw each in a <bdi>: it holds no letter, so the browser draws it left to
// right. A number missed here looks as it would without this file, but two numbers cut out as one change places, such
// as a date and the count after it. So a number is cut out only when the whole of it is written as a phone number or
// an amount is.

import type { InlineRun } from './answerInline.ts';
import { firstStrongDirection } from './textDirection.ts';

// What is read of a line: a letter, a line break, or a number with every number that one space, one hyphen or a sign
// joins to it, so none is judged or cut halfway: the whole of `01-12-2026 10` or of `14:30 100` is neither a phone
// number nor an amount. A flag and signs such as U+1F195 count as letters: the browser reads them as Latin ones, and
// the marks of RIGHT_TO_LEFT_MARK as Arabic or Hebrew ones. Each character can be read in one way only, so a long line
// is read once.
const LETTER_OR_NUMBER =
  /[\p{L}\u{1F110}-\u{1F1FF}\u05BE\u05C0\u05C3\u05C6\u05F3\u05F4\u061B\u061E\u061F\u06D4\n]|(\+?\d+(?:[.,:/]\d+)*(?:[ \u2010\u2011-]\d+(?:[.,:/]\d+)*)*)/gu;
// The marks a browser reads as right to left, such as the Arabic question mark: after `WhatsApp؟` a number is in a
// right to left text again.
const RIGHT_TO_LEFT_MARK = /[\u05BE\u05C0\u05C3\u05C6\u05F3\u05F4\u061B\u061E\u061F\u06D4]/;
// What makes a number part of a code, a size or a percentage: `AB12 900`, `15 128GB`, `10 100%`.
const JOINED_BEFORE = /[\w.,/%\u066a×#\u2010\u2011-]/;
const JOINED_AFTER = /[\w%\u066a×]/;
// An amount under a billion. Two or three numbers side by side may have this form too, such as the sizes
// `100 200 300`: nothing in the text tells them apart, so they are read as an amount, what the form usually is. Only
// a number and the storage of a phone or a computer, as in `15 128`, are read as two.
const GROUPED_AMOUNT = /^(?!\d\d? (?:128|256|512)$)[1-9]\d{0,2}(?: \d{3}){1,2}(?:[.,]\d+)?$/;
// Hebrew writes 12,900, so after a Hebrew word `12 900` is more often two numbers than an amount. The browser draws
// `054-123-4567` in order there, as it does after a Latin word.
const HEBREW = /\p{Script=Hebrew}/u;
const HYPHENS_ALONE = /^0[\d-]+$/;
// A phone number starts with a 0 or a country code, and the groups after it have the same sign between them, a space
// or a hyphen. A date or hours with a number beside them have both, as in `01-12-2026 10` and `08-12 14-18`.
const HOME_PHONE = /^0[1-9]\d*([ -])\d{2,}(?:\1\d{2,})*$/;
// 1 and 7 are country codes on their own, read after a plus only, and no longer code starts with them, so neither the
// age +18 nor the orders 001 and 00123 start a phone number.
const PHONE_ABROAD =
  /^(?:\+\d+|(?:\+[17]|(?:\+|00)[2-689]\d{1,2})[ -][1-9]\d*(?:([ -])\d{2,}(?:\1\d{2,})*)?)$/;

// Fewer digits may be a date, such as `01-12-2026`, and more are a phone number with another number after it, such as
// `021 63 12 45 24`. So 11 digits, or 13 with a country code, are one number only when the last four or more stand
// together, as in Egypt's `010 1234 5678`.
function isPhone(number: string): boolean {
  const written = number.replace(/[\u2010\u2011]/g, '-');
  const digits = written.replace(/^00|\D/g, '').length;
  const most = /\d{4}$/.test(written) ? 11 : 10;
  return digits >= 9 && ((digits <= most && HOME_PHONE.test(written))
    || (digits <= most + 2 && PHONE_ABROAD.test(written)));
}

/**
 * The runs of a line with each phone number and grouped amount in a run of its own, marked `isolated`. A number after
 * a Latin word stays in its text: the browser already draws it in order with the word, and in
 * `Tel: 021 63 12 45 | Fax: 021 63 12 46` a <bdi> would move the last number away from its word.
 */
export function numbersApart(runs: InlineRun[]): InlineRun[] {
  // The last letter before a number in any run of its line. A line break empties it: the browser looks no further back.
  let letter = '';
  const cut = (run: InlineRun): InlineRun[] => {
    // A link labelled with its address is isolated, so the browser does not count its letters outside it.
    if (run.kind === 'link' && run.address) {
      return [run];
    }
    if (run.kind !== 'text' && run.kind !== 'code') {
      return [{ ...run, runs: run.runs.flatMap(cut) }];
    }
    const { text } = run;
    const pieces: InlineRun[] = [];
    let end = 0;
    for (const { 0: read, 1: number, index } of text.matchAll(LETTER_OR_NUMBER)) {
      const after = index + read.length;
      if (!number) {
        letter = read === '\n' ? '' : read;
      } else if (
        run.kind === 'text' && (!letter || RIGHT_TO_LEFT_MARK.test(letter) || firstStrongDirection(letter) === 'rtl')
        && !JOINED_BEFORE.test(text.charAt(index - 1)) && !JOINED_AFTER.test(text.charAt(after))
        && (HEBREW.test(letter)
          ? isPhone(number) && !HYPHENS_ALONE.test(number)
          : isPhone(number) || GROUPED_AMOUNT.test(number))
      ) {
        pieces.push({ kind: 'text', text: text.slice(end, index) }, { kind: 'text', text: number, isolated: true });
        end = after;
      }
    }
    return [...pieces, { ...run, text: text.slice(end) }];
  };
  return runs.flatMap(cut);
}
