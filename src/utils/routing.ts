export type RouteId =
  | "home"
  | "recipes"
  | "recipe"
  | "about"
  | "submit"
  | "contact"
  | "admin"
  | "privacy"
  | "terms"
  | "404";

export function detectRoute(): RouteId {
  const mainEl = document.querySelector<HTMLElement>("#page-content[data-route]");
  const attrRoute = mainEl?.dataset.route as RouteId | undefined;
  if (attrRoute) {
    return attrRoute;
  }
  const path = window.location.pathname.toLowerCase();
  if (path === "/" || path.endsWith("/index.html")) return "home";
  if (path.includes("admin")) return "admin";
  if (path.includes("recipes")) return "recipes";
  if (path.includes("recipe")) return "recipe";
  if (path.includes("about")) return "about";
  if (path.includes("submit")) return "submit";
  if (path.includes("contact")) return "contact";
  if (path.includes("privacy")) return "privacy";
  if (path.includes("terms")) return "terms";
  return "404";
}

export function getQueryParam(key: string): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get(key);
  } catch {
    return null;
  }
}

export function isSafeInternalRedirect(next: unknown): next is string {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//");
}
