import {
  mountNutritionPanel,
  renderNutritionShell,
} from "../components/NutritionPanel.js";
import { bindAccordions, renderRecipeCard } from "../components/RecipeCard.js";
import {
  mountRecipeFlowCard,
  renderRecipeFlowCard,
} from "../components/RecipeFlowTable.js";
import {
  checkAdminSession,
  fetchAiUsageStatus,
  optimizeRecipeWithAi,
  type AiUsageInfo,
} from "../services/apiClient.js";
import type { RecipeItem, SiteConfig } from "../types/recipe.js";
import { getQueryParam } from "../utils/routing.js";
import { addRecipeIngredientsToCart, loadCartCount } from "../utils/mealPlanStore.js";
import { esc, safeUrl } from "../utils/sanitize.js";
import { showToast, syncPageMeta } from "../utils/seoMeta.js";

function findActiveRecipe(config: SiteConfig): RecipeItem | null {
  const slug = getQueryParam("slug");
  if (slug) {
    const match = config.recipes.find((r) => r.slug === slug);
    if (match) return match;
  }
  return config.recipes[0] ?? null;
}

export function renderRecipeDetailPage(config: SiteConfig): string {
  const recipe = findActiveRecipe(config);
  if (!recipe) {
    return `
      <section class="mr-phead mr-phead--center" aria-labelledby="pg-title">
        <div class="mr-container">
          <div class="mr-phead__inner">
            <p class="mr-note">Recipe Box</p>
            <h1 id="pg-title">No recipe selected yet</h1>
            <p class="mr-phead__lede">Add your recipes in the Kitchen Studio or browse the recipe box.</p>
            <div class="mr-hero__ctas">
              <a class="mr-btn mr-btn--primary" href="/recipes.html">Back to Recipe Box</a>
              <a class="mr-btn mr-btn--outline" href="/admin.html">Open Kitchen Studio</a>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  const relatedList = config.recipes
    .filter((r) => r.slug !== recipe.slug)
    .slice(0, 3);
  const relatedHtml = relatedList.map((r) => renderRecipeCard(r)).join("");

  const highlightsHtml =
    recipe.highlights.length > 0
      ? recipe.highlights.map((item) => `<li>${esc(item)}</li>`).join("")
      : `<li>Read left-to-right across the flow table columns above.</li>`;

  const notesAccordionHtml =
    recipe.stepNotes.length > 0
      ? `
      <div class="mr-acc" data-acc>
        ${recipe.stepNotes
          .map((n, idx) => {
            const pId = `rn-p-${idx}`;
            const bId = `rn-b-${idx}`;
            return `
              <div class="mr-acc__item">
                <h3>
                  <button class="mr-acc__btn" type="button" aria-expanded="${idx === 0 ? "true" : "false"}" aria-controls="${pId}" id="${bId}">
                    ${esc(n.title)} <small>${esc(n.summary)}</small>
                  </button>
                </h3>
                <div class="mr-acc__panel" id="${pId}" role="region" aria-labelledby="${bId}"${idx === 0 ? "" : " hidden"}>
                  <ul class="mr-ticks">
                    ${n.tips.map((t) => `<li>${esc(t)}</li>`).join("")}
                  </ul>
                </div>
              </div>
            `;
          })
          .join("")}
      </div>`
      : `<p>Follow the columns from left to right in the flow table above.</p>`;

  const trad = recipe.traditionalRecipe;
  const hasTraditional = Boolean(
    trad && (trad.ingredients.length > 0 || trad.instructions.length > 0),
  );
  const tradIngredientsHtml =
    trad && trad.ingredients.length > 0
      ? `<ul class="mr-ticks" style="margin-block: 0.85rem 1.75rem;">
          ${trad.ingredients.map((line) => `<li>${esc(line)}</li>`).join("")}
        </ul>`
      : "";
  const tradInstructionsHtml =
    trad && trad.instructions.length > 0
      ? `<ol style="display: grid; gap: 0.85rem; padding-left: 1.35rem; margin-block: 0.85rem 1.5rem; list-style: decimal; color: var(--color-text-primary); line-height: 1.55;">
          ${trad.instructions.map((step) => `<li>${esc(step)}</li>`).join("")}
        </ol>`
      : "";
  const tradSourceHtml =
    trad?.sourceUrl && /^https?:\/\//i.test(trad.sourceUrl)
      ? `<p style="font-size: var(--text-xs); color: var(--color-text-secondary); margin-top: 1rem;">
          Original source: <a href="${safeUrl(trad.sourceUrl)}" target="_blank" rel="noopener noreferrer" style="color: var(--color-text-sage); text-decoration: underline;">${esc(trad.sourceUrl)}</a>
        </p>`
      : "";

  return `
    <section class="mr-chero" aria-labelledby="pg-title">
      <div class="mr-container mr-chero__grid">
        <div class="mr-chero__copy">
          <ol class="mr-crumbs">
            <li><a href="/index.html">Home</a></li>
            <li><a href="/recipes.html">Recipes</a></li>
            <li aria-current="page">${esc(recipe.title)}</li>
          </ol>
          <p class="mr-chero__pills">
            <span class="mr-pill mr-pill--peach">${esc(recipe.categoryLabel)}</span>
            <span class="mr-pill mr-pill--sage">${esc(recipe.difficultyLabel)}</span>
            <span class="mr-pill">${esc(recipe.servings)}</span>
          </p>
          <h1 id="pg-title">${esc(recipe.title)}</h1>
          <p class="mr-phead__lede">${esc(recipe.subtitle)}</p>
          <ul class="mr-chero__meta">
            <li>Prep ${recipe.prepMinutes}m · Cook ${recipe.cookMinutes}m</li>
            <li>From <strong>${esc(recipe.cookName)}</strong></li>
          </ul>
        </div>
        <div class="mr-chero__media">
          <img
            src="${safeUrl(recipe.heroImageUrl)}"
            alt="${esc(recipe.heroImageAlt)}"
            width="900"
            height="640"
            fetchpriority="high"
            decoding="async"
          />
        </div>
      </div>
    </section>

    <section class="mr-section mr-section--tight" aria-label="Recipe Flow Table and Notes">
      <div class="mr-container mr-cbody">
        <div class="mr-cbody__main">
          ${renderRecipeFlowCard(recipe.flowTable, recipe.title, "detail-flow-card")}
          ${renderNutritionShell("recipe-nutrition-root")}

          <div class="mr-tabs" role="tablist" aria-label="Recipe sections" style="margin-top: 2rem; margin-bottom: 1.5rem;">
            <button role="tab" id="tab-overview" aria-selected="true" aria-controls="p-overview">Kitchen Notes</button>
            <button role="tab" id="tab-steps" aria-selected="false" aria-controls="p-steps" tabindex="-1">Column-by-Column Notes</button>
            ${
              hasTraditional
                ? `<button role="tab" id="tab-traditional" aria-selected="false" aria-controls="p-traditional" tabindex="-1">Traditional Recipe</button>`
                : ""
            }
          </div>

          <div id="p-overview" role="tabpanel" aria-labelledby="tab-overview" tabindex="0">
            <h2>Highlights &amp; Steps</h2>
            <ul class="mr-ticks" style="margin-block: 1rem 1.8rem;">
              ${highlightsHtml}
            </ul>
            <h2>Before you start</h2>
            <p>${esc(recipe.beforeYouStart)}</p>
          </div>

          <div id="p-steps" role="tabpanel" aria-labelledby="tab-steps" tabindex="0" hidden>
            <h2 style="margin-bottom: 1rem;">Column-by-Column Breakdown</h2>
            ${notesAccordionHtml}
          </div>

          ${
            hasTraditional
              ? `
          <div id="p-traditional" role="tabpanel" aria-labelledby="tab-traditional" tabindex="0" hidden>
            <p style="font-size: var(--text-xs); color: var(--color-text-secondary); margin-bottom: 1.25rem;">
              Original traditional recipe preserved as a fallback alongside the flow-table card.
            </p>
            ${tradIngredientsHtml ? `<h2>Ingredients</h2>${tradIngredientsHtml}` : ""}
            ${tradInstructionsHtml ? `<h2>Instructions</h2>${tradInstructionsHtml}` : ""}
            ${tradSourceHtml}
          </div>`
              : ""
          }
        </div>

        <aside class="mr-enrol" aria-label="Recipe Box Actions">
          <div class="mr-enrol__card">
            <p class="mr-note">${esc(recipe.handwrittenTag)}</p>
            <h2 style="font-size: var(--text-lg);">Kitchen Card Summary</h2>
            <ul class="mr-enrol__inc">
              <li>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M12 9v12"/></svg>
                ${recipe.flowTable.ingredients.length} ingredient rows · ${recipe.flowTable.columnCount} action columns
              </li>
              <li>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
                ${esc(recipe.totalTimeLabel)} (${esc(recipe.servings)})
              </li>
            </ul>
            <button class="mr-btn mr-btn--primary mr-btn--block" type="button" id="detail-cart-btn">
              🛒 Add All Ingredients to Cart
            </button>
            <a class="mr-btn mr-btn--soft mr-btn--block" id="detail-cart-link" href="/cart.html" hidden>
              Review Walmart Cart →
            </a>
            <button class="mr-btn mr-btn--soft mr-btn--block" type="button" id="detail-print-btn">
              Print Flow-Table Card
            </button>
            ${
              hasTraditional
                ? `<button class="mr-btn mr-btn--soft mr-btn--block" type="button" id="detail-traditional-btn">
                    📄 View Traditional Recipe ↓
                  </button>`
                : ""
            }
            <a
              class="mr-btn mr-btn--ink mr-btn--block"
              id="detail-edit-btn"
              href="/admin.html?edit=${encodeURIComponent(recipe.slug)}"
              hidden
            >
              ✎ Edit Recipe in Studio
            </a>
            <button
              class="mr-btn mr-btn--outline mr-btn--block"
              type="button"
              id="detail-ai-optimize-btn"
              hidden
            >
              ✨ AI Optimize Layout
            </button>
            <p
              id="detail-ai-usage-note"
              role="status"
              aria-live="polite"
              style="font-size: 0.74rem; text-align: center; margin-top: -0.35rem;"
              hidden
            ></p>
            <button class="mr-btn mr-btn--outline mr-btn--block" type="button" id="detail-save-btn" aria-pressed="false" data-slug="${esc(recipe.slug)}">
              ♡ Save to My Recipe Box
            </button>
          </div>
        </aside>
      </div>
    </section>

    ${
      relatedList.length > 0
        ? `
    <section class="mr-section mr-section--soft" aria-labelledby="rel-title">
      <div class="mr-container">
        <div class="mr-shead__row">
          <div class="mr-shead">
            <p class="mr-note">More from the binder</p>
            <h2 id="rel-title">Other flow-table recipes</h2>
          </div>
          <a class="mr-btn mr-btn--outline" href="/recipes.html">All Recipes</a>
        </div>
        <div class="mr-cgrid">${relatedHtml}</div>
      </div>
    </section>`
        : ""
    }
  `;
}

export function mountRecipeDetailPage(config: SiteConfig): void {
  const recipe = findActiveRecipe(config);
  if (!recipe) return;

  syncPageMeta(
    `${recipe.title} (Flow-Table Recipe) — ${config.siteName}`,
    recipe.subtitle,
  );

  let activeBatchScale = 1;
  const nutritionCtrl = mountNutritionPanel(recipe, "recipe-nutrition-root");
  mountRecipeFlowCard(
    recipe.flowTable,
    "detail-flow-card",
    (scale) => {
      activeBatchScale = scale;
      nutritionCtrl.setBatchScale(scale);
    },
    { slug: recipe.slug, title: recipe.title },
  );
  bindAccordions();

  // Wire "🛒 Add All Ingredients to Cart" button
  const cartBtn = document.getElementById("detail-cart-btn") as HTMLButtonElement | null;
  const cartLink = document.getElementById("detail-cart-link") as HTMLAnchorElement | null;
  const syncCartLink = (): void => {
    const count = loadCartCount();
    if (cartLink) {
      cartLink.hidden = count === 0;
      cartLink.textContent = `Review Walmart Cart (${count}) →`;
    }
  };
  syncCartLink();
  window.addEventListener("mr:cart-change", syncCartLink);

  cartBtn?.addEventListener("click", () => {
    const count = addRecipeIngredientsToCart(recipe, activeBatchScale);
    document
      .querySelectorAll<HTMLButtonElement>("#detail-flow-card [data-flow-add-ing]")
      .forEach((b) => {
        b.classList.add("is-added");
        b.textContent = "✓";
      });
    syncCartLink();
    showToast(`Added ${count} ingredients from "${recipe.title}" to your Walmart Cart.`);
  });

  const tablist = document.querySelector<HTMLElement>(
    '[role="tablist"][aria-label="Recipe sections"]',
  );
  if (tablist) {
    const tabs = Array.from(tablist.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    const panels = Array.from(document.querySelectorAll<HTMLElement>('[role="tabpanel"]'));

    const selectTab = (activeTab: HTMLButtonElement, focus = false): void => {
      tabs.forEach((t) => {
        const isOn = t === activeTab;
        t.setAttribute("aria-selected", String(isOn));
        t.tabIndex = isOn ? 0 : -1;
      });
      if (focus) activeTab.focus();
      const targetId = activeTab.getAttribute("aria-controls");
      panels.forEach((p) => {
        p.hidden = p.id !== targetId;
      });
    };

    tabs.forEach((tab, idx) => {
      tab.addEventListener("click", () => selectTab(tab));
      tab.addEventListener("keydown", (e: KeyboardEvent) => {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          const dir = e.key === "ArrowRight" ? 1 : -1;
          const next = tabs[(idx + dir + tabs.length) % tabs.length];
          if (next) selectTab(next, true);
        }
      });
    });
  }

  document.getElementById("detail-print-btn")?.addEventListener("click", () => {
    window.print();
  });

  document.getElementById("detail-traditional-btn")?.addEventListener("click", () => {
    const tradTab = document.getElementById("tab-traditional") as HTMLButtonElement | null;
    if (tradTab) {
      tradTab.click();
      tradTab.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });

  // Reveal admin-only Edit & AI Optimize buttons when logged in
  void checkAdminSession().then((session) => {
    if (!session.authenticated) return;
    const editBtn = document.getElementById("detail-edit-btn");
    if (editBtn) {
      editBtn.hidden = false;
    }
    const aiBtn = document.getElementById("detail-ai-optimize-btn") as HTMLButtonElement | null;
    const aiNote = document.getElementById("detail-ai-usage-note");
    const paintDetailAiUsage = (usage: AiUsageInfo | null): void => {
      if (!usage || !aiBtn) return;
      const isBlocked = usage.status === "blocked";
      const isWarn = usage.status === "warning";
      aiBtn.disabled = isBlocked;
      aiBtn.textContent = isBlocked ? "🛑 Daily Free AI Limit Reached" : "✨ AI Optimize Layout";
      if (aiNote) {
        aiNote.hidden = false;
        aiNote.style.color = isBlocked
          ? "#a32818"
          : isWarn
            ? "#8a5a00"
            : "var(--color-text-secondary)";
        aiNote.style.fontWeight = isBlocked || isWarn ? "700" : "500";
        aiNote.textContent = isBlocked
          ? `Hard stop (${usage.usedNeurons.toLocaleString()}/9,200 Neurons) · resets midnight UTC`
          : isWarn
            ? `⚠️ Low free quota: ~${usage.estimatedRecipesLeft} recipes left today`
            : `Free AI quota: ~${usage.estimatedRecipesLeft} recipes left today`;
      }
    };

    if (aiBtn) {
      aiBtn.hidden = false;
      void fetchAiUsageStatus().then(paintDetailAiUsage);
      aiBtn.addEventListener("click", async () => {
        aiBtn.disabled = true;
        aiBtn.textContent = "✨ Optimizing layout with AI…";
        showToast("Asking AI to clean up ingredients & reorganize flow-table columns…");
        const res = await optimizeRecipeWithAi(recipe, true);
        if (res.usage) {
          paintDetailAiUsage(res.usage);
        } else {
          aiBtn.disabled = false;
          aiBtn.textContent = "✨ AI Optimize Layout";
        }
        showToast(res.message);
        if (res.ok && res.recipe) {
          window.location.reload();
        }
      });
    }
  });

  const saveBtn = document.getElementById("detail-save-btn") as HTMLButtonElement | null;
  if (saveBtn) {
    const storageKey = `mr-saved-${recipe.slug}`;
    const paintSaved = (saved: boolean): void => {
      saveBtn.setAttribute("aria-pressed", String(saved));
      saveBtn.textContent = saved ? "♥ Saved in Recipe Box" : "♡ Save to My Recipe Box";
    };
    try {
      paintSaved(window.localStorage.getItem(storageKey) === "true");
    } catch {
      paintSaved(false);
    }
    saveBtn.addEventListener("click", () => {
      const next = saveBtn.getAttribute("aria-pressed") !== "true";
      try {
        window.localStorage.setItem(storageKey, String(next));
      } catch {
        // Ignore
      }
      paintSaved(next);
      showToast(
        next
          ? `Saved "${recipe.title}" to your browser's Recipe Box.`
          : `Removed "${recipe.title}" from your saved list.`,
      );
    });
  }
}
