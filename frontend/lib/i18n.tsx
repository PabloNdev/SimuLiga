"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";

export type Locale = "es" | "en";

const STORAGE_KEY = "simuliga-locale";

interface LocaleContextValue {
  locale: Locale;
  isEn: boolean;
  setLocale: (next: Locale) => void;
  toggleLocale: () => void;
  tr: (es: string, en: string) => string;
}

const LocaleContext = createContext<LocaleContextValue>({
  locale: "es",
  isEn: false,
  setLocale: () => {},
  toggleLocale: () => {},
  tr: (es) => es,
});

const listeners = new Set<() => void>();
let cachedLocale: Locale | null = null;

function readStoredLocale(): Locale {
  if (cachedLocale !== null) return cachedLocale;
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "en" || saved === "es") {
      cachedLocale = saved;
      return saved;
    }
  } catch {
    // Storage can be unavailable in private mode.
  }
  cachedLocale = "es";
  return "es";
}

function getServerSnapshot(): Locale {
  return "es";
}

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  function onStorage(event: StorageEvent) {
    if (event.key === STORAGE_KEY) {
      cachedLocale = event.newValue === "en" ? "en" : "es";
      callback();
    }
  }
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

function writeLocale(next: Locale) {
  cachedLocale = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Storage can be unavailable in private mode.
  }
  for (const listener of listeners) {
    listener();
  }
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  const locale = useSyncExternalStore(
    subscribe,
    readStoredLocale,
    getServerSnapshot
  );

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    writeLocale(next);
  }, []);

  const toggleLocale = useCallback(() => {
    writeLocale(locale === "es" ? "en" : "es");
  }, [locale]);

  const value = useMemo<LocaleContextValue>(
    () => ({
      locale,
      isEn: locale === "en",
      setLocale,
      toggleLocale,
      tr: (es: string, en: string) => (locale === "en" ? en : es),
    }),
    [locale, setLocale, toggleLocale]
  );

  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  );
}

export function useLocale(): LocaleContextValue {
  return useContext(LocaleContext);
}
