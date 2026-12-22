import {
  checkAdminSession,
  importRecipeFromWebsiteUrl,
} from "../services/apiClient.js";
import type { SiteConfig } from "../types/recipe.js";
import { loadCartCount } from "../utils/mealPlanStore.js";
import type { RouteId } from "../utils/routing.js";
import { esc, safeUrl } from "../utils/sanitize.js";
import { showToast } from "../utils/seoMeta.js";

let headerDocumentListenersBound = false;

export function renderHeader(config: SiteConfig, activeRoute: RouteId): string {
  const cartCount = loadCartCount();
  const navLinksHtml = config.navLinks
    .map((item) => {
      const isCurrent =
        item.routeId === activeRoute ||
        (activeRoute === "recipe" && item.routeId === "recipes");
      const ariaCurrent = isCurrent ? ' aria-current="page"' : "";
      const badgeHtml =
        item.routeId === "cart"
          ? ` <span id="header-cart-badge" class="mr-pill mr-pill--sage" style="padding: 0.1rem 0.45rem; font-size: 0.72rem; margin-left: 0.25rem;"${
              cartCount === 0 ? " hidden" : ""
            }>${cartCount}</span>`
          : "";
      return `<a class="mr-nav__link" href="${safeUrl(item.href)}"${ariaCurrent}>${esc(
        item.label,
      )}${badgeHtml}</a>`;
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
        <a class="mr-nav__cta" href="/admin.html">Kitchen Studio (Admin)</a>
      </nav>

      <div class="mr-header__tools">
        <a class="mr-header__search" href="/recipes.html#search">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
          <span>Search</span>
        </a>
        <a class="mr-btn mr-btn--outline mr-header__cta" href="/admin.html"${activeRoute === "admin" ? ' aria-current="page"' : ""}>Kitchen Studio</a>
        <button class="mr-burger" id="site-burger" type="button" aria-expanded="false" aria-controls="site-nav" aria-label="Open menu">
          <span></span><span></span><span></span>
        </button>
      </div>
    </div>

    <!-- Quick-Add Bar: Hidden by default, revealed automatically only when Mom is signed in -->
    <div class="mr-container" id="quick-add-bar" hidden>
      <form id="header-quick-add-form" style="display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; padding: 0.7rem 1rem; margin-bottom: 0.5rem; border-radius: var(--radius-card); background-color: var(--color-surface-sage);" novalidate>
        <label for="header-quick-url" style="font-family: var(--font-heading); font-size: var(--text-xs); font-weight: 700; color: var(--color-text-sage); white-space: nowrap;">
          ➕ Quick-Add Recipe Link:
        </label>
        <input
          class="mr-input"
          id="header-quick-url"
          type="url"
          placeholder="Paste any recipe website URL here..."
          style="flex: 1 1 16rem; min-height: 2.5rem; padding: 0.45rem 0.9rem; font-size: var(--text-sm); background-color: var(--color-surface-default);"
          required
        />
        <button class="mr-btn mr-btn--primary mr-btn--sm" type="submit" id="header-quick-btn">
          Add to Recipe Box
        </button>
        <a class="mr-btn mr-btn--soft mr-btn--sm" href="/admin.html">Studio</a>
      </form>
    </div>
  `;
}

export function mountHeader(config: SiteConfig, activeRoute: RouteId): void {
  const headerEl = document.getElementById("site-header");
  if (!headerEl) return;
  headerEl.innerHTML = renderHeader(config, activeRoute);

  const burger = document.getElementById("site-burger") as HTMLButtonElement | null;
  const nav = document.getElementById("site-nav");
  if (burger && nav) {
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
  }

  if (!headerDocumentListenersBound) {
    headerDocumentListenersBound = true;
    window.addEventListener("mr:cart-change", () => {
      const badge = document.getElementById("header-cart-badge");
      if (!badge) return;
      const count = loadCartCount();
      badge.textContent = String(count);
      badge.hidden = count === 0;
    });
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

  // Reveal Quick-Add URL Bar across the site whenever Mom is signed in
  if (activeRoute !== "admin") {
    void checkAdminSession().then((session) => {
      if (!session.authenticated) return;
      const bar = document.getElementById("quick-add-bar");
      const form = document.getElementById("header-quick-add-form") as HTMLFormElement | null;
      const input = document.getElementById("header-quick-url") as HTMLInputElement | null;
      const btn = document.getElementById("header-quick-btn") as HTMLButtonElement | null;
      if (!bar || !form || !input || !btn) return;

      bar.hidden = false;
      form.addEventListener("submit", async (e: SubmitEvent) => {
        e.preventDefault();
        const url = input.value.trim();
        if (!url) {
          input.focus();
          return;
        }
        btn.disabled = true;
        btn.textContent = "Converting…";
        const res = await importRecipeFromWebsiteUrl(url, true);
        btn.disabled = false;
        btn.textContent = "Add to Recipe Box";

        if (res.ok && res.recipe) {
          showToast(res.message);
          window.location.href = `/recipe.html?slug=${encodeURIComponent(res.recipe.slug)}`;
        } else {
          showToast(res.message);
        }
      });
    });
  }
}
