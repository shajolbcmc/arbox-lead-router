// lib/i18n/useI18n.ts
'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_LANGUAGE,
  LANGUAGE_DIRECTIONS,
  type Language,
  type TranslationKey,
  isLanguage,
  sourceLabel,
  statusLabel,
  translate,
} from './translations';

const STORAGE_KEY = 'arbox_language';
const COOKIE_KEY = 'arbox_language';
const LANGUAGE_EVENT = 'arbox-language-change';

function readCookieLanguage(): Language | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${COOKIE_KEY}=([^;]*)`));
  const value = match ? decodeURIComponent(match[1]) : null;
  return isLanguage(value) ? value : null;
}

function readStoredLanguage(): Language {
  if (typeof window === 'undefined') return DEFAULT_LANGUAGE;
  const localValue = window.localStorage.getItem(STORAGE_KEY);
  if (isLanguage(localValue)) return localValue;
  return readCookieLanguage() ?? DEFAULT_LANGUAGE;
}

function applyDocumentLanguage(language: Language) {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = language;
  document.documentElement.dir = LANGUAGE_DIRECTIONS[language];
}

function persistLanguage(language: Language) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(STORAGE_KEY, language);
  document.cookie = `${COOKIE_KEY}=${encodeURIComponent(language)}; path=/; max-age=31536000; SameSite=Lax`;
  applyDocumentLanguage(language);
  window.dispatchEvent(new CustomEvent(LANGUAGE_EVENT, { detail: { language } }));
}

export function useI18n() {
  const [language, setLanguageState] = useState<Language>(DEFAULT_LANGUAGE);

  useEffect(() => {
    const stored = readStoredLanguage();
    setLanguageState(stored);
    applyDocumentLanguage(stored);

    const handleLanguageChange = (event: Event) => {
      const customEvent = event as CustomEvent<{ language?: Language }>;
      const next = customEvent.detail?.language;
      if (isLanguage(next)) {
        setLanguageState(next);
        applyDocumentLanguage(next);
      }
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY && isLanguage(event.newValue)) {
        setLanguageState(event.newValue);
        applyDocumentLanguage(event.newValue);
      }
    };

    window.addEventListener(LANGUAGE_EVENT, handleLanguageChange as EventListener);
    window.addEventListener('storage', handleStorage);

    return () => {
      window.removeEventListener(LANGUAGE_EVENT, handleLanguageChange as EventListener);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const setLanguage = useCallback((next: Language) => {
    setLanguageState(next);
    persistLanguage(next);
  }, []);

  const t = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>) => translate(key, language, vars),
    [language]
  );

  const formatStatus = useCallback((status: string) => statusLabel(status, language), [language]);
  const formatSource = useCallback((source: string) => sourceLabel(source, language), [language]);
  const dateLocale = language === 'he' ? 'he-IL' : 'en-US';

  return {
    language,
    setLanguage,
    direction: LANGUAGE_DIRECTIONS[language as Language],
    isRtl: language === 'he',
    dateLocale,
    t,
    formatStatus,
    formatSource,
  };
}
