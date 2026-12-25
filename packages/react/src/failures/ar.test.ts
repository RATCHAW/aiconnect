// Arabic plan failures use the same subscription terminology as the web account offer.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arFailures } from './ar.ts';

const planCodes = ['plan_inactive', 'plan_budget_spent', 'plan_level_not_included'] as const;

test('Arabic plan failures call the plan a subscription in the wallet and on the web', () => {
  for (const code of planCodes) {
    const walletLine = arFailures.codes[code];
    const webLine = arFailures.web[code];
    assert.ok(webLine, `Missing Arabic web message for ${code}`);
    for (const line of [walletLine, webLine]) {
      assert.match(line, /اشتراك/, code);
      assert.doesNotMatch(line, /خطة/, code);
    }
    assert.match(walletLine, /\{wallet\}/, code);
    assert.doesNotMatch(webLine, /\{wallet\}/, code);
  }
  assert.match(arFailures.codes.free_week_used, /اشتراك/);
  assert.doesNotMatch(arFailures.codes.free_week_used, /خطة/);
});

test('Arabic wallet plan failures tell visitors to open the wallet before choosing a subscription', () => {
  assert.match(arFailures.codes.plan_inactive, /افتح \{wallet\} واختر اشتراكًا/);
  assert.match(arFailures.codes.plan_budget_spent, /افتح \{wallet\} وانتقل إلى اشتراك أكبر/);
});
