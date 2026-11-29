import { searchWalmartProducts } from "../services/apiClient.js";
import type {
  WalmartIngredientSearchResult,
  WalmartProductOption,
} from "../types/cart.js";
import type { SiteConfig } from "../types/recipe.js";
import {
  clearCartItems,
  loadCartItems,
  saveCartItems,
  type StoredCartItem,
} from "../utils/mealPlanStore.js";
import { esc, safeUrl } from "../utils/sanitize.js";
import { showToast, syncPageMeta } from "../utils/seoMeta.js";

interface RuntimeCartItem extends StoredCartItem {
  searchUrl: string;
  options: WalmartProductOption[];
  selectedOptionIndex: number;
  substituting: boolean;
  loadingSub: boolean;
}

function formatPrice(val: number): string {
  return `$${val.toFixed(2)}`;
}

function hydrateItems(stored: readonly StoredCartItem[]): RuntimeCartItem[] {
  return stored.map((s) => ({
    ...s,
    sources: [...s.sources],
    searchUrl: `https://www.walmart.com/search?q=${encodeURIComponent(s.query)}`,
    options: [],
    selectedOptionIndex: 0,
    substituting: false,
    loadingSub: false,
  }));
}

function persistRuntimeItems(items: readonly RuntimeCartItem[]): void {
  saveCartItems(
    items.map((i) => ({
      id: i.id,
      query: i.query,
      displayName: i.displayName,
      sources: i.sources,
      quantity: i.quantity,
      removed: i.removed,
      addedInWalmart: i.addedInWalmart,
    })),
  );
}

export function renderCartPage(_config: SiteConfig): string {
  return `
    <section class="mr-phead" aria-labelledby="cart-title">
      <div class="mr-container">
        <div class="mr-phead__inner">
          <p class="mr-note">Grocery Cart Builder</p>
          <h1 id="cart-title">Your <span class="mr-hl">W</span>almart Cart</h1>
          <p class="mr-phead__lede">
            Review the ingredients you added from your recipes, check prices, swap substitutions, remove pantry staples, and open straight into the Walmart app or website.
          </p>
        </div>
      </div>
    </section>

    <section class="mr-section mr-section--tight" aria-label="Walmart Grocery Cart Review">
      <div class="mr-container mr-cart-layout">
        <div class="mr-cart-card" id="cart-review-section">
          <div class="mr-cart-card__head">
            <div>
              <h2>Ingredients to Buy</h2>
              <p class="mr-cart-card__sub" id="cart-review-sub">Loading your cart…</p>
            </div>
            <div class="mr-cart-card__actions">
              <a class="mr-btn mr-btn--soft mr-btn--sm" href="/recipes.html">+ Browse Recipes</a>
              <button class="mr-btn mr-btn--soft mr-btn--sm" type="button" id="cart-refresh-walmart">↻ Refresh Prices</button>
              <button class="mr-btn mr-btn--outline mr-btn--sm" type="button" id="cart-clear-all">Clear Cart</button>
            </div>
          </div>

          <div id="cart-api-banner"></div>
          <div id="cart-items-root"></div>

          <form class="mr-cart-add-custom" id="cart-add-custom-form" novalidate>
            <label class="mr-sr-only" for="cart-custom-input">Add extra grocery item</label>
            <input class="mr-input" id="cart-custom-input" type="text" placeholder="Add an extra item (e.g. paper towels, milk, parchment paper)..." />
            <button class="mr-btn mr-btn--soft mr-btn--sm" type="submit">+ Add Item</button>
          </form>

          <div id="cart-removed-root"></div>
          <div class="mr-cart-summary" id="cart-summary-bar"></div>
        </div>
      </div>
    </section>
  `;
}

export function mountCartPage(config: SiteConfig): void {
  syncPageMeta(
    `Walmart Grocery Cart — ${config.siteName}`,
    "Review recipe ingredients, check Walmart prices, swap substitutions, remove items, and send to Walmart.",
  );

  const itemsRoot = document.getElementById("cart-items-root");
  const removedRoot = document.getElementById("cart-removed-root");
  const summaryBar = document.getElementById("cart-summary-bar");
  const reviewSub = document.getElementById("cart-review-sub");
  const apiBannerEl = document.getElementById("cart-api-banner");
  const refreshBtn = document.getElementById("cart-refresh-walmart") as HTMLButtonElement | null;

  if (!itemsRoot || !removedRoot || !summaryBar) return;

  let cartLines: RuntimeCartItem[] = hydrateItems(loadCartItems());
  let walmartConfigured = false;
  let walmartBannerMessage = "";
  let isFetchingPrices = false;
  const walmartCache = new Map<string, WalmartIngredientSearchResult>();

  const applyCachedMatches = (lines: RuntimeCartItem[]): void => {
    for (const line of lines) {
      const hit = walmartCache.get(line.query.toLowerCase());
      if (hit) {
        line.searchUrl = hit.searchUrl;
        line.options = [...hit.options];
        if (line.selectedOptionIndex >= line.options.length) {
          line.selectedOptionIndex = 0;
        }
      }
    }
  };

  const renderCartItems = (): void => {
    const activeLines = cartLines.filter((l) => !l.removed);
    const removedLines = cartLines.filter((l) => l.removed);

    if (reviewSub) {
      reviewSub.textContent =
        activeLines.length === 0
          ? "Your cart is empty — add ingredients from any recipe page or add a custom item below."
          : `${activeLines.length} active item${activeLines.length === 1 ? "" : "s"} ready for Walmart.`;
    }

    if (apiBannerEl) {
      if (isFetchingPrices) {
        apiBannerEl.innerHTML = `<div class="mr-cart-banner mr-cart-banner--info">Looking up Walmart products &amp; prices…</div>`;
      } else if (!walmartConfigured && activeLines.length > 0) {
        apiBannerEl.innerHTML = `
          <div class="mr-cart-banner mr-cart-banner--note">
            <strong>1-Tap Walmart Mode:</strong> ${esc(
              walmartBannerMessage ||
                "Tap any item to open it directly in the Walmart app/website, or add your Walmart.io Affiliate API keys to show live prices and 1-click multi-item cart links.",
            )}
          </div>
        `;
      } else {
        apiBannerEl.innerHTML = "";
      }
    }

    if (activeLines.length === 0) {
      itemsRoot.innerHTML = `
        <div class="mr-cart-empty">
          <p>No ingredients in your cart yet.</p>
          <p style="margin-top: 0.4rem;">Open any recipe and click <strong>🛒 Add All Ingredients to Cart</strong> or tap <strong>+🛒</strong> next to individual ingredients.</p>
          <div style="margin-top: 1rem;">
            <a class="mr-btn mr-btn--primary mr-btn--sm" href="/recipes.html">Browse Recipes →</a>
          </div>
        </div>
      `;
    } else {
      itemsRoot.innerHTML = `
        <div class="mr-cart-list">
          ${activeLines
            .map((line) => {
              const selectedOpt = line.options[line.selectedOptionIndex] ?? null;
              const unitPrice = selectedOpt?.salePrice ?? null;
              const lineTotal = unitPrice !== null ? unitPrice * line.quantity : null;
              const walmartHref = selectedOpt?.productUrl || line.searchUrl;
              const sourcesHtml = line.sources
                .map(
                  (s) =>
                    `<span class="mr-cart-item__src">${esc(s.amountLabel)} · ${esc(s.recipeTitle)}</span>`,
                )
                .join("");

              const subPanelHtml = line.substituting
                ? `
                  <div class="mr-cart-subpanel">
                    <div class="mr-cart-subpanel__search">
                      <input
                        class="mr-input"
                        type="text"
                        value="${esc(line.query)}"
                        placeholder="Type replacement ingredient or brand..."
                        aria-label="Search Walmart substitute for ${esc(line.displayName)}"
                        data-sub-input="${esc(line.id)}"
                      />
                      <button class="mr-btn mr-btn--primary mr-btn--sm" type="button" data-sub-search="${esc(line.id)}" ${
                        line.loadingSub ? "disabled" : ""
                      }>${line.loadingSub ? "Searching…" : "Find Substitute"}</button>
                      <button class="mr-btn mr-btn--soft mr-btn--sm" type="button" data-sub-close="${esc(line.id)}">Done</button>
                    </div>
                    ${
                      line.options.length > 0
                        ? `
                      <div class="mr-cart-subpanel__opts">
                        ${line.options
                          .map((opt, optIdx) => {
                            const isPicked = optIdx === line.selectedOptionIndex;
                            return `
                              <button type="button" class="mr-cart-opt ${isPicked ? "is-picked" : ""}" data-pick-opt="${esc(line.id)}" data-opt-idx="${optIdx}">
                                <img src="${safeUrl(opt.thumbnailUrl)}" alt="" width="44" height="44" loading="lazy" />
                                <span class="mr-cart-opt__name">${esc(opt.name)}</span>
                                <span class="mr-cart-opt__price">${opt.salePrice !== null ? formatPrice(opt.salePrice) : "—"}</span>
                              </button>
                            `;
                          })
                          .join("")}
                      </div>`
                        : `<p class="mr-cart-subpanel__hint">Type any brand or substitute above (e.g. "organic butter" or "almond milk") and click <strong>Find Substitute</strong> to update your Walmart link &amp; matches.</p>`
                    }
                  </div>
                `
                : "";

              return `
                <div class="mr-cart-item ${line.addedInWalmart ? "mr-cart-item--done" : ""}" data-cart-line="${esc(line.id)}">
                  <div class="mr-cart-item__main">
                    ${
                      selectedOpt
                        ? `<img class="mr-cart-item__img" src="${safeUrl(selectedOpt.thumbnailUrl)}" alt="" width="56" height="56" loading="lazy" />`
                        : `<div class="mr-cart-item__icon" aria-hidden="true">🛒</div>`
                    }
                    <div class="mr-cart-item__body">
                      <div class="mr-cart-item__title-row">
                        <strong>${esc(selectedOpt ? selectedOpt.name : line.displayName)}</strong>
                        ${
                          lineTotal !== null
                            ? `<span class="mr-cart-item__price">${formatPrice(lineTotal)}${
                                line.quantity > 1 && unitPrice !== null
                                  ? ` <small>(${formatPrice(unitPrice)} ea)</small>`
                                  : ""
                              }</span>`
                            : `<span class="mr-cart-item__price mr-cart-item__price--est">Walmart item</span>`
                        }
                      </div>
                      <div class="mr-cart-item__sources">${sourcesHtml}</div>
                      <div class="mr-cart-item__controls">
                        <div class="mr-cart-qty" role="group" aria-label="Quantity for ${esc(line.displayName)}">
                          <button type="button" data-qty-dec="${esc(line.id)}" aria-label="Decrease quantity">−</button>
                          <span>${line.quantity}</span>
                          <button type="button" data-qty-inc="${esc(line.id)}" aria-label="Increase quantity">+</button>
                        </div>
                        <button type="button" class="mr-cart-mini-btn" data-toggle-sub="${esc(line.id)}">⇄ Substitute</button>
                        <a class="mr-cart-mini-btn mr-cart-mini-btn--wm" href="${safeUrl(walmartHref)}" target="_blank" rel="noopener noreferrer" data-mark-wm="${esc(line.id)}">
                          ${line.addedInWalmart ? "✓ Opened in Walmart" : "Open in Walmart ↗"}
                        </a>
                        <button type="button" class="mr-cart-mini-btn mr-cart-mini-btn--danger" data-remove-line="${esc(line.id)}">✕ Remove</button>
                      </div>
                    </div>
                  </div>
                  ${subPanelHtml}
                </div>
              `;
            })
            .join("")}
        </div>
      `;
    }

    if (removedLines.length > 0) {
      removedRoot.innerHTML = `
        <details class="mr-cart-removed">
          <summary>Removed / Already Have in Pantry (${removedLines.length})</summary>
          <div class="mr-cart-removed__list">
            ${removedLines
              .map(
                (l) => `
              <div class="mr-cart-removed__row">
                <span>${esc(l.displayName)}</span>
                <button type="button" class="mr-cart-mini-btn" data-restore-line="${esc(l.id)}">↩ Restore</button>
              </div>`,
              )
              .join("")}
          </div>
        </details>
      `;
    } else {
      removedRoot.innerHTML = "";
    }

    const pricedLines = activeLines.filter(
      (l) => (l.options[l.selectedOptionIndex]?.salePrice ?? null) !== null,
    );
    const estimatedTotal = pricedLines.reduce((sum, l) => {
      const price = l.options[l.selectedOptionIndex]?.salePrice ?? 0;
      return sum + price * l.quantity;
    }, 0);
    const totalPackages = activeLines.reduce((sum, l) => sum + l.quantity, 0);

    const matchedIdsPayload = activeLines
      .map((l) => {
        const opt = l.options[l.selectedOptionIndex];
        if (!opt?.itemId) return null;
        return l.quantity > 1 ? `${opt.itemId}_${l.quantity}` : opt.itemId;
      })
      .filter((x): x is string => Boolean(x));

    const multiCartUrl =
      matchedIdsPayload.length > 0
        ? `https://affil.walmart.com/cart/addToCart?items=${encodeURIComponent(
            matchedIdsPayload.join(","),
          )}`
        : null;

    summaryBar.innerHTML = `
      <div class="mr-cart-summary__totals">
        <div>
          <span class="mr-cart-summary__label">Active Cart Items</span>
          <strong>${activeLines.length} item${activeLines.length === 1 ? "" : "s"} (${totalPackages} qty)</strong>
        </div>
        ${
          pricedLines.length > 0
            ? `
          <div>
            <span class="mr-cart-summary__label">Estimated Walmart Subtotal</span>
            <strong>${formatPrice(estimatedTotal)}</strong>
          </div>`
            : ""
        }
      </div>
      <div class="mr-cart-summary__btns">
        <button class="mr-btn mr-btn--soft mr-btn--sm" type="button" id="cart-copy-list" ${
          activeLines.length === 0 ? "disabled" : ""
        }>📋 Copy List</button>
        ${
          multiCartUrl
            ? `<a class="mr-btn mr-btn--primary" href="${safeUrl(multiCartUrl)}" target="_blank" rel="noopener noreferrer">🛒 Send ${matchedIdsPayload.length} Items to Walmart Cart ↗</a>`
            : `<a class="mr-btn mr-btn--primary" href="https://www.walmart.com/cart" target="_blank" rel="noopener noreferrer">🛒 Open Walmart Cart ↗</a>`
        }
      </div>
    `;

    bindCartItemEvents();
  };

  const bindCartItemEvents = (): void => {
    itemsRoot.querySelectorAll<HTMLButtonElement>("[data-qty-dec]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const line = cartLines.find((l) => l.id === btn.dataset.qtyDec);
        if (line && line.quantity > 1) {
          line.quantity -= 1;
          persistRuntimeItems(cartLines);
          renderCartItems();
        }
      });
    });

    itemsRoot.querySelectorAll<HTMLButtonElement>("[data-qty-inc]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const line = cartLines.find((l) => l.id === btn.dataset.qtyInc);
        if (line && line.quantity < 50) {
          line.quantity += 1;
          persistRuntimeItems(cartLines);
          renderCartItems();
        }
      });
    });

    itemsRoot.querySelectorAll<HTMLButtonElement>("[data-remove-line]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const line = cartLines.find((l) => l.id === btn.dataset.removeLine);
        if (line) {
          line.removed = true;
          persistRuntimeItems(cartLines);
          renderCartItems();
          showToast(`Removed "${line.displayName}" from cart.`);
        }
      });
    });

    removedRoot.querySelectorAll<HTMLButtonElement>("[data-restore-line]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const line = cartLines.find((l) => l.id === btn.dataset.restoreLine);
        if (line) {
          line.removed = false;
          persistRuntimeItems(cartLines);
          renderCartItems();
        }
      });
    });

    itemsRoot.querySelectorAll<HTMLAnchorElement>("[data-mark-wm]").forEach((link) => {
      link.addEventListener("click", () => {
        const line = cartLines.find((l) => l.id === link.dataset.markWm);
        if (line) {
          line.addedInWalmart = true;
          persistRuntimeItems(cartLines);
          renderCartItems();
        }
      });
    });

    itemsRoot.querySelectorAll<HTMLButtonElement>("[data-toggle-sub]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const line = cartLines.find((l) => l.id === btn.dataset.toggleSub);
        if (line) {
          line.substituting = !line.substituting;
          renderCartItems();
        }
      });
    });

    itemsRoot.querySelectorAll<HTMLButtonElement>("[data-sub-close]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const line = cartLines.find((l) => l.id === btn.dataset.subClose);
        if (line) {
          line.substituting = false;
          renderCartItems();
        }
      });
    });

    itemsRoot.querySelectorAll<HTMLButtonElement>("[data-pick-opt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const line = cartLines.find((l) => l.id === btn.dataset.pickOpt);
        const optIdx = Number(btn.dataset.optIdx ?? "0");
        if (line && line.options[optIdx]) {
          line.selectedOptionIndex = optIdx;
          line.substituting = false;
          renderCartItems();
          showToast(`Substituted with "${line.options[optIdx]!.name}".`);
        }
      });
    });

    itemsRoot.querySelectorAll<HTMLButtonElement>("[data-sub-search]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.subSearch;
        const line = cartLines.find((l) => l.id === id);
        const inp = itemsRoot.querySelector<HTMLInputElement>(`[data-sub-input="${id}"]`);
        const nextQuery = (inp?.value ?? "").trim();
        if (!line || !nextQuery) return;

        line.query = nextQuery;
        line.displayName = nextQuery;
        line.loadingSub = true;
        persistRuntimeItems(cartLines);
        renderCartItems();

        const res = await searchWalmartProducts([nextQuery]);
        line.loadingSub = false;
        const first = res.results[0];
        if (first) {
          walmartCache.set(nextQuery.toLowerCase(), first);
          line.searchUrl = first.searchUrl;
          line.options = [...first.options];
          line.selectedOptionIndex = 0;
        }
        walmartConfigured = res.configured;
        renderCartItems();
        showToast(`Updated substitute to "${nextQuery}".`);
      });
    });

    summaryBar.querySelector<HTMLButtonElement>("#cart-copy-list")?.addEventListener("click", async () => {
      const active = cartLines.filter((l) => !l.removed);
      const text = active
        .map((l) => {
          const opt = l.options[l.selectedOptionIndex];
          const name = opt ? opt.name : l.displayName;
          const priceStr =
            opt?.salePrice !== null && opt?.salePrice !== undefined
              ? ` (${formatPrice(opt.salePrice * l.quantity)})`
              : "";
          return `☐ ${l.quantity}× ${name}${priceStr}`;
        })
        .join("\n");
      try {
        await navigator.clipboard.writeText(text);
        showToast("Copied grocery list to clipboard!");
      } catch {
        showToast("Could not copy automatically — select items from the list above.");
      }
    });
  };

  const fetchMissingWalmartPrices = async (): Promise<void> => {
    const missingQueries = Array.from(
      new Set(
        cartLines
          .filter((l) => !l.removed && !walmartCache.has(l.query.toLowerCase()))
          .map((l) => l.query),
      ),
    );
    if (missingQueries.length === 0) {
      renderCartItems();
      return;
    }

    isFetchingPrices = true;
    renderCartItems();

    const res = await searchWalmartProducts(missingQueries);
    isFetchingPrices = false;
    walmartConfigured = res.configured;
    walmartBannerMessage = res.message ?? "";

    for (const item of res.results) {
      walmartCache.set(item.query.toLowerCase(), item);
    }
    applyCachedMatches(cartLines);
    renderCartItems();
  };

  document.getElementById("cart-clear-all")?.addEventListener("click", () => {
    cartLines = [];
    clearCartItems();
    renderCartItems();
    showToast("Cleared your Walmart cart.");
  });

  refreshBtn?.addEventListener("click", () => {
    walmartCache.clear();
    void fetchMissingWalmartPrices();
  });

  const customForm = document.getElementById("cart-add-custom-form") as HTMLFormElement | null;
  const customInput = document.getElementById("cart-custom-input") as HTMLInputElement | null;
  customForm?.addEventListener("submit", (e: SubmitEvent) => {
    e.preventDefault();
    const val = (customInput?.value ?? "").trim();
    if (!val) return;
    cartLines.push({
      id: `custom-${Date.now()}`,
      query: val,
      displayName: val,
      sources: [{ recipeSlug: "custom", recipeTitle: "Custom Extra", amountLabel: "1 item" }],
      quantity: 1,
      removed: false,
      addedInWalmart: false,
      searchUrl: `https://www.walmart.com/search?q=${encodeURIComponent(val)}`,
      options: [],
      selectedOptionIndex: 0,
      substituting: false,
      loadingSub: false,
    });
    if (customInput) customInput.value = "";
    persistRuntimeItems(cartLines);
    void fetchMissingWalmartPrices();
  });

  renderCartItems();
  if (cartLines.some((l) => !l.removed)) {
    void fetchMissingWalmartPrices();
  }
}
