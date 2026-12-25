// Which numbers of an answer are drawn apart from a right to left text: phone numbers and amounts grouped by
// spaces, each whole, while dates, sizes, codes, plain numbers, numbers after a Latin word and two numbers side by
// side stay in the text, and a long line is cut quickly.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inlineRuns } from './answerInline.ts';
import type { InlineRun } from './answerInline.ts';
import { numbersApart } from './numberOrder.ts';
import { runsText } from './textDirection.ts';

// The numbers drawn apart in a line, those in its bold words and links included.
function isolated(line: string): string[] {
  const read = (runs: InlineRun[]): string[] => runs.flatMap((run) => {
    if (run.kind === 'text') {
      return run.isolated ? [run.text] : [];
    }
    return run.kind === 'code' ? [] : read(run.runs);
  });
  const runs = inlineRuns(line);
  const apart = numbersApart(runs);
  assert.equal(runsText(apart), runsText(runs));
  return read(apart);
}

function assertStays(texts: string[]): void {
  for (const text of texts) {
    assert.deepEqual(isolated(text), [], text);
    assert.deepEqual(isolated(`قبل ${text} بعد`), [], text);
  }
}

test('a phone number is cut out of the text whole, with its plus', () => {
  assert.deepEqual(numbersApart(inlineRuns('اتصل بنا على 0555 12 34 56 اليوم')), [
    { kind: 'text', text: 'اتصل بنا على ' }, { kind: 'text', text: '0555 12 34 56', isolated: true },
    { kind: 'text', text: ' اليوم' },
  ]);
  const phones = [
    '+213555123456', '+213 555 12 34 56', '+213 555-12-34-56', '+213 555123456', '0555-12-34-56', '021 63 12 45',
    '05 55 12 34 56', '05-55-12-34-56', '0555\u201112\u201134\u201156',
  ];
  for (const phone of phones) {
    assert.deepEqual(isolated(phone), [phone]);
    assert.deepEqual(isolated(`الهاتف: ${phone}.`), [phone]);
    assert.deepEqual(isolated(`טלפון: ${phone}.`), /^0[\d-]+$/.test(phone) ? [] : [phone]);
  }
});

test('the written forms of the numbering plans are phone numbers', () => {
  const phones = [
    // Israel.
    '02-123-4567', '03-1234567', '054-123-4567', '054 123 4567', '054-1234567', '+972 54-123-4567',
    '+972 3-123-4567', '+972-54-123-4567',
    // Egypt.
    '02-2345-6789', '02 23456789', '03-123-4567', '010-1234-5678', '010 1234 5678', '0100 123 4567',
    '+20 10 1234 5678', '+20 2 2345 6789',
    // Morocco.
    '0612-345678', '05222-34567', '06 12 34 56 78', '0612 345 678', '+212 612-345678', '+212 5222-34567',
    // Saudi Arabia.
    '011 123 4567', '050 123 4567', '+966 50 123 4567', '00966 50 123 4567', '+966 501234567',
    // France.
    '01 23 45 67 89', '0800 123 456', '+33 1 23 45 67 89',
    // Other countries.
    '+216 71 123 456', '+965 1234 5678', '+965 500 12345', '+961 3 123 456', '+971 4 123 4567', '0770 123 4567',
    '+964 770 123 4567', '+1 202-555-0123',
  ];
  for (const phone of phones) {
    assert.deepEqual(isolated(`الهاتف ${phone} دائما`), [phone]);
  }
});

test('an amount grouped by spaces is cut out whole, with its decimals', () => {
  for (const amount of ['12 900', '1 250,50', '1 250.5', '1 234 567', '5 200']) {
    assert.deepEqual(isolated(`السعر ${amount} دج`), [amount]);
  }
  assert.deepEqual(isolated('بـ12 900'), ['12 900']);
  assert.deepEqual(isolated('من 12 900 إلى 15 000، أو 0555 12 34 56'), ['12 900', '15 000', '0555 12 34 56']);
});

test('an amount after a Hebrew word stays in the text, since Hebrew writes 12,900', () => {
  assert.deepEqual(isolated('המחיר 12 900 ₪, טלפון 054 123 4567'), ['054 123 4567']);
  assert.deepEqual(isolated('פלייסטיישן 5 825 ג׳יגה, זמין בגדלים 100 200 300'), []);
});

test('a phone number with hyphens alone stays in the text after a Hebrew word, where it is drawn in order', () => {
  assert.deepEqual(isolated('Sofitel: טלפון 03-123-4567, פקס 03-1234568'), []);
  assert.deepEqual(isolated('טלפון 03-123-4567 או +972-54-123-4567'), ['+972-54-123-4567']);
  assert.deepEqual(isolated('الهاتف 03-123-4567'), ['03-123-4567']);
});

test('a number after a flag stays in the text, where it is drawn in order with the flag', () => {
  assertStays(['🇩🇿 021 63 12 45 | 🇫🇷 +33 1 23 45 67 89', '🆕 12 900 | 🆗 15 500', '`0555 12 34 56`']);
  assert.deepEqual(isolated('🇩🇿 الجزائر: 021 63 12 45 | 📞 0555 12 34 56'), ['021 63 12 45', '0555 12 34 56']);
});

test('a number after a Latin word and a right to left mark is cut out', () => {
  const lines: [string, string][] = [
    ['اتصل عبر WhatsApp؟ 0555 12 34 56', '0555 12 34 56'],
    ['اتصل عبر WhatsApp؛ 0555 12 34 56', '0555 12 34 56'],
    ['للطلب عبر Instagram؟ 0555-12-34-56', '0555-12-34-56'],
    ['🇩🇿 ؟ +966 50 123 4567', '+966 50 123 4567'],
    ['Tel׃ 054 123 4567', '054 123 4567'],
  ];
  for (const [line, number] of lines) {
    assert.deepEqual(isolated(line), [number], line);
  }
  // A browser gives a comma and a colon no direction of their own, so the number still follows the Latin word.
  assert.deepEqual(isolated('اتصل عبر WhatsApp، 0555 12 34 56'), []);
  assert.deepEqual(isolated('اتصل عبر WhatsApp: 0555 12 34 56'), []);
});

test('a text with no such number stays as it is', () => {
  assertStays([
    '', 'يصل خلال 5 أيام', 'المقاسات 38 40 42', '2026-12-22', '01-12-2026', '10-12', '12,900', '12900', '1250 500',
    '12 9000', '1,250 500', '0555.12.34.56', '0555 12 34 56,5', '+213 555', '0555  12  34  56', '٠٥٥٥ ١٢ ٣٤ ٥٦',
    '0555123456',
  ]);
});

test('a phone number that mixes spaces and hyphens stays in the text, as a date beside a number does', () => {
  assertStays(['054-123 4567', '054 123-4567', '+972 2 123-4567']);
});

test('a number written with no-break spaces stays in the text, where the browser keeps its order', () => {
  assertStays(['12\u00a0900', '12\u202f900', '1\u202f234\u202f567,89', '0555\u00a012\u00a034\u00a056']);
});

test('a date followed by a number stays in the text', () => {
  assert.deepEqual(isolated('بتاريخ 01-12-2026 10 قطع'), []);
  assertStays([
    '01-12-2026 100', '01-12-2026\u00a010', '01-12-26 1000', '01-12-2026 12 900',
    '01-12-2026 0555 12 34 56', '01-12-2026 05-12-2026', '2026\u201112\u201122 100', '01-2026 1500',
    '01-12-2026 08-12', '01-12-26 10 30', '01 2025-2026',
  ]);
});

test('a number followed by a date stays in the text', () => {
  assertStays([
    '05 01-12-2026', '05 2026-12-01', '0123 01-12-26', '100 01/12/2026', '+18 01-12-2026', '001 22-12-2026',
  ]);
});

test('hours, scores and ratios beside a number stay in the text', () => {
  assertStays([
    '08-12 14-18 20-22', '0800-1200 1400-1800', '14:30 100', '08:00-12:00 100', '100 14:30', '3:2 100', '02-01 100 200',
    '1:100 100', '5 100/200',
  ]);
});

test('a phone number beside another number is not cut out with it', () => {
  assertStays([
    '0555 12 34 56 10', '0555 12 34 56 24/7', '05 0555 12 34 56', '054-123-4567 100', '+213 555 12 34 56 10',
    '+213555123456 10', '+33 1 23 45 67 89 10', '+18 0555 12 34 56', '0555123456 0666123456',
    '0555 12 34 56 01-12-2026', '021 63 12 45 24', '02 123 4567 24', '+971 4 123 4567 24', '021 63 12 45 3',
  ]);
  assert.deepEqual(isolated('0555 12 34 56 / 0666 12 34 56'), ['0555 12 34 56', '0666 12 34 56']);
});

test('a list of codes or sizes stays in the text', () => {
  assertStays([
    '001 002 003', '001 002 003 004', '0100 0200 0300', '012 345', '0 100 200 300', '100 200 300 400',
    '00123 1 234 567',
  ]);
});

test('a number against a letter, a percent sign or a multiplication sign stays in the text', () => {
  assertStays(['15 128GB', '5 100x200', '5 100×200', '100×200 300', '10 100%', '%50 100', '\u066a50 100', '#10 100']);
});

test('numbers side by side in the form of an amount or a phone number are read as one', () => {
  for (const text of ['100 200 300', '5 825', '02 04 06 08 10', '010 020 030', '01 12 2026 10']) {
    assert.deepEqual(isolated(`متوفر ${text} فقط`), [text]);
  }
});

test('a number that continues a code, a path, a date or a time stays in the text', () => {
  for (const text of [
    'AB12 900', 'A0555123456', '/0555123456', '01/12 900', '-12 900', '.12 900', ',12 900', '01-12-2026 14:30',
  ]) {
    assert.deepEqual(isolated(text), [], text);
  }
});

test('a model and its storage stay in the text', () => {
  assertStays(['15 128', '16 256', '8 512']);
  assert.deepEqual(isolated('آيفون 15 128 جيجابايت بسعر 165 000 دج'), ['165 000']);
  assert.deepEqual(isolated('السعر 115 128 دج'), ['115 128']);
});

test('a number after a Latin word stays in the text, where it is drawn in order with the word', () => {
  assertStays([
    'Tel: 021 63 12 45 | Fax: 021 63 12 46', 'Basic 1 500، Pro 3 000', 'Call +213 555 12 34 56 now.',
    'وWhatsApp 0555 12 34 56', '[اتصل بنا](tel:+213555123456)',
  ]);
  assert.deepEqual(isolated('واتساب WhatsApp أو الهاتف 0555 12 34 56'), ['0555 12 34 56']);
  assert.deepEqual(isolated('الهاتف 0555 12 34 56 WhatsApp أو 021 63 12 45'), ['0555 12 34 56', '021 63 12 45']);
});

test('the Latin word before a number is found in any run of its line, and only where the browser looks', () => {
  assertStays([
    '**WhatsApp** : *0555 12 34 56* | **Telegram** : *0666 12 34 56*', '***WhatsApp*** : **0555 12 34 56**',
    '[WhatsApp](https://wa.me/213555123456) : 0555 12 34 56', '[**WhatsApp** 0555 12 34 56](https://wa.me/213555123456)',
    '`WhatsApp` : 0555 12 34 56',
  ]);
  assert.deepEqual(isolated('**الهاتف** : *0555 12 34 56*'), ['0555 12 34 56']);
  // A line break, and an address, which its link isolates.
  assert.deepEqual(isolated('عبر WhatsApp<br>0555 12 34 56'), ['0555 12 34 56']);
  assert.deepEqual(isolated('الموقع https://shop.example : 0555 12 34 56'), ['0555 12 34 56']);
});

// The median time of cutting `text`, after one reading that compiles the code.
function cutTime(text: string): number {
  const runs: InlineRun[] = [{ kind: 'text', text }];
  numbersApart(runs);
  const times = Array.from({ length: 21 }, () => {
    const started = performance.now();
    numbersApart(runs);
    return performance.now() - started;
  });
  return times.sort((a, b) => a - b)[10];
}

test('a line of 16,000 characters of digits, spaces, dots and hyphens is cut in a few milliseconds', () => {
  const units = [
    '0', '1 ', '1.', '1-', '1  ', '1..', '+', '+1', '+1 ', ' ', '.', '-', '123 ', '12 900  ', '0555 12 34 56, ',
    '1 .-', 'a1 234 ', '1:1 ', '0 ', '01-', '1/1 ', '0555 12 34 56 ', '+213 5 ', '00213-', '\u2011', '1\u2011',
    'a', 'ع', 'a 1 234, ', 'WhatsApp 0555 12 34 56 ',
  ];
  for (const unit of units) {
    const line = unit.repeat(Math.ceil(16_000 / unit.length));
    for (const text of [line, `${line}x`, `1${line}.`]) {
      const time = cutTime(text);
      assert.ok(time < 20, `${JSON.stringify(unit)}: ${time.toFixed(2)} ms per reading`);
    }
  }
});
