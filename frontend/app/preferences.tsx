"use client";

import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode } from "react";
import { translate, type Translate } from "./messages";
import { languageKey, themeKey, type Language, type Theme } from "./preferences-config";

const preferenceEvent = "studplan-preferences";
const fallback = new Map<string, string>();

function subscribe(notify: () => void) {
  window.addEventListener(preferenceEvent, notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener(preferenceEvent, notify);
    window.removeEventListener("storage", notify);
  };
}

function readPreference(key: string) {
  if (fallback.has(key)) return fallback.get(key);
  try { return localStorage.getItem(key); }
  catch { return null; }
}

function writePreference(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
    fallback.delete(key);
  } catch {
    fallback.set(key, value);
  }
  window.dispatchEvent(new Event(preferenceEvent));
}

const serverLanguage = () => "ru" as const;
const serverTheme = () => "system" as const;

function readLanguage(): Language {
  return readPreference(languageKey) === "en" ? "en" : "ru";
}

function readTheme(): Theme {
  const value = readPreference(themeKey);
  return value === "light" || value === "dark" ? value : "system";
}

const Preferences = createContext<{ language: Language; theme: Theme; t: Translate } | null>(null);

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const language = useSyncExternalStore(subscribe, readLanguage, serverLanguage);
  const theme = useSyncExternalStore(subscribe, readTheme, serverTheme);

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = translate(language, "pageTitle");
    document.querySelector('meta[name="description"]')?.setAttribute("content", translate(language, "pageDescription"));
  }, [language]);

  useEffect(() => {
    const current = readTheme();
    if (current === "system") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = current;
  }, [theme]);

  return <Preferences.Provider value={{ language, theme, t: (key, values) => translate(language, key, values) }}>{children}</Preferences.Provider>;
}

export function usePreferences() {
  const context = useContext(Preferences);
  if (!context) throw new Error("PreferencesProvider is required");
  return context;
}

export function PreferenceControls({ className = "", children }: { className?: string; children?: ReactNode }) {
  const { language, theme, t } = usePreferences();

  return (
    <div className={`flex flex-wrap items-end gap-x-3 gap-y-2 ${className}`}>
      <label className="grid gap-1 text-xs font-medium text-muted">
        {t("language")}
        <select className="preference-select" value={language} onChange={(event) => writePreference(languageKey, event.target.value)}>
          <option value="ru" lang="ru">Русский</option>
          <option value="en" lang="en">English</option>
        </select>
      </label>
      <label className="grid gap-1 text-xs font-medium text-muted">
        {t("theme")}
        <select className="preference-select" value={theme} onChange={(event) => writePreference(themeKey, event.target.value)}>
          <option value="system">{t("system")}</option>
          <option value="light">{t("light")}</option>
          <option value="dark">{t("dark")}</option>
        </select>
      </label>
      {children}
    </div>
  );
}
