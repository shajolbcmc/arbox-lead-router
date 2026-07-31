// lib/i18n/useI18n.ts
'use client';

import { useCallback, useEffect } from 'react';
import {
  LANGUAGE_DIRECTIONS,
  type Language,
  type TranslationKey,
  operationalMessageLabel,
  sourceLabel,
  statusLabel,
  translate,
} from './translations';

const LANGUAGE: Language = 'he';
const STORAGE_KEY = 'arbox_language';
const COOKIE_KEY = 'arbox_language';

function applyHebrewDocumentLanguage() {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = LANGUAGE;
  document.documentElement.dir = LANGUAGE_DIRECTIONS[LANGUAGE];
}

function persistHebrewLanguage() {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(STORAGE_KEY, LANGUAGE);
  document.cookie = `${COOKIE_KEY}=${LANGUAGE}; path=/; max-age=31536000; SameSite=Lax`;
  applyHebrewDocumentLanguage();
}

export function useI18n() {
  useEffect(() => {
    persistHebrewLanguage();
  }, []);

  const setLanguage = useCallback((_next: Language) => {
    persistHebrewLanguage();
  }, []);

  const t = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>) => translate(key, LANGUAGE, vars),
    []
  );

  const formatStatus = useCallback((status: string) => statusLabel(status, LANGUAGE), []);
  const formatSource = useCallback((source: string) => sourceLabel(source, LANGUAGE), []);
  const formatOperationalMessage = useCallback((message: string) => operationalMessageLabel(message, LANGUAGE), []);

  return {
    language: LANGUAGE,
    setLanguage,
    direction: LANGUAGE_DIRECTIONS[LANGUAGE],
    isRtl: true,
    dateLocale: 'he-IL',
    t,
    formatStatus,
    formatSource,
    formatOperationalMessage,
  };
}
