// The language the visitor dictates in: the module's language, with the region of the first of the
// visitor's browser languages that shares it, such as `he-IL` or `ar-MA`, so the recognition hears the
// visitor's accent. Without one, the language's most spoken region.
// A page in another language than the five built in ones brings its own words and leaves the module at one of the
// five, so there the visitor dictates in the language the page's `<html lang>` names, such as `am` or `hi`.

import type { Locale } from '../../../pickerMessages.ts';

const DEFAULT_REGIONS: Record<Locale, string> = {
  en: 'en-US',
  fr: 'fr-FR',
  he: 'he-IL',
  ar: 'ar-EG',
  zh: 'zh-CN',
};

function regionOf(language: string, browserLanguages: readonly string[]): string | undefined {
  return browserLanguages.find((tag) => tag.toLowerCase().split('-')[0] === language && tag.includes('-'));
}

// The page's language when it is none of the five, or undefined for one of them, and for a `lang` that is empty or no
// language tag.
function broughtLanguage(pageLanguage: string): Intl.Locale | undefined {
  try {
    const page = new Intl.Locale(pageLanguage);
    return page.language in DEFAULT_REGIONS ? undefined : page;
  } catch {
    return undefined;
  }
}

export function dictationLanguage(
  locale: Locale, browserLanguages: readonly string[], pageLanguage: string,
): string {
  const page = broughtLanguage(pageLanguage);
  if (!page) {
    return regionOf(locale, browserLanguages) ?? DEFAULT_REGIONS[locale];
  }
  if (page.region) {
    return `${page.language}-${page.region}`;
  }
  const { language, region } = page.maximize();
  return regionOf(page.language, browserLanguages) ?? (region ? `${language}-${region}` : language);
}
