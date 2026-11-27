import type { SiteConfig } from "../types/recipe.js";
import type { RouteId } from "../utils/routing.js";
import { esc, safeUrl } from "../utils/sanitize.js";

let headerDocumentListenersBound = false;

export function renderHeader(config: SiteConfig, activeRoute: RouteId): string {
  const navLinksHtml = config.navLinks
    .map((item) => {
      const isCurrent =
        item.routeId === activeRoute ||
        (activeRoute === "recipe" && item.routeId === "recipes");
      const ariaCurrent = isCurrent ? ' aria-current="page"' : "";
      return `<a class="mr-nav__link" href="${safeUrl(item.href)}"${ariaCurrent}>${esc(
        item.label,
      )}</a>`;
    })
    .join("");

  return `
    <div class="mr-container mr-header__inner">
      <a class="mr-brand" href="/index.html" aria-label="${esc(config.siteName)} — home">
        <svg class="mr-brand__mark" viewBox="0 0 32 32" aria-hidden="true">
          <path d="M4 8.5c4-1.9 7.8-1.6 12 .9 4.2-2.5 8-2.8 12-.9v16c-4-1.9-7.8-1.6-12 .9-4.2-2.5-8-2.8-12-.9Z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" />
          <path d="M16 9.4v16" stroke="currentColor" stroke-width="2.4" />
          <circle cx="25" cy="6" r="3.2" fill="var(--color-surface-sage)" />
        </svg>
        <span class="mr-brand__word">${esc(config.siteName)}</span>
      </a>

      <nav class="mr-nav" id="site-nav" aria-label="Primary Navigation">
        ${navLinksHtml}
        <a class="mr-nav__cta" href="/recipes.html">Browse Flow Recipes</a>
      </nav>

      <div class="mr-header__tools">
        <a class="mr-header__search" href="/recipes.html#search">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
          <span>Search</span>
        </a>
        <a class="mr-btn mr-btn--outline mr-header__cta" href="/recipes.html">Open Recipe Box</a>
        <button class="mr-burger" id="site-burger" type="button" aria-expanded="false" aria-controls="site-nav" aria-label="Open menu">
          <span></span><span></span><span></span>
        </button>
      </div>
    </div>
  `;
}

export function mountHeader(config: SiteConfig, activeRoute: RouteId): void {
  const headerEl = document.getElementById("site-header");
  if (!headerEl) return;
  headerEl.innerHTML = renderHeader(config, activeRoute);

  const burger = document.getElementById("site-burger") as HTMLButtonElement | null;
  const nav = document.getElementById("site-nav");
  if (!burger || !nav) return;

  const setMenu = (open: boolean, returnFocus = false): void => {
    nav.classList.toggle("mr-nav--open", open);
    burger.setAttribute("aria-expanded", String(open));
    burger.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    if (open) {
      const firstLink = nav.querySelector<HTMLAnchorElement>("a");
      firstLink?.focus();
    } else if (returnFocus) {
      burger.focus();
    }
  };

  burger.addEventListener("click", () => {
    const isOpen = burger.getAttribute("aria-expanded") === "true";
    setMenu(!isOpen);
  });

  if (!headerDocumentListenersBound) {
    headerDocumentListenersBound = true;
    document.addEventListener("keydown", (e: KeyboardEvent) => {
      const currentNav = document.getElementById("site-nav");
      const currentBurger = document.getElementById("site-burger") as HTMLButtonElement | null;
      if (e.key === "Escape" && currentNav?.classList.contains("mr-nav--open")) {
        currentNav.classList.remove("mr-nav--open");
        currentBurger?.setAttribute("aria-expanded", "false");
        currentBurger?.setAttribute("aria-label", "Open menu");
        currentBurger?.focus();
      }
    });

    document.addEventListener("click", (e: MouseEvent) => {
      const currentNav = document.getElementById("site-nav");
      const currentBurger = document.getElementById("site-burger");
      const target = e.target as Node | null;
      if (
        currentNav?.classList.contains("mr-nav--open") &&
        target &&
        !currentNav.contains(target) &&
        !currentBurger?.contains(target)
      ) {
        currentNav.classList.remove("mr-nav--open");
        currentBurger?.setAttribute("aria-expanded", "false");
        currentBurger?.setAttribute("aria-label", "Open menu");
      }
    });
  }
}
