"use client";

import { useSyncExternalStore } from "react";
import { MoonIcon, SunIcon } from "@/components/ui/icons";

export type WorkbenchTheme = "dark" | "light";

export const THEME_STORAGE_KEY = "codecollab-theme";
export const THEME_CHANGE_EVENT = "codecollab-theme-change";

function subscribeToTheme(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === THEME_STORAGE_KEY) {
      const next =
        window.localStorage.getItem(THEME_STORAGE_KEY) === "light"
          ? "light"
          : "dark";
      document.documentElement.dataset.theme = next;
      document.documentElement.style.colorScheme = next;
      onStoreChange();
    }
  };

  window.addEventListener("storage", handleStorage);
  window.addEventListener(THEME_CHANGE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(THEME_CHANGE_EVENT, onStoreChange);
  };
}

export function getClientThemeSnapshot(): WorkbenchTheme {
  if (typeof document === "undefined") {
    return "dark";
  }
  const attr = document.documentElement.dataset.theme;
  if (attr === "light" || attr === "dark") {
    return attr;
  }
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === "light"
      ? "light"
      : "dark";
  } catch {
    return "dark";
  }
}

function getServerThemeSnapshot(): WorkbenchTheme {
  return "dark";
}

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const theme = useSyncExternalStore(
    subscribeToTheme,
    getClientThemeSnapshot,
    getServerThemeSnapshot
  );

  const isLight = theme === "light";

  function handleToggle() {
    const next: WorkbenchTheme = isLight ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    document.documentElement.style.colorScheme = next;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage write restriction
    }
    window.dispatchEvent(new CustomEvent(THEME_CHANGE_EVENT, { detail: next }));
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      data-testid="theme-toggle"
      aria-label={isLight ? "Switch to dark theme" : "Switch to light theme"}
      title={isLight ? "Switch to dark theme" : "Switch to light theme"}
      className={`wb-btn-secondary h-8 text-xs ${compact ? "w-8 px-0" : "px-2.5"}`}
    >
      {isLight ? <MoonIcon size={15} /> : <SunIcon size={15} />}
      {!compact ? (
        <span className="hidden sm:inline">{isLight ? "Dark" : "Light"}</span>
      ) : null}
    </button>
  );
}
