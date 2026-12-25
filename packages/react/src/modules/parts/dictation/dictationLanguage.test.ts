// The language a dictation asks the recognition for: the module's, or the page's own when it is none of the five built
// in ones, each with the region of the visitor's browser languages.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dictationLanguage } from './dictationLanguage.ts';

test('takes the region of the visitor\'s own language', () => {
  assert.equal(dictationLanguage('ar', ['fr-FR', 'ar-MA', 'en'], 'ar'), 'ar-MA');
  assert.equal(dictationLanguage('he', ['he-IL', 'en-US'], 'he'), 'he-IL');
});

test('falls to the language\'s most spoken region without one', () => {
  assert.equal(dictationLanguage('fr', ['en-US', 'fr'], 'fr'), 'fr-FR');
  assert.equal(dictationLanguage('zh', [], 'zh'), 'zh-CN');
});

test('a page in a language of its own is dictated in that language', () => {
  assert.equal(dictationLanguage('en', ['am-ET', 'en-US'], 'am'), 'am-ET');
  assert.equal(dictationLanguage('en', ['en-US'], 'am'), 'am-ET');
  assert.equal(dictationLanguage('en', ['en-IN', 'hi'], 'hi'), 'hi-IN');
  assert.equal(dictationLanguage('en', ['pt-PT'], 'pt'), 'pt-PT');
  assert.equal(dictationLanguage('en', ['pt-PT'], 'pt-BR'), 'pt-BR');
});

test('the module\'s language stays when the page names one of the five, or no language', () => {
  assert.equal(dictationLanguage('fr', ['fr-CA'], 'en-US'), 'fr-CA');
  for (const page of ['', 'zh-Hant', 'iw', 'english_us', '*']) {
    assert.equal(dictationLanguage('en', ['en-GB'], page), 'en-GB', page);
  }
});
