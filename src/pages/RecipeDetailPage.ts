import { bindAccordions, renderRecipeCard } from "../components/RecipeCard.js";
import {
  mountRecipeFlowCard,
  renderRecipeFlowCard,
} from "../components/RecipeFlowTable.js";
import type { RecipeItem, SiteConfig } from "../types/recipe.js";
import { getQueryParam } from "../utils/routing.js";
import { esc, safeUrl } from "../utils/sanitize.js";
import { showToast, syncPageMeta } from "../utils/seoMeta.js";

function findActiveRecipe(config: SiteConfig): RecipeItem {
  const slug = getQueryParam("slug");
  if (slug) {
    const match = config.recipes.find((r) => r.slug === slug);
    if (match) return match;
  }
  return config.recipes[0]!;
}

export function renderRecipeDetailPage(config: SiteConfig): string {
  const recipe = findActiveRecipe(config);
  const related = config.recipes
    .filter((r) => r.slug !== recipe.slug)
    .slice(0, 3)
    .map((r) => renderRecipeCard(r))
    .join("");

  const highlightsHtml = recipe.highlights
    .map((item) => `<li>${esc(item)}</li>`)
    .join("");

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

  const reviewsHtml =
    recipe.reviews.length > 0
      ? recipe.reviews
          .map(
            (rev) => `
          <div class="mr-quote mr-quote--peach">
            <blockquote>“${esc(rev.comment)}”</blockquote>
            <figcaption>
              <span>
                <strong>${esc(rev.author)}</strong>
                <small>${esc(rev.role)} · ${"★".repeat(rev.stars)}</small>
              </span>
            </figcaption>
          </div>`,
          )
          .join("")
      : `<p>Have you cooked ${esc(recipe.title)}? <a href="/contact.html">Send Mom a note</a> with how it turned out!</p>`;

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
            <li><strong>★ ${recipe.rating.toFixed(1)}</strong> (${recipe.reviewCount} family notes)</li>
            <li>Cooked ${recipe.timesCooked.toLocaleString()} times</li>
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

          <div class="mr-tabs" role="tablist" aria-label="Recipe sections" style="margin-top: 2rem; margin-bottom: 1.5rem;">
            <button role="tab" id="tab-overview" aria-selected="true" aria-controls="p-overview">Mom's Tips</button>
            <button role="tab" id="tab-steps" aria-selected="false" aria-controls="p-steps" tabindex="-1">Column-by-Column Notes</button>
            <button role="tab" id="tab-reviews" aria-selected="false" aria-controls="p-reviews" tabindex="-1">Family Notes</button>
          </div>

          <div id="p-overview" role="tabpanel" aria-labelledby="tab-overview" tabindex="0">
            <h2>Why this recipe works</h2>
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

          <div id="p-reviews" role="tabpanel" aria-labelledby="tab-reviews" tabindex="0" hidden>
            <h2 style="margin-bottom: 1rem;">Family Table Reviews</h2>
            <div class="mr-quotes">${reviewsHtml}</div>
          </div>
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
              <li>
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9Z"/></svg>
                Both US volume &amp; gram weights included
              </li>
            </ul>
            <button class="mr-btn mr-btn--primary mr-btn--block" type="button" id="detail-print-btn">
              Print Flow-Table Card
            </button>
            <button class="mr-btn mr-btn--outline mr-btn--block" type="button" id="detail-save-btn" aria-pressed="false" data-slug="${esc(recipe.slug)}">
              ♡ Save to My Recipe Box
            </button>
          </div>
        </aside>
      </div>
    </section>

    <section class="mr-section mr-section--soft" aria-labelledby="rel-title">
      <div class="mr-container">
        <div class="mr-shead__row">
          <div class="mr-shead">
            <p class="mr-note">More from the binder</p>
            <h2 id="rel-title">Other flow-table recipes</h2>
          </div>
          <a class="mr-btn mr-btn--outline" href="/recipes.html">All Recipes</a>
        </div>
        <div class="mr-cgrid">${related}</div>
      </div>
    </section>
  `;
}

export function mountRecipeDetailPage(config: SiteConfig): void {
  const recipe = findActiveRecipe(config);
  syncPageMeta(
    `${recipe.title} (Flow-Table Recipe) — ${config.siteName}`,
    recipe.subtitle,
  );

  mountRecipeFlowCard(recipe.flowTable, "detail-flow-card");
  bindAccordions();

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
        // Ignore private mode storage restriction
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
