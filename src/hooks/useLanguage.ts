import { useCallback, useEffect, useState } from 'react';
import { LANGUAGE_STORAGE_KEY, parseStoredLang, type Lang } from '../i18n';

/** UI language (EN / ਪੰਜਾਬੀ), persisted in localStorage. */
export function useLanguage(): { lang: Lang; setLang: (lang: Lang) => void } {
  const [lang, setLangState] = useState<Lang>(() => {
    try {
      return parseStoredLang(window.localStorage.getItem(LANGUAGE_STORAGE_KEY));
    } catch {
      return 'en';
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    } catch {
      // ignore storage errors
    }
    document.documentElement.lang = lang === 'pa' ? 'pa' : 'en';
  }, [lang]);

  const setLang = useCallback((next: Lang) => setLangState(next), []);
  return { lang, setLang };
}
