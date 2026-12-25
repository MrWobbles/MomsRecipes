export interface KitchenUserPrefs {
  readonly darkMode?: boolean;
  readonly largeText?: boolean;
  readonly keepAwake?: boolean;
  readonly voiceControl?: boolean;
  readonly autoFooter?: boolean;
}

const PREFS_COOKIE_NAME = "mr_prefs_v1";
const PREFS_STORAGE_KEY = "mr_prefs_v1";
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

function readRawCookie(name: string): string | null {
  try {
    const pairs = document.cookie.split("; ");
    for (const pair of pairs) {
      const eqIdx = pair.indexOf("=");
      if (eqIdx === -1) continue;
      const key = pair.slice(0, eqIdx);
      if (key === name) {
        return decodeURIComponent(pair.slice(eqIdx + 1));
      }
    }
  } catch {
    // Ignore cookie read errors
  }
  return null;
}

function writeRawCookie(name: string, value: string): void {
  try {
    const securePart = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${name}=${encodeURIComponent(
      value,
    )}; Path=/; Max-Age=${ONE_YEAR_SECONDS}; SameSite=Lax${securePart}`;
  } catch {
    // Ignore cookie write errors
  }
}

function parsePrefsJson(raw: string | null): KitchenUserPrefs | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    const obj = parsed as Record<string, unknown>;
    return {
      darkMode: typeof obj.darkMode === "boolean" ? obj.darkMode : undefined,
      largeText: typeof obj.largeText === "boolean" ? obj.largeText : undefined,
      keepAwake: typeof obj.keepAwake === "boolean" ? obj.keepAwake : undefined,
      voiceControl:
        typeof obj.voiceControl === "boolean" ? obj.voiceControl : undefined,
      autoFooter:
        typeof obj.autoFooter === "boolean" ? obj.autoFooter : undefined,
    };
  } catch {
    return null;
  }
}

export function loadUserPrefs(): KitchenUserPrefs {
  const fromCookie = parsePrefsJson(readRawCookie(PREFS_COOKIE_NAME));
  if (fromCookie) {
    return fromCookie;
  }

  // Fallback to localStorage (and migrate legacy keys if present)
  try {
    const fromStorage = parsePrefsJson(
      window.localStorage.getItem(PREFS_STORAGE_KEY),
    );
    if (fromStorage) {
      writeRawCookie(PREFS_COOKIE_NAME, JSON.stringify(fromStorage));
      return fromStorage;
    }

    const legacyDark = window.localStorage.getItem("mr-theme-mode");
    const legacyLarge = window.localStorage.getItem("mr-recipe-large-text");
    const legacyAutoFooter = window.localStorage.getItem("mr-flow-auto-footer");
    if (legacyDark || legacyLarge || legacyAutoFooter) {
      const migrated: KitchenUserPrefs = {
        darkMode: legacyDark === "dark" ? true : legacyDark === "light" ? false : undefined,
        largeText: legacyLarge === "true" ? true : undefined,
        autoFooter: legacyAutoFooter === "true" ? true : undefined,
      };
      writeRawCookie(PREFS_COOKIE_NAME, JSON.stringify(migrated));
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(migrated));
      return migrated;
    }
  } catch {
    // Ignore storage errors
  }

  return {};
}

export function updateUserPrefs(
  patch: Partial<KitchenUserPrefs>,
): KitchenUserPrefs {
  const current = loadUserPrefs();
  const next: KitchenUserPrefs = {
    ...current,
    ...patch,
  };
  const serialized = JSON.stringify(next);
  writeRawCookie(PREFS_COOKIE_NAME, serialized);
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, serialized);
  } catch {
    // Ignore storage errors
  }
  return next;
}
