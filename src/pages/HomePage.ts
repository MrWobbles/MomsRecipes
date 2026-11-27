import { renderCookCard, renderRecipeCard } from "../components/RecipeCard.js";
import {
  mountRecipeFlowCard,
  renderRecipeFlowCard,
} from "../components/RecipeFlowTable.js";
import type { SiteConfig } from "../types/recipe.js";
import { showToast } from "../utils/seoMeta.js";

export function renderHomePage(config: SiteConfig): string {
  const featuredBrownie = config.recipes[0];
  const topRecipesHtml = config.recipes
    .slice(0, 6)
    .map((r) => renderRecipeCard(r))
    .join("");
  const cooksHtml = config.cooks.map((c) => renderCookCard(c)).join("");

  return `
    <section class="mr-hero" aria-labelledby="hero-title">
      <div class="mr-container mr-hero__grid">
        <div class="mr-hero__copy">
          <p class="mr-note">97+ family recipes, zero lost place</p>
          <h1 id="hero-title">
            Mom's best
            <svg class="mr-squiggle" viewBox="0 0 120 48" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 34c18 4 34-2 38-12 3-8-7-12-11-5-5 9 8 17 24 16 20-1 36-12 52-22"/><path d="M100 6l15 5-9 13"/></svg>
            <br /><span class="mr-hl">F</span>low-table recipes
          </h1>
          <p class="mr-hero__lede">
            Every family dish formatted in the step-by-step table Mom loves — where ingredients sit on the left and each mixing, folding, and baking step spans directly to the right.
          </p>
          <div class="mr-hero__ctas">
            <a class="mr-btn mr-btn--primary" href="/recipes.html">
              Browse Recipe Box
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
            </a>
            <a class="mr-hero__how" href="#featured-flow">
              <span class="mr-hero__play" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M12 9v12"/></svg>
              </span>
              See the Brownie Flow Table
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
              alt="Mom smiling at the kitchen table with her recipe binder"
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
          <div class="mr-hero__fcard" aria-hidden="true">
            <p class="mr-hero__fcard-title">Mom's Espresso Fudge Brownies</p>
            <p class="mr-hero__fcard-by">
              <img src="https://images.pexels.com/photos/1181742/pexels-photo-1181742.jpeg?auto=compress&cs=tinysrgb&w=96&h=96&fit=crop" alt="" width="96" height="96" decoding="async" />
              <span><strong>Mom (Evelyn)</strong><small>9 rows · 5 step columns</small></span>
            </p>
          </div>
          <div class="mr-hero__fchip" aria-hidden="true">
            <img src="https://images.pexels.com/photos/7752846/pexels-photo-7752846.jpeg?auto=compress&cs=tinysrgb&w=96&h=96&fit=crop" alt="" width="96" height="96" decoding="async" />
            <span><strong>Dad's Griddle</strong></span>
            <em>375°F</em>
          </div>
        </div>
      </div>

      <div class="mr-container mr-hero__row">
        <div class="mr-collage" aria-hidden="true">
          <img src="https://images.pexels.com/photos/45202/brownie-dessert-cake-sweet-45202.jpeg?auto=compress&cs=tinysrgb&w=500&h=560&fit=crop" alt="" width="500" height="560" decoding="async" />
          <img src="https://images.pexels.com/photos/376464/pexels-photo-376464.jpeg?auto=compress&cs=tinysrgb&w=500&h=360&fit=crop" alt="" width="500" height="360" decoding="async" />
          <img src="https://images.pexels.com/photos/1279330/pexels-photo-1279330.jpeg?auto=compress&cs=tinysrgb&w=500&h=360&fit=crop" alt="" width="500" height="360" decoding="async" />
        </div>
        <a class="mr-process" href="#how">
          <span class="mr-process__ic" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M12 9v12"/></svg>
          </span>
          <span class="mr-pill">Left-to-Right</span>
          <span class="mr-process__t">Why the weird table format works so well</span>
          <span class="mr-process__go" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
          </span>
        </a>
        <div class="mr-stats">
          <dl class="mr-stats__list">
            <div><dt>Heirloom flow recipes</dt><dd>97<sup>+</sup></dd></div>
            <div><dt>Family cooks</dt><dd>4</dd></div>
            <div><dt>Sunday dinners cooked</dt><dd>18k<sup>+</sup></dd></div>
          </dl>
          <p class="mr-stats__happy">
            <span class="mr-stats__avatars">
              <img src="https://images.pexels.com/photos/1181742/pexels-photo-1181742.jpeg?auto=compress&cs=tinysrgb&w=96&h=96&fit=crop" alt="" width="96" height="96" loading="lazy" />
              <img src="https://images.pexels.com/photos/7752846/pexels-photo-7752846.jpeg?auto=compress&cs=tinysrgb&w=96&h=96&fit=crop" alt="" width="96" height="96" loading="lazy" />
              <img src="https://images.pexels.com/photos/7516387/pexels-photo-7516387.jpeg?auto=compress&cs=tinysrgb&w=96&h=96&fit=crop" alt="" width="96" height="96" loading="lazy" />
              <img src="https://images.pexels.com/photos/27268204/pexels-photo-27268204.jpeg?auto=compress&cs=tinysrgb&w=96&h=96&fit=crop" alt="" width="96" height="96" loading="lazy" />
            </span>
            <span><strong>Every recipe</strong> includes US + metric gram weights</span>
          </p>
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
              Here is Mom's signature 8×8-inch Espresso Brownie recipe rendered in the exact horizontal flow-table format. Each action column on the right spans across the ingredient rows it combines.
            </p>
          </div>
          <a class="mr-btn mr-btn--outline" href="/recipe.html?slug=espresso-fudge-brownies">
            Open Full Brownie Page
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>
          </a>
        </div>
        ${
          featuredBrownie
            ? renderRecipeFlowCard(
                featuredBrownie.flowTable,
                featuredBrownie.title,
                "home-brownie-flow",
              )
            : ""
        }
      </div>
    </section>

    <section class="mr-section" id="popular" aria-labelledby="pop-title">
      <div class="mr-container">
        <div class="mr-shead__row">
          <div class="mr-shead">
            <p class="mr-note">From the recipe box</p>
            <h2 id="pop-title">
              Most loved family <span class="mr-underline">recipes</span>
            </h2>
          </div>
          <div class="mr-tabs" role="tablist" aria-label="Recipe category">
            <button role="tab" id="ct-all" aria-selected="true" aria-controls="pop-grid" data-cat="all">All</button>
            <button role="tab" id="ct-baking" aria-selected="false" aria-controls="pop-grid" data-cat="baking" tabindex="-1">Baking</button>
            <button role="tab" id="ct-mains" aria-selected="false" aria-controls="pop-grid" data-cat="mains" tabindex="-1">Mains</button>
            <button role="tab" id="ct-soups" aria-selected="false" aria-controls="pop-grid" data-cat="soups" tabindex="-1">Soups</button>
            <button role="tab" id="ct-sides" aria-selected="false" aria-controls="pop-grid" data-cat="sides" tabindex="-1">Sides</button>
          </div>
        </div>
        <div class="mr-cgrid" id="pop-grid" role="tabpanel" aria-labelledby="ct-all" data-pop-grid>
          ${topRecipesHtml}
        </div>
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

    <section class="mr-container mr-master" aria-labelledby="mc-title">
      <div class="mr-master__card">
        <div>
          <p class="mr-master__live"><span aria-hidden="true"></span>Sunday Family Bake-Along</p>
          <h2 id="mc-title">Bake Mom's Espresso Brownies &amp; Apple Galette Together</h2>
          <p>Every Sunday afternoon we hop on a family kitchen call, prop up the flow-table cards, and bake together.</p>
          <dl class="mr-master__facts">
            <div><dt>When</dt><dd id="home-bake-date">Sunday, 4:00 pm</dd></div>
            <div><dt>Format</dt><dd>Flow-Table Card + Kitchen Zoom</dd></div>
            <div><dt>Family spots</dt><dd><span id="home-bake-seats">14</span> of 25</dd></div>
          </dl>
          <div class="mr-master__cd" aria-label="Time until Sunday bake-along" id="home-countdown">
            <span><b data-cd="d">2</b><small>days</small></span>
            <span><b data-cd="h">18</b><small>hours</small></span>
            <span><b data-cd="m">45</b><small>mins</small></span>
          </div>
          <button class="mr-btn mr-btn--primary" type="button" id="home-save-seat">
            RSVP for Sunday Bake-Along
          </button>
        </div>
        <figure class="mr-master__media">
          <img
            src="https://images.pexels.com/photos/1181742/pexels-photo-1181742.jpeg?auto=compress&cs=tinysrgb&w=640&h=640&fit=crop"
            alt="Mom smiling in her kitchen"
            width="640"
            height="640"
            loading="lazy"
          />
          <figcaption class="mr-hand">Brew the espresso!</figcaption>
        </figure>
      </div>
    </section>

    <section class="mr-section" aria-labelledby="cooks-title">
      <div class="mr-container">
        <div class="mr-shead__row">
          <div class="mr-shead">
            <p class="mr-note">The hands behind the index cards</p>
            <h2 id="cooks-title">Meet our family cooks</h2>
          </div>
          <a class="mr-btn mr-btn--outline" href="/about.html">Our Kitchen Story</a>
        </div>
        <ul class="mr-mentors">${cooksHtml}</ul>
      </div>
    </section>
  `;
}

export function mountHomePage(config: SiteConfig): void {
  const featuredBrownie = config.recipes[0];
  if (featuredBrownie) {
    mountRecipeFlowCard(featuredBrownie.flowTable, "home-brownie-flow");
  }

  const tablist = document.querySelector<HTMLElement>(
    '[role="tablist"][aria-label="Recipe category"]',
  );
  const popGrid = document.querySelector<HTMLElement>("[data-pop-grid]");
  if (tablist && popGrid) {
    const tabs = Array.from(tablist.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    const selectTab = (activeTab: HTMLButtonElement, focus = false): void => {
      tabs.forEach((tab) => {
        const isSelected = tab === activeTab;
        tab.setAttribute("aria-selected", String(isSelected));
        tab.tabIndex = isSelected ? 0 : -1;
      });
      if (focus) activeTab.focus();
      popGrid.setAttribute("aria-labelledby", activeTab.id);
      const cat = activeTab.dataset.cat ?? "all";
      const cards = popGrid.querySelectorAll<HTMLElement>(".mr-ccard");
      cards.forEach((card) => {
        card.hidden = cat !== "all" && card.dataset.cat !== cat;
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

  const saveBtn = document.getElementById("home-save-seat") as HTMLButtonElement | null;
  const seatsEl = document.getElementById("home-bake-seats");
  saveBtn?.addEventListener("click", () => {
    if (seatsEl) {
      const current = Number(seatsEl.textContent ?? "14");
      seatsEl.textContent = String(Math.max(0, current - 1));
    }
    saveBtn.disabled = true;
    saveBtn.textContent = "Spot Saved for Sunday ✓";
    showToast("Spot saved! We'll send the brownie flow-table PDF before Sunday.");
  });
}
