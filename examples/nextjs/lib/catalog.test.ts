// The book search behind search_books: each filter narrows the books, no filter lists them all, and a page limit the
// model wrote as text counts as the number it names.

import assert from 'node:assert/strict';
import test from 'node:test';
import { BOOKS, LONGEST_BOOK, MOODS, pagesFromText, searchBooks } from './catalog.ts';

const titles = (books: { title: string }[]) => books.map((book) => book.title);

test('no filter lists every book, and each filter narrows them', () => {
  assert.deepEqual(titles(searchBooks({})), titles(BOOKS));
  assert.deepEqual(titles(searchBooks({ mood: 'calm' })), ['Piranesi', 'Gilead']);
  assert.deepEqual(titles(searchBooks({ maxPages: 300 })), ['Piranesi', 'Gilead']);
  assert.deepEqual(titles(searchBooks({ mood: 'adventurous', maxPages: 320 })), ['The Hobbit']);
});

test('a search with no match gives an empty list', () => {
  assert.deepEqual(searchBooks({ mood: 'cold', maxPages: 250 }), []);
});

test('the moods are the words of the catalog, and the longest book bounds the page limit', () => {
  assert.ok(MOODS.includes('cosy'));
  assert.ok(!MOODS.includes('cozy'));
  assert.equal(LONGEST_BOOK, 496);
});

test('a numeric string counts as its number, null as no limit, and any other value stays as it came', () => {
  assert.equal(pagesFromText('300'), 300);
  assert.equal(pagesFromText(' 300 '), 300);
  assert.equal(pagesFromText(300), 300);
  assert.equal(pagesFromText(null), undefined);
  assert.equal(pagesFromText(undefined), undefined);
  assert.equal(pagesFromText('300 pages'), '300 pages');
  assert.equal(pagesFromText(''), '');
});
