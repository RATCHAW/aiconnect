// The language the browser's speech recognition hears on a page in a language the modules do not ship, whose
// `<html lang>` names it, and on a page in one of theirs. The recognition is played and keeps the language it was
// given, on Chromium's fake microphone.

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

test.use({
  launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
  permissions: ['microphone'],
  locale: 'en-GB',
});

type HeardWindow = Window & { heardLanguages: string[] };

// Records the language of each recognition that starts.
async function playRecognition(page: Page) {
  await page.addInitScript(() => {
    const heardLanguages: string[] = [];
    class PlayedRecognition {
      lang = '';
      onend: (() => void) | null = null;
      start() {
        heardLanguages.push(this.lang);
      }
      stop() {
        setTimeout(() => this.onend?.());
      }
      abort() {
        setTimeout(() => this.onend?.());
      }
    }
    Object.assign(window, {
      heardLanguages, SpeechRecognition: PlayedRecognition, webkitSpeechRecognition: PlayedRecognition,
    });
  });
}

for (const [pageLanguage, heard] of [['am', 'am-ET'], ['pt-BR', 'pt-BR'], ['en', 'en-GB']]) {
  test(`a page in ${pageLanguage} is dictated in ${heard}`, async ({ page }) => {
    await playRecognition(page);
    await page.goto('/?module=inline&attachments');
    const dictate = page.getByRole('button', { name: 'Dictate' });
    await expect(dictate).toBeVisible();
    // The demo writes its own locale in `<html lang>` as it draws, so the page's language comes after.
    await page.evaluate((language) => {
      document.documentElement.lang = language;
    }, pageLanguage);
    await dictate.click();
    await expect.poll(() => page.evaluate(() => (window as unknown as HeardWindow).heardLanguages)).toEqual([heard]);
  });
}
