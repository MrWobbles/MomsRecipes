const HTML_ESCAPE_MAP: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function esc(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }
  return String(value).replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch] ?? ch);
}

export function safeUrl(url: unknown, fallback = "/"): string {
  if (typeof url !== "string") {
    return fallback;
  }
  const trimmed = url.trim();
  if (!trimmed) {
    return fallback;
  }
  if (trimmed.startsWith("//")) {
    return fallback;
  }
  if (
    trimmed.startsWith("/") ||
    trimmed.startsWith("#") ||
    trimmed.startsWith("index.html") ||
    trimmed.startsWith("recipes.html") ||
    trimmed.startsWith("recipe.html") ||
    trimmed.startsWith("about.html") ||
    trimmed.startsWith("submit.html") ||
    trimmed.startsWith("contact.html") ||
    trimmed.startsWith("privacy.html") ||
    trimmed.startsWith("terms.html") ||
    trimmed.startsWith("404.html")
  ) {
    return trimmed;
  }
  if (/^data:image\/(svg\+xml|png|jpeg|webp);/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === "https:" ||
      parsed.protocol === "http:" ||
      parsed.protocol === "mailto:" ||
      parsed.protocol === "tel:"
    ) {
      return trimmed;
    }
  } catch {
    return fallback;
  }
  return fallback;
}

const SAFE_ICON_PATTERN = /^[a-z0-9-\s]+$/i;

export function safeFaClass(iconClass: unknown, fallback = "mr-icon"): string {
  if (typeof iconClass !== "string") {
    return fallback;
  }
  const trimmed = iconClass.trim();
  return SAFE_ICON_PATTERN.test(trimmed) ? trimmed : fallback;
}
