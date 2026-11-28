import { renderRecipeCard } from "../components/RecipeCard.js";
import type { SiteConfig } from "../types/recipe.js";

export function renderRecipesPage(config: SiteConfig): string {
  const allCardsHtml = config.recipes.map((r) => renderRecipeCard(r)).join("");
  const totalCount = config.recipes.length;

  return `
    <section class="mr-phead" aria-labelledby="pg-title">
      <div class="mr-container">
        <svg class="mr-burst mr-phead__burst" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 4v92M4 50h92M17 17l66 66M83 17 17 83M30 8l40 84M8 30l84 40M70 8 30 92M92 30 8 70" /></svg>
        <div class="mr-phead__inner">
          <ol class="mr-crumbs">
            <li><a href="/index.html">Home</a></li>
            <li aria-current="page">Recipes</li>
          </ol>
          <h1 id="pg-title">
            Mom's <span class="mr-hl">R</span>ecipe Box
            <svg class="mr-squiggle" viewBox="0 0 120 48" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 34c18 4 34-2 38-12 3-8-7-12-11-5-5 9 8 17 24 16 20-1 36-12 52-22"/><path d="M100 6l15 5-9 13"/></svg>
          </h1>
          <p class="mr-phead__lede">
            Search and filter our family recipes, each formatted as a step-by-step horizontal ingredient flow table.
          </p>
        </div>
      </div>
    </section>

    <section class="mr-section mr-section--tight" aria-labelledby="cat-title">
      <div class="mr-container">
        <h2 id="cat-title" class="mr-sr-only">Recipe Catalogue</h2>
        <div class="mr-filters">
          <div class="mr-filters__search">
            <label class="mr-sr-only" for="recipe-search">Search recipes</label>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
            <input class="mr-input" id="recipe-search" type="search" placeholder="Search recipes or ingredients" autocomplete="off" data-c-search />
          </div>
          <div class="mr-chips" role="group" aria-label="Category filter">
            <button class="mr-chip" type="button" aria-pressed="true" data-c-cat="all">All</button>
            <button class="mr-chip" type="button" aria-pressed="false" data-c-cat="baking">Baking</button>
            <button class="mr-chip" type="button" aria-pressed="false" data-c-cat="mains">Mains</button>
            <button class="mr-chip" type="button" aria-pressed="false" data-c-cat="soups">Soups</button>
            <button class="mr-chip" type="button" aria-pressed="false" data-c-cat="sides">Sides</button>
          </div>
          <div class="mr-filters__selects">
            <div class="mr-field">
              <label class="mr-field__label" for="f-difficulty">Effort</label>
              <select class="mr-select" id="f-difficulty" data-c-difficulty>
                <option value="all">Any effort</option>
                <option value="easy">Easy weeknight</option>
                <option value="weekend">Weekend project</option>
                <option value="heirloom">Holiday heirloom</option>
              </select>
            </div>
            <div class="mr-field">
              <label class="mr-field__label" for="f-time">Total Time</label>
              <select class="mr-select" id="f-time" data-c-time>
                <option value="all">Any time</option>
                <option value="fast">Under 45 mins</option>
                <option value="medium">45–60 mins</option>
              </select>
            </div>
            <div class="mr-field">
              <label class="mr-field__label" for="f-sort">Sort by</label>
              <select class="mr-select" id="f-sort" data-c-sort>
                <option value="popular">Newest / Most cooked</option>
                <option value="rating">Highest rated</option>
                <option value="time-asc">Time: shortest first</option>
              </select>
            </div>
          </div>
        </div>

        <p class="mr-count" role="status" aria-live="polite">
          Showing <strong data-c-count>${totalCount}</strong> of ${totalCount} flow-table recipes
        </p>

        <div class="mr-cgrid" data-c-grid>
          ${allCardsHtml}
        </div>

        <div id="catalog-empty" style="padding: 2.5rem 1.5rem; border-radius: var(--radius-card); background-color: var(--color-surface-subtle); text-align: center;" ${
          totalCount > 0 ? "hidden" : ""
        }>
          <p class="mr-note">No recipes in this view yet</p>
          <p style="margin-block: 0.5rem 1rem; color: var(--color-text-secondary);">
            ${
              totalCount === 0
                ? "Your recipe box is clean and ready! Sign in to the Kitchen Studio to add your first recipe via URL, JSON, or the visual builder."
                : "No recipe matches those filters."
            }
          </p>
          ${
            totalCount === 0
              ? `<a class="mr-btn mr-btn--primary" href="/admin.html">Open Kitchen Studio</a>`
              : `<button class="mr-btn mr-btn--soft" type="button" data-c-reset>Clear all filters</button>`
          }
        </div>
      </div>
    </section>
  `;
}

export function mountRecipesPage(): void {
  const grid = document.querySelector<HTMLElement>("[data-c-grid]");
  if (!grid) return;

  const cards = Array.from(grid.querySelectorAll<HTMLElement>(".mr-ccard"));
  if (cards.length === 0) return;

  const searchInput = document.querySelector<HTMLInputElement>("[data-c-search]");
  const chips = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-c-cat]"));
  const diffSelect = document.querySelector<HTMLSelectElement>("[data-c-difficulty]");
  const timeSelect = document.querySelector<HTMLSelectElement>("[data-c-time]");
  const sortSelect = document.querySelector<HTMLSelectElement>("[data-c-sort]");
  const countEl = document.querySelector<HTMLElement>("[data-c-count]");
  const emptyEl = document.getElementById("catalog-empty");
  const resetBtn = document.querySelector<HTMLButtonElement>("[data-c-reset]");

  let activeCat = "all";

  const applyFilters = (): void => {
    const query = (searchInput?.value ?? "").trim().toLowerCase();
    const diff = diffSelect?.value ?? "all";
    const timeFilter = timeSelect?.value ?? "all";
    const sortMode = sortSelect?.value ?? "popular";

    let shown = 0;
    cards.forEach((card) => {
      const text = `${card.dataset.title ?? ""} ${card.dataset.cook ?? ""}`.toLowerCase();
      const mins = Number(card.dataset.minutes ?? "60");
      const matchesQuery = !query || text.includes(query);
      const matchesCat = activeCat === "all" || card.dataset.cat === activeCat;
      const matchesDiff = diff === "all" || card.dataset.difficulty === diff;
      const matchesTime =
        timeFilter === "all" ||
        (timeFilter === "fast" ? mins <= 45 : mins <= 60);

      const hit = matchesQuery && matchesCat && matchesDiff && matchesTime;
      card.hidden = !hit;
      if (hit) shown++;
    });

    const sorted = [...cards].sort((a, b) => {
      if (sortMode === "rating") {
        return Number(b.dataset.rating ?? "0") - Number(a.dataset.rating ?? "0");
      }
      if (sortMode === "time-asc") {
        return Number(a.dataset.minutes ?? "0") - Number(b.dataset.minutes ?? "0");
      }
      return Number(b.dataset.cooked ?? "0") - Number(a.dataset.cooked ?? "0");
    });

    sorted.forEach((card) => grid.appendChild(card));
    if (countEl) countEl.textContent = String(shown);
    if (emptyEl) emptyEl.hidden = shown > 0;
  };

  searchInput?.addEventListener("input", applyFilters);
  diffSelect?.addEventListener("change", applyFilters);
  timeSelect?.addEventListener("change", applyFilters);
  sortSelect?.addEventListener("change", applyFilters);

  chips.forEach((chip) => {
    chip.addEventListener("click", () => {
      activeCat = chip.dataset.cCat ?? "all";
      chips.forEach((c) => c.setAttribute("aria-pressed", String(c === chip)));
      applyFilters();
    });
  });

  resetBtn?.addEventListener("click", () => {
    if (searchInput) searchInput.value = "";
    if (diffSelect) diffSelect.value = "all";
    if (timeSelect) timeSelect.value = "all";
    activeCat = "all";
    chips.forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.cCat === "all")));
    applyFilters();
    searchInput?.focus();
  });

  if (window.location.hash === "#search") {
    searchInput?.focus();
  }
}
