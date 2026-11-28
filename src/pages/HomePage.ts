import {
  mountRecipeFlowCard,
  renderRecipeFlowCard,
} from "../components/RecipeFlowTable.js";
import { EXAMPLE_FLOW_TABLE } from "../configs/siteConfig.js";
import type { SiteConfig } from "../types/recipe.js";

export function renderHomePage(config: SiteConfig): string {
  const firstRecipe = config.recipes[0];
  const showcaseMatrix = firstRecipe ? firstRecipe.flowTable : EXAMPLE_FLOW_TABLE;
  const showcaseTitle = firstRecipe
    ? firstRecipe.title
    : "Example: Mom's 8×8-inch Espresso Brownies";

  return `
    <section class="mr-hero" aria-labelledby="hero-title">
      <div class="mr-container mr-hero__grid">
        <div class="mr-hero__copy">
          <p class="mr-note">Step-by-step table format, zero lost place</p>
          <h1 id="hero-title">
            Mom's
            <svg class="mr-squiggle" viewBox="0 0 120 48" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 34c18 4 34-2 38-12 3-8-7-12-11-5-5 9 8 17 24 16 20-1 36-12 52-22"/><path d="M100 6l15 5-9 13"/></svg>
            <br /><span class="mr-hl">F</span>low-table recipes
          </h1>
          <p class="mr-hero__lede">
            Our family recipes formatted in the step-by-step table Mom loves — where ingredients sit on the left and each mixing, folding, and baking step spans directly to the right.
          </p>
          <div class="mr-hero__ctas">
            <a class="mr-btn mr-btn--primary" href="/recipes.html">
              Open Recipe Box
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
            </a>
            <a class="mr-hero__how" href="#featured-flow">
              <span class="mr-hero__play" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M12 9v12"/></svg>
              </span>
              See How the Table Format Works
            </a>
          </div>
        </div>

        <div class="mr-hero__media">
          <svg class="mr-burst mr-hero__burst" viewBox="0 0 100 100" aria-hidden="true">
            <path d="M50 4v92M4 50h92M17 17l66 66M83 17 17 83M30 8l40 84M8 30l84 40M70 8 30 92M92 30 8 70" />
          </svg>
          <figure class="mr-hero__blob">
            <img
              src="https://images.pexels.com/photos/3769021/pexels-photo-3769021.jpeg?auto=compress&cs=tinysrgb&w=900&h=1000&fit=crop"
              alt="Kitchen recipe binder at the table"
              width="900"
              height="1000"
              fetchpriority="high"
              decoding="async"
            />
          </figure>
          <span class="mr-hero__badge" aria-hidden="true">
            <svg viewBox="0 0 24 24"><rect x="9" y="3" width="7" height="7" rx="1" transform="rotate(45 12.5 6.5)" fill="#fff" /><rect x="8" y="12" width="7" height="7" rx="1" fill="var(--color-action-primary)" /></svg>
            Flow Table
          </span>
        </div>
      </div>
    </section>

    <section class="mr-section mr-section--tight" id="featured-flow" aria-labelledby="flow-showcase-title">
      <div class="mr-container">
        <div class="mr-shead__row">
          <div class="mr-shead">
            <p class="mr-note">The format from Mom's kitchen clipping</p>
            <h2 id="flow-showcase-title">
              Instructions to the <span class="mr-underline">right</span> of the ingredients
            </h2>
            <p>
              Each ingredient sits on its own row on the left with US and metric measurements, while every action column on the right spans vertically across the exact rows it combines.
            </p>
          </div>
          <a class="mr-btn mr-btn--outline" href="/recipes.html">
            Browse All Recipes
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
          </a>
        </div>
        ${renderRecipeFlowCard(showcaseMatrix, showcaseTitle, "home-flow-showcase")}
      </div>
    </section>

    <section class="mr-section mr-section--soft" id="how" aria-labelledby="how-title">
      <div class="mr-container">
        <div class="mr-shead mr-shead--center">
          <p class="mr-note">No paragraphs, no losing your spot</p>
          <h2 id="how-title">How the flow-table recipe format works</h2>
          <p>Four simple rules that make cooking from a screen or printed card effortless.</p>
        </div>
        <ol class="mr-steps">
          <li class="mr-step mr-step--peach">
            <span class="mr-step__n">1</span>
            <h3>Prep banners on top</h3>
            <p>Pan size and oven temperature span across the entire top of the table so you preheat first.</p>
          </li>
          <li class="mr-step mr-step--sage">
            <span class="mr-step__n">2</span>
            <h3>Ingredients on the left</h3>
            <p>Every ingredient sits in its own row with both US volume and gram weights side by side.</p>
          </li>
          <li class="mr-step mr-step--peach">
            <span class="mr-step__n">3</span>
            <h3>Steps span vertically</h3>
            <p>Action cells to the right ("melt", "mix", "fold in") span vertically across every row they combine.</p>
          </li>
          <li class="mr-step mr-step--sage">
            <span class="mr-step__n">4</span>
            <h3>Move left to right</h3>
            <p>As you finish each column, move one column to the right until you reach the final bake or serve column.</p>
          </li>
        </ol>
      </div>
    </section>
  `;
}

export function mountHomePage(config: SiteConfig): void {
  const firstRecipe = config.recipes[0];
  const showcaseMatrix = firstRecipe ? firstRecipe.flowTable : EXAMPLE_FLOW_TABLE;
  mountRecipeFlowCard(showcaseMatrix, "home-flow-showcase");
}
