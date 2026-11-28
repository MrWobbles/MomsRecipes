import {
  bindAccordions,
  renderFaqAccordion,
} from "../components/RecipeCard.js";
import {
  mountRecipeFlowCard,
  renderRecipeFlowCard,
} from "../components/RecipeFlowTable.js";
import { EXAMPLE_FLOW_TABLE } from "../configs/siteConfig.js";
import type { SiteConfig } from "../types/recipe.js";
import { esc } from "../utils/sanitize.js";

export function renderSubmitGuidePage(config: SiteConfig): string {
  return `
    <section class="mr-phead mr-phead--center" aria-labelledby="pg-title">
      <div class="mr-container">
        <div class="mr-phead__inner">
          <ol class="mr-crumbs">
            <li><a href="/index.html">Home</a></li>
            <li aria-current="page">Flow-Table Guide</li>
          </ol>
          <h1 id="pg-title">How our <span class="mr-hl">f</span>low-table recipes work</h1>
          <p class="mr-phead__lede">
            Inspired by the classic Cooking For Engineers tabular notation, our green-bordered tables group ingredients on the left and span instructions vertically to the right.
          </p>
        </div>
      </div>
    </section>

    <section class="mr-section mr-section--tight" aria-labelledby="demo-1-title">
      <div class="mr-container">
        <div class="mr-shead">
          <p class="mr-note">Example Reference Table</p>
          <h2 id="demo-1-title">8×8-inch Espresso Brownies Flow Table</h2>
          <p>Notice how "melt" acts only on Row 1 (butter), the first "mix" spans Rows 1–4, the second "mix" folds in Row 5 (eggs), and "fold in" &amp; "bake" span all 9 rows.</p>
        </div>
        ${renderRecipeFlowCard(EXAMPLE_FLOW_TABLE, "Example: 8×8-inch Espresso Brownies", "guide-brownie-flow")}
      </div>
    </section>

    <section class="mr-section mr-section--soft" aria-labelledby="faq-title">
      <div class="mr-container">
        <div class="mr-shead">
          <p class="mr-note">Common questions</p>
          <h2 id="faq-title">Flow-Table FAQ</h2>
        </div>
        ${renderFaqAccordion(config.faqs, "guide-faq")}
      </div>
    </section>
  `;
}

export function mountSubmitGuidePage(): void {
  mountRecipeFlowCard(EXAMPLE_FLOW_TABLE, "guide-brownie-flow");
  bindAccordions();
}

export function renderLegalPage(kind: "privacy" | "terms"): string {
  const isPrivacy = kind === "privacy";
  const title = isPrivacy ? "Privacy Policy" : "Terms of Use";
  const body = isPrivacy
    ? "Mom's Recipes stores your saved recipe bookmarks locally in your browser (localStorage) and uses an encrypted session cookie only when you sign in to the Kitchen Studio."
    : "All family recipes and flow-table diagrams on Mom's Recipes are free to cook, print, and share at your family table. Please credit Mom's Recipes (momsrecipebox.org) when reposting flow-table cards online.";

  return `
    <section class="mr-phead" aria-labelledby="pg-title">
      <div class="mr-container">
        <div class="mr-phead__inner">
          <ol class="mr-crumbs">
            <li><a href="/index.html">Home</a></li>
            <li aria-current="page">${esc(title)}</li>
          </ol>
          <h1 id="pg-title">${esc(title)}</h1>
          <p class="mr-phead__lede">${esc(body)}</p>
        </div>
      </div>
    </section>
  `;
}

export function renderNotFoundPage(): string {
  return `
    <section class="mr-nf" aria-labelledby="pg-title">
      <div class="mr-container mr-nf__inner">
        <p class="mr-nf__code" aria-hidden="true">4<span class="mr-nf__o"></span>4</p>
        <p class="mr-note">Oops, that recipe card slipped behind the stove</p>
        <h1 id="pg-title">We couldn't find that page</h1>
        <p class="mr-phead__lede">Let's get you back to Mom's recipe box and our step-by-step flow tables.</p>
        <div class="mr-hero__ctas">
          <a class="mr-btn mr-btn--primary" href="/index.html">Back to Home</a>
          <a class="mr-btn mr-btn--outline" href="/recipes.html">Browse All Recipes</a>
        </div>
      </div>
    </section>
  `;
}
