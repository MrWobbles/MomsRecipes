import { searchWalmartProducts } from "../services/apiClient.js";
import type {
  WalmartIngredientSearchResult,
  WalmartProductOption,
} from "../types/cart.js";
import type { RecipeItem, SiteConfig } from "../types/recipe.js";
import {
  loadMealPlan,
  saveMealPlan,
  setMealPlanScale,
  toggleMealPlanRecipe,
} from "../utils/mealPlanStore.js";
import { esc, safeUrl } from "../utils/sanitize.js";
import { showToast, syncPageMeta } from "../utils/seoMeta.js";

interface CartLineItem {
  id: string;
  query: string;
  displayName: string;
  sources: Array<{ recipeTitle: string; amountLabel: string }>;
  quantity: number;
  removed: boolean;
  addedInWalmart: boolean;
  searchUrl: string;
  options: WalmartProductOption[];
  selectedOptionIndex: number;
  substituting: boolean;
  loadingSub: boolean;
}

function cleanIngredientForWalmart(rawItem: string): string {
  const primary = rawItem.split(/\s*(?:\+|;)\s*/)[0] ?? rawItem;
  return primary
    .replace(/\([^)]*\)/g, " ")
    .replace(
      /\b(?:softened|melted|room temperature|chopped|finely|coarsely|diced|minced|sliced|grated|shredded|crushed|freshly|packed|sifted|divided|optional|to taste|peeled|cored|seeded|drained|rinsed|beaten|lightly|whisked|thawed|cooked|uncooked|cubed|halved|quartered|trimmed|torn|crumbled|toasted|roasted|warm|cold|chilled|hot|boiling|lukewarm)\b/gi,
      " ",
    )
    .replace(/,.*$/, "")
    .replace(/[^a-zA-Z0-9\s'-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function formatScaleLabel(scale: number): string {
  if (Math.abs(scale - 0.5) < 0.01) return "½×";
  return `${Math.round(scale * 100) / 100}×`;
}

function buildCombinedCartLines(
  recipes: readonly RecipeItem[],
  plan: readonly { slug: string; scale: number }[],
): CartLineItem[] {
  const byKey = new Map<string, CartLineItem>();

  for (const entry of plan) {
    const recipe = recipes.find((r) => r.slug === entry.slug);
    if (!recipe) continue;

    for (const ing of recipe.flowTable.ingredients) {
      const cleaned = cleanIngredientForWalmart(ing.item || ing.amountText);
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      const scalePrefix =
        Math.abs(entry.scale - 1) > 0.01 ? `${formatScaleLabel(entry.scale)} of ` : "";
      const amountLabel = `${scalePrefix}${ing.amountText}${ing.metricText ? ` (${ing.metricText})` : ""}`.trim();

      const existing = byKey.get(key);
      if (existing) {
        existing.sources.push({ recipeTitle: recipe.title, amountLabel });
      } else {
        byKey.set(key, {
          id: `item-${byKey.size + 1}-${key.replace(/[^a-z0-9]+/g, "-")}`,
          query: cleaned,
          displayName: cleaned,
          sources: [{ recipeTitle: recipe.title, amountLabel }],
          quantity: 1,
          removed: false,
          addedInWalmart: false,
          searchUrl: `https://www.walmart.com/search?q=${encodeURIComponent(cleaned)}`,
          options: [],
          selectedOptionIndex: 0,
          substituting: false,
          loadingSub: false,
        });
      }
    }
  }

  return Array.from(byKey.values());
}

function formatPrice(val: number): string {
  return `$${val.toFixed(2)}`;
}

export function renderCartPage(config: SiteConfig): string {
  const hasRecipes = config.recipes.length > 0;

  return `
    <section class="mr-phead" aria-labelledby="cart-title">
      <div class="mr-container">
        <div class="mr-phead__inner">
          <p class="mr-note">Grocery Cart Builder</p>
          <h1 id="cart-title">Build Your <span class="mr-hl">W</span>almart Cart</h1>
          <p class="mr-phead__lede">
            Pick the recipes you want to make, review the combined ingredients &amp; prices, swap any substitutions, remove what you already have, and send straight to the Walmart app or website.
          </p>
        </div>
      </div>
    </section>

    <section class="mr-section mr-section--tight" aria-label="Meal Planner and Walmart Cart Builder">
      <div class="mr-container mr-cart-layout">
        ${
          hasRecipes
            ? `
          <div class="mr-cart-card">
            <div class="mr-cart-card__head">
              <div>
                <h2>1. Pick What You Want to Make</h2>
                <p class="mr-cart-card__sub">Check off one or more recipes and adjust batch sizes if needed.</p>
              </div>
              <div class="mr-cart-card__actions">
                <button class="mr-btn mr-btn--soft mr-btn--sm" type="button" id="cart-select-all">Select All</button>
                <button class="mr-btn mr-btn--outline mr-btn--sm" type="button" id="cart-clear-all">Clear</button>
              </div>
            </div>
            <div class="mr-cart-recipes" id="cart-recipe-picker"></div>
          </div>

          <div class="mr-cart-card" id="cart-review-section">
            <div class="mr-cart-card__head">
              <div>
                <h2>2. Review Ingredients, Prices &amp; Substitutions</h2>
                <p class="mr-cart-card__sub" id="cart-review-sub">Select at least one recipe above to build your cart.</p>
              </div>
              <div class="mr-cart-card__actions">
                <button class="mr-btn mr-btn--primary mr-btn--sm" type="button" id="cart-refresh-walmart">↻ Refresh Walmart Prices</button>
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
        `
            : `
          <div class="mr-cart-card" style="text-align: center; padding: 2.5rem 1.5rem;">
            <h2>No recipes in your Recipe Box yet</h2>
            <p style="margin-top: 0.5rem; color: var(--color-text-secondary);">Add a recipe in Kitchen Studio first, then come back here to build your Walmart grocery cart.</p>
            <div style="margin-top: 1.25rem;">
              <a class="mr-btn mr-btn--primary" href="/admin.html">Open Kitchen Studio</a>
            </div>
          </div>
        `
        }
      </div>
    </section>
  `;
}

export function mountCartPage(config: SiteConfig): void {
  syncPageMeta(
    `Walmart Grocery Cart Builder — ${config.siteName}`,
    "Pick recipes to cook, review ingredients and Walmart prices, make substitutions, and build your Walmart cart.",
  );

  const pickerEl = document.getElementById("cart-recipe-picker");
  const itemsRoot = document.getElementById("cart-items-root");
  const removedRoot = document.getElementById("cart-removed-root");
  const summaryBar = document.getElementById("cart-summary-bar");
  const reviewSub = document.getElementById("cart-review-sub");
  const apiBannerEl = document.getElementById("cart-api-banner");
  const refreshBtn = document.getElementById("cart-refresh-walmart") as HTMLButtonElement | null;

  if (!pickerEl || !itemsRoot || !removedRoot || !summaryBar) return;

  let cartLines: CartLineItem[] = [];
  let walmartConfigured = false;
  let walmartBannerMessage = "";
  let isFetchingPrices = false;
  const walmartCache = new Map<string, WalmartIngredientSearchResult>();

  const applyCachedMatches = (lines: CartLineItem[]): void => {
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

  const renderRecipePicker = (): void => {
    const plan = loadMealPlan();
    const planMap = new Map(plan.map((e) => [e.slug, e.scale]));

    pickerEl.innerHTML = config.recipes
      .map((r) => {
        const selected = planMap.has(r.slug);
        const scale = planMap.get(r.slug) ?? 1;
        return `
          <div class="mr-cart-recipe ${selected ? "mr-cart-recipe--selected" : ""}" data-plan-card="${esc(r.slug)}">
            <label class="mr-cart-recipe__checkwrap">
              <input type="checkbox" class="mr-cart-recipe__chk" data-plan-toggle="${esc(r.slug)}" ${selected ? "checked" : ""} />
              <img class="mr-cart-recipe__thumb" src="${safeUrl(r.heroImageUrl)}" alt="" width="64" height="64" loading="lazy" />
              <span class="mr-cart-recipe__info">
                <strong>${esc(r.title)}</strong>
                <small>${r.flowTable.ingredients.length} ingredients · ${esc(r.servings)}</small>
              </span>
            </label>
            ${
              selected
                ? `
              <div class="mr-cart-recipe__scale" aria-label="Batch multiplier for ${esc(r.title)}">
                <button type="button" class="mr-cart-scale-pill ${Math.abs(scale - 0.5) < 0.01 ? "is-on" : ""}" data-plan-scale="${esc(r.slug)}" data-val="0.5">½×</button>
                <button type="button" class="mr-cart-scale-pill ${Math.abs(scale - 1) < 0.01 ? "is-on" : ""}" data-plan-scale="${esc(r.slug)}" data-val="1">1×</button>
                <button type="button" class="mr-cart-scale-pill ${Math.abs(scale - 2) < 0.01 ? "is-on" : ""}" data-plan-scale="${esc(r.slug)}" data-val="2">2×</button>
                <input
                  type="number"
                  class="mr-cart-scale-input"
                  min="0.1"
                  max="50"
                  step="any"
                  value="${scale}"
                  aria-label="Custom multiplier for ${esc(r.title)}"
                  data-plan-scale-input="${esc(r.slug)}"
                />
              </div>`
                : ""
            }
          </div>
        `;
      })
      .join("");

    pickerEl.querySelectorAll<HTMLInputElement>("[data-plan-toggle]").forEach((chk) => {
      chk.addEventListener("change", () => {
        const slug = chk.dataset.planToggle;
        if (!slug) return;
        toggleMealPlanRecipe(slug, 1);
        rebuildCartFromPlan(true);
      });
    });

    pickerEl.querySelectorAll<HTMLButtonElement>("[data-plan-scale]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const slug = btn.dataset.planScale;
        const val = Number(btn.dataset.val ?? "1");
        if (!slug) return;
        setMealPlanScale(slug, val);
        rebuildCartFromPlan(false);
      });
    });

    pickerEl.querySelectorAll<HTMLInputElement>("[data-plan-scale-input]").forEach((inp) => {
      inp.addEventListener("change", () => {
        const slug = inp.dataset.planScaleInput;
        const val = Number(inp.value);
        if (!slug || !Number.isFinite(val) || val <= 0) return;
        setMealPlanScale(slug, val);
        rebuildCartFromPlan(false);
      });
    });
  };

  const renderCartItems = (): void => {
    const activeLines = cartLines.filter((l) => !l.removed);
    const removedLines = cartLines.filter((l) => l.removed);
    const selectedPlan = loadMealPlan();

    if (reviewSub) {
      reviewSub.textContent =
        selectedPlan.length === 0 && activeLines.length === 0
          ? "Select at least one recipe above to build your cart."
          : `${activeLines.length} active item${activeLines.length === 1 ? "" : "s"} from ${selectedPlan.length} selected recipe${selectedPlan.length === 1 ? "" : "s"}.`;
    }

    if (apiBannerEl) {
      if (isFetchingPrices) {
        apiBannerEl.innerHTML = `<div class="mr-cart-banner mr-cart-banner--info">Looking up Walmart products &amp; prices…</div>`;
      } else if (!walmartConfigured && activeLines.length > 0) {
        apiBannerEl.innerHTML = `
          <div class="mr-cart-banner mr-cart-banner--note">
            <strong>1-Tap Walmart Mode:</strong> ${esc(
              walmartBannerMessage ||
                "Tap any item to open it directly in the Walmart app/website, or add your Walmart.io Affiliate API keys (WALMART_CONSUMER_ID & WALMART_PRIVATE_KEY) in Cloudflare to show live prices and 1-click multi-item cart links.",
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
          <p>No ingredients in your cart yet. Check off recipes above or add a custom item below.</p>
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
                .map((s) => `<span class="mr-cart-item__src">${esc(s.amountLabel)} · ${esc(s.recipeTitle)}</span>`)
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

    // Removed / Pantry items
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

    // Summary bar & Walmart Cart CTA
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
          renderCartItems();
        }
      });
    });

    itemsRoot.querySelectorAll<HTMLButtonElement>("[data-qty-inc]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const line = cartLines.find((l) => l.id === btn.dataset.qtyInc);
        if (line && line.quantity < 50) {
          line.quantity += 1;
          renderCartItems();
        }
      });
    });

    itemsRoot.querySelectorAll<HTMLButtonElement>("[data-remove-line]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const line = cartLines.find((l) => l.id === btn.dataset.removeLine);
        if (line) {
          line.removed = true;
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
          renderCartItems();
        }
      });
    });

    itemsRoot.querySelectorAll<HTMLAnchorElement>("[data-mark-wm]").forEach((link) => {
      link.addEventListener("click", () => {
        const line = cartLines.find((l) => l.id === link.dataset.markWm);
        if (line) {
          line.addedInWalmart = true;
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

  const rebuildCartFromPlan = (triggerFetch: boolean): void => {
    const plan = loadMealPlan();
    const prevByQuery = new Map(cartLines.map((l) => [l.query.toLowerCase(), l]));
    const customLines = cartLines.filter(
      (l) => l.sources.length === 1 && l.sources[0]?.recipeTitle === "Custom Extra",
    );

    const nextLines = buildCombinedCartLines(config.recipes, plan);
    for (const line of nextLines) {
      const prev = prevByQuery.get(line.query.toLowerCase());
      if (prev) {
        line.quantity = prev.quantity;
        line.removed = prev.removed;
        line.addedInWalmart = prev.addedInWalmart;
        line.selectedOptionIndex = prev.selectedOptionIndex;
        line.options = prev.options;
        line.searchUrl = prev.searchUrl;
      }
    }

    cartLines = [...nextLines, ...customLines];
    applyCachedMatches(cartLines);
    renderRecipePicker();
    renderCartItems();

    if (triggerFetch && cartLines.some((l) => !l.removed)) {
      void fetchMissingWalmartPrices();
    }
  };

  document.getElementById("cart-select-all")?.addEventListener("click", () => {
    saveMealPlan(config.recipes.map((r) => ({ slug: r.slug, scale: 1 })));
    rebuildCartFromPlan(true);
  });

  document.getElementById("cart-clear-all")?.addEventListener("click", () => {
    saveMealPlan([]);
    rebuildCartFromPlan(false);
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
      sources: [{ recipeTitle: "Custom Extra", amountLabel: "1 item" }],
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
    void fetchMissingWalmartPrices();
  });

  rebuildCartFromPlan(true);
}
