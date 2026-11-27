import type { FamilyCook, FaqItem, RecipeItem } from "../types/recipe.js";
import { esc, safeUrl } from "../utils/sanitize.js";

export function renderRecipeCard(recipe: RecipeItem): string {
  const href = `/recipe.html?slug=${encodeURIComponent(recipe.slug)}`;
  const rowCount = recipe.flowTable.ingredients.length;
  const stepCount = recipe.flowTable.actions.length;

  return `
    <article
      class="mr-ccard mr-ccard--${esc(recipe.tone)}"
      data-cat="${esc(recipe.category)}"
      data-difficulty="${esc(recipe.difficulty)}"
      data-minutes="${recipe.prepMinutes + recipe.cookMinutes}"
      data-rating="${recipe.rating}"
      data-cooked="${recipe.timesCooked}"
      data-title="${esc(recipe.title)}"
      data-cook="${esc(recipe.cookName)}"
    >
      <div class="mr-ccard__media">
        <img
          src="${safeUrl(recipe.heroImageUrl)}"
          alt="${esc(recipe.heroImageAlt)}"
          width="720"
          height="480"
          loading="lazy"
          decoding="async"
        />
        <span class="mr-ccard__cat">${esc(recipe.categoryLabel)}</span>
      </div>
      <div class="mr-ccard__body">
        <p class="mr-ccard__meta">
          <span>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M12 9v12"/></svg>
            ${rowCount} rows · ${stepCount} cols
          </span>
          <span>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
            ${esc(recipe.totalTimeLabel)}
          </span>
          <span>${esc(recipe.difficultyLabel)}</span>
        </p>
        <h3 class="mr-ccard__title"><a href="${safeUrl(href)}">${esc(recipe.title)}</a></h3>
        <p class="mr-ccard__by">
          <img src="${safeUrl(recipe.cookAvatarUrl)}" alt="" width="64" height="64" loading="lazy" decoding="async" />
          <span>${esc(recipe.cookName)}</span>
        </p>
        <p class="mr-ccard__foot">
          <span class="mr-ccard__rating">
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9Z"/></svg>
            ${recipe.rating.toFixed(1)} <small>(${recipe.reviewCount})</small>
          </span>
          <span class="mr-ccard__badge">Flow Table</span>
        </p>
      </div>
    </article>
  `;
}

export function renderCookCard(cook: FamilyCook): string {
  return `
    <li class="mr-mentor mr-mentor--${esc(cook.tone)}">
      <div class="mr-mentor__photo">
        <img
          src="${safeUrl(cook.photoUrl)}"
          alt="${esc(cook.photoAlt)}"
          width="600"
          height="680"
          loading="lazy"
          decoding="async"
        />
        <div class="mr-mentor__chip">
          <span>
            <strong>${esc(cook.name)}</strong>
            <small>${esc(cook.role)}</small>
          </span>
          <em>${esc(cook.specialtyTag)}</em>
        </div>
      </div>
      <p class="mr-mentor__bio">${esc(cook.bio)}</p>
    </li>
  `;
}

export function renderFaqAccordion(faqs: readonly FaqItem[], groupPrefix = "faq"): string {
  return `
    <div class="mr-acc" data-acc>
      ${faqs
        .map((faq, idx) => {
          const panelId = `${groupPrefix}-p-${idx}`;
          const btnId = `${groupPrefix}-b-${idx}`;
          return `
            <div class="mr-acc__item">
              <h3>
                <button class="mr-acc__btn" type="button" aria-expanded="false" aria-controls="${esc(panelId)}" id="${esc(btnId)}">
                  ${esc(faq.question)}
                </button>
              </h3>
              <div class="mr-acc__panel" id="${esc(panelId)}" role="region" aria-labelledby="${esc(btnId)}" hidden>
                <p>${esc(faq.answer)}</p>
              </div>
            </div>
          `;
        })
        .join("")}
    </div>
  `;
}

export function bindAccordions(root: ParentNode = document): void {
  const buttons = root.querySelectorAll<HTMLButtonElement>("[data-acc] .mr-acc__btn");
  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const isOpen = btn.getAttribute("aria-expanded") === "true";
      const nextOpen = !isOpen;
      btn.setAttribute("aria-expanded", String(nextOpen));
      const panelId = btn.getAttribute("aria-controls");
      if (panelId) {
        const panel = document.getElementById(panelId);
        if (panel) {
          panel.hidden = !nextOpen;
        }
      }
    });
  });
}
