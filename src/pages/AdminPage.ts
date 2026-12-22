import {
  renderInteractiveFlowCanvas,
  type BuilderActionDraft,
  type BuilderIngredientDraft,
} from "../components/VisualFlowCanvas.js";
import {
  bulkImportRecipes,
  checkAdminSession,
  deleteCustomRecipe,
  fetchAiUsageStatus,
  fetchAllRecipes,
  importRecipeFromImage,
  importRecipeFromWebsiteUrl,
  loginAdmin,
  logoutAdmin,
  optimizeRecipeWithAi,
  saveSingleRecipe,
  type AiUsageInfo,
} from "../services/apiClient.js";
import type {
  FlowActionCell,
  FlowIngredientRow,
  FlowTableMatrix,
  RecipeCategory,
  RecipeDifficulty,
  RecipeItem,
} from "../types/recipe.js";
import { getQueryParam } from "../utils/routing.js";
import { esc } from "../utils/sanitize.js";
import { showToast } from "../utils/seoMeta.js";

const SAMPLE_BULK_JSON = JSON.stringify(
  [
    {
      slug: "snickerdoodle-skillet-cookies",
      title: "Mom's Cinnamon-Sugar Snickerdoodles",
      subtitle:
        "Tangy cream of tartar cookies rolled in cinnamon sugar and baked until puffy with crackled tops.",
      category: "baking",
      categoryLabel: "Baking & Cookies",
      difficulty: "easy",
      difficultyLabel: "Easy · 30m",
      tone: "peach",
      prepMinutes: 15,
      cookMinutes: 12,
      totalTimeLabel: "27m total",
      servings: "24 cookies",
      cookName: "Mom (Marion)",
      handwrittenTag: "Don't skip the cream of tartar!",
      highlights: [
        "Cream of tartar gives snickerdoodles their signature tangy chew",
        "Pull from the oven at 10 minutes while centers still look soft",
      ],
      beforeYouStart: "Soften butter for 45 minutes on the counter before creaming.",
      flowTable: {
        prepBanners: [
          "Line 2 baking sheets with parchment paper",
          "Preheat oven to 375°F (190°C)",
        ],
        columnCount: 4,
        ingredients: [
          {
            id: "sn-butter",
            amountText: "1 cup",
            baseAmount: 1,
            unit: "cup",
            metricText: "225 g",
            baseMetric: 225,
            metricUnit: "g",
            item: "unsalted butter, softened + 1.5 cups (300 g) sugar",
          },
          {
            id: "sn-eggs",
            amountText: "2 large",
            baseAmount: 2,
            unit: "large",
            metricText: "100 g",
            item: "eggs & 2 tsp. vanilla extract",
          },
          {
            id: "sn-dry",
            amountText: "2.75 cups",
            baseAmount: 2.75,
            unit: "cups",
            metricText: "345 g",
            item: "all-purpose flour, 2 tsp. cream of tartar, 1 tsp. baking soda & 1/2 tsp. salt",
          },
          {
            id: "sn-coat",
            amountText: "1/3 cup",
            baseAmount: 0.33,
            unit: "cup",
            metricText: "65 g",
            item: "granulated sugar + 1.5 Tbs ground cinnamon",
          },
        ],
        actions: [
          {
            id: "sn-a1",
            columnIndex: 0,
            startRow: 0,
            endRow: 1,
            verb: "cream",
            detail: "3 min\nfluffy",
          },
          {
            id: "sn-a2",
            columnIndex: 1,
            startRow: 0,
            endRow: 2,
            verb: "fold dough",
          },
          {
            id: "sn-a3",
            columnIndex: 2,
            startRow: 0,
            endRow: 3,
            verb: "roll balls in cinnamon sugar",
          },
          {
            id: "sn-a4",
            columnIndex: 3,
            startRow: 0,
            endRow: 3,
            verb: "bake",
            detail: "375°F\n10–11 min",
          },
        ],
      },
    },
  ],
  null,
  2,
);

function renderLoginGateHtml(pendingImportUrl: string | null): string {
  const pendingBanner = pendingImportUrl
    ? `<div style="padding: 0.9rem 1.1rem; border-radius: var(--radius-md); background-color: var(--color-surface-peach); font-size: var(--text-sm);">
         <strong>Ready to import:</strong> <code>${esc(pendingImportUrl)}</code><br />
         Sign in once below and it will convert &amp; save automatically!
       </div>`
    : "";

  return `
    <section class="mr-phead mr-phead--center" aria-labelledby="login-title">
      <div class="mr-container">
        <div class="mr-phead__inner">
          <p class="mr-note">Private Family Kitchen Access</p>
          <h1 id="login-title">Sign in to Mom's <span class="mr-hl">R</span>ecipe Studio</h1>
          <p class="mr-phead__lede">
            Save your email &amp; password on your iPad or browser — your login stays active for 90 days.
          </p>
        </div>
      </div>
    </section>

    <section class="mr-section mr-section--tight" aria-label="Admin Sign In">
      <div class="mr-container">
        <form class="mr-admin-login" id="admin-login-form" novalidate>
          ${pendingBanner}
          <div class="mr-field">
            <label class="mr-field__label" for="admin-email">Kitchen Admin Email</label>
            <input class="mr-input" id="admin-email" type="email" name="email" placeholder="admin@momsrecipebox.org" autocomplete="username" required />
          </div>
          <div class="mr-field">
            <label class="mr-field__label" for="admin-pass">Kitchen Access Code</label>
            <input class="mr-input" id="admin-pass" type="password" name="password" placeholder="Enter access code" autocomplete="current-password" required />
          </div>
          <button class="mr-btn mr-btn--primary mr-btn--block" type="submit">Unlock Recipe Studio (90 Days)</button>
          <p class="mr-form-note" id="admin-login-status" role="alert" aria-live="polite"></p>
        </form>
      </div>
    </section>
  `;
}

function renderStudioDashboardHtml(email: string): string {
  return `
    <section class="mr-phead" aria-labelledby="studio-title">
      <div class="mr-container">
        <div class="mr-admin-bar">
          <span class="mr-admin-bar__user">✓ Signed in to Mom's Recipe Studio as <strong>${esc(email)}</strong></span>
          <div class="mr-admin-bar__actions">
            <a class="mr-btn mr-btn--soft mr-btn--sm" href="/recipes.html">View Live Recipe Box</a>
            <button class="mr-btn mr-btn--outline mr-btn--sm" type="button" id="admin-logout-btn">Sign Out</button>
          </div>
        </div>
        <div class="mr-phead__inner">
          <h1 id="studio-title">Kitchen <span class="mr-hl">R</span>ecipe Studio</h1>
          <p class="mr-phead__lede">
            Build a single horizontal flow-table recipe with live preview, or bulk-import/export JSON recipes directly into Cloudflare KV.
          </p>
        </div>
      </div>
    </section>

    <section class="mr-section mr-section--tight" aria-label="Recipe Studio Tools">
      <div class="mr-container">
        <div class="mr-tabs" role="tablist" aria-label="Studio modes" style="margin-bottom: 1.5rem;">
          <button role="tab" id="st-single" aria-selected="true" aria-controls="sp-single">1. Visual Single Recipe Builder</button>
          <button role="tab" id="st-bulk" aria-selected="false" aria-controls="sp-bulk" tabindex="-1">2. Bulk JSON Import / Export</button>
          <button role="tab" id="st-manage" aria-selected="false" aria-controls="sp-manage" tabindex="-1">3. Manage Recipes</button>
        </div>

        <!-- TAB 1: SINGLE VISUAL BUILDER -->
        <div class="mr-admin-panel" id="sp-single" role="tabpanel" aria-labelledby="st-single">
          <div style="padding: 1.15rem 1.35rem; margin-bottom: 1.5rem; border-radius: var(--radius-card); background-color: var(--color-surface-peach); display: grid; gap: 0.75rem;">
            <div>
              <p class="mr-note" style="font-size: 1.2rem;">Import from Any Recipe Website</p>
              <h2 style="font-size: var(--text-lg); margin-top: 0.15rem;">Paste a Recipe URL to Auto-Convert into a Flow Table</h2>
              <p style="font-size: var(--text-xs); color: var(--color-text-secondary);">
                Works with Allrecipes, Serious Eats, NYT Cooking, Sally's Baking Addiction, King Arthur, and any site using Schema.org Recipe metadata.
              </p>
            </div>
            <div style="display: flex; flex-wrap: wrap; gap: 0.6rem; align-items: center;">
              <label class="mr-sr-only" for="url-import-input">Recipe Website URL</label>
              <input class="mr-input" id="url-import-input" type="url" placeholder="https://www.kingarthurbaking.com/recipes/..." style="flex: 1 1 20rem; background-color: var(--color-surface-default);" />
              <button class="mr-btn mr-btn--ink mr-btn--sm" type="button" id="url-fetch-builder-btn">Fetch into Visual Builder</button>
              <button class="mr-btn mr-btn--primary mr-btn--sm" type="button" id="url-direct-save-btn">One-Click Import &amp; Save</button>
            </div>
            <p class="mr-form-note" id="url-import-status" role="status" aria-live="polite"></p>
            <div style="padding-top: 0.6rem; border-top: 1px dashed var(--color-border-control); display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem; font-size: var(--text-xs);">
              <span><strong>1-Click Browser Bookmarklet:</strong> Drag this button to your iPad/Chrome Bookmarks Bar, then tap it while viewing any recipe site:</span>
              <a
                class="mr-btn mr-btn--ink mr-btn--sm"
                id="bookmarklet-link"
                href="#"
                style="cursor: grab;"
              >➕ Save to Mom's Recipe Box</a>
            </div>
          </div>

          <!-- SCAN RECIPE PHOTO WITH AI -->
          <div class="mr-photo-import" id="photo-import-card">
            <div>
              <p class="mr-note" style="font-size: 1.2rem;">Scan a Recipe Photo with AI</p>
              <h2 style="font-size: var(--text-lg); margin-top: 0.15rem;">Upload or Snap a Photo of Any Recipe Card or Cookbook Page</h2>
              <p style="font-size: var(--text-xs); color: var(--color-text-secondary);">
                Works with handwritten index cards, cookbook pages, magazine clippings, or screenshots — AI reads the ingredients &amp; steps straight into a flow table.
              </p>
            </div>

            <label class="mr-photo-import__dropzone" id="photo-dropzone" for="photo-import-input">
              <input id="photo-import-input" type="file" accept="image/*" hidden />
              <span class="mr-photo-import__icon" aria-hidden="true">📷</span>
              <span class="mr-photo-import__label">
                <strong>Tap to take a photo or choose an image</strong>
                <small>Drag &amp; drop a file here, or paste a screenshot (Cmd/Ctrl+V) · JPG, PNG, WebP</small>
              </span>
            </label>

            <div class="mr-photo-import__preview" id="photo-preview-wrap" hidden>
              <img id="photo-preview-img" alt="Selected recipe photo preview" />
              <div class="mr-photo-import__preview-meta">
                <strong id="photo-preview-name">Recipe photo</strong>
                <span id="photo-preview-info"></span>
                <button class="mr-btn mr-btn--outline mr-btn--sm" type="button" id="photo-clear-btn">✕ Remove Photo</button>
              </div>
            </div>

            <div class="mr-photo-import__actions">
              <label class="mr-sr-only" for="photo-import-hint">Optional AI photo reading note</label>
              <input
                class="mr-input"
                id="photo-import-hint"
                type="text"
                placeholder="Optional note for AI (e.g. handwritten card, only read top recipe, double-check baking temp)..."
                style="flex: 1 1 16rem; background-color: var(--color-surface-default); font-size: var(--text-xs);"
              />
              <button class="mr-btn mr-btn--ink mr-btn--sm" type="button" id="photo-scan-builder-btn" disabled>
                📷 Read Photo into Visual Builder
              </button>
              <button class="mr-btn mr-btn--primary mr-btn--sm" type="button" id="photo-scan-save-btn" disabled>
                ✨ Scan Photo &amp; Save
              </button>
            </div>
            <p class="mr-form-note" id="photo-import-status" role="status" aria-live="polite"></p>
          </div>

          <form id="single-recipe-form" novalidate>
            <h2 style="margin-bottom: 1rem;">Recipe Details</h2>
            <div class="mr-admin-grid mr-admin-grid--2">
              <div class="mr-field">
                <label class="mr-field__label" for="b-title">Recipe Title</label>
                <input class="mr-input" id="b-title" name="title" value="Mom's Lemon Blueberry Loaf" required />
              </div>
              <div class="mr-field">
                <label class="mr-field__label" for="b-servings">Yield / Pan Size</label>
                <input class="mr-input" id="b-servings" name="servings" value="10 slices (9×5-in loaf)" />
              </div>
            </div>

            <div class="mr-admin-grid mr-admin-grid--3" style="margin-top: 1rem;">
              <div class="mr-field">
                <label class="mr-field__label" for="b-cat">Category</label>
                <select class="mr-select" id="b-cat" name="category">
                  <option value="baking">Baking &amp; Desserts</option>
                  <option value="mains">Mains &amp; Pasta</option>
                  <option value="soups">Soups &amp; Stews</option>
                  <option value="sides">Sides &amp; Breads</option>
                </select>
              </div>
              <div class="mr-field">
                <label class="mr-field__label" for="b-prep">Prep Minutes</label>
                <input class="mr-input" id="b-prep" name="prepMinutes" type="number" min="0" value="15" />
              </div>
              <div class="mr-field">
                <label class="mr-field__label" for="b-cook-min">Cook Minutes</label>
                <input class="mr-input" id="b-cook-min" name="cookMinutes" type="number" min="0" value="50" />
              </div>
            </div>

            <div class="mr-field" style="margin-top: 1rem;">
              <label class="mr-field__label" for="b-subtitle">Short Summary / Subtitle</label>
              <textarea class="mr-textarea" id="b-subtitle" name="subtitle" style="min-height: 4.5rem;" required>Bright lemon zest rubbed into sugar, folded with Greek yogurt and fresh blueberries in a single flow table.</textarea>
            </div>

            <!-- INTERACTIVE FLOW-TABLE CARD EDITOR -->
            <div class="mr-builder-section" style="margin-top: 1.5rem;">
              <div style="display: grid; gap: 0.65rem; margin-bottom: 0.85rem; padding: 0.9rem 1rem; border-radius: var(--radius-md); background-color: #eef7ea; border: 1.5px solid var(--color-border-flow);">
                <div style="font-size: var(--text-xs); color: var(--color-text-primary);">
                  <strong style="font-family: var(--font-heading); color: var(--color-text-sage);">✨ AI Flow-Table Assistant:</strong>
                  Uses Cooking For Engineers rules to put 1 clean grocery ingredient per row on the left and organize parallel/merged steps left-to-right.
                </div>
                <div style="display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center;">
                  <label class="mr-sr-only" for="builder-ai-hint">Optional AI layout instructions</label>
                  <input
                    class="mr-input"
                    id="builder-ai-hint"
                    type="text"
                    placeholder="Optional note for AI (e.g. keep frosting separate until last step, split sauce & pasta)..."
                    style="flex: 1 1 16rem; min-height: 2.35rem; background-color: var(--color-surface-default); font-size: var(--text-xs);"
                  />
                  <button class="mr-btn mr-btn--ink mr-btn--sm" type="button" id="builder-ai-optimize-btn">
                    ✨ AI Clean &amp; Organize Layout
                  </button>
                </div>
                <div id="builder-ai-usage-bar" role="status" aria-live="polite" style="font-size: var(--text-xs);"></div>
              </div>
              <div id="builder-visual-canvas"></div>
            </div>

            <!-- ADVANCED EDITOR (COLLAPSIBLE) -->
            <details class="mr-advanced-details" id="admin-advanced-editor">
              <summary>Advanced Editor (Row/Column Numbers, Metadata &amp; Notes)</summary>
              <div class="mr-advanced-details__body">
                <div class="mr-admin-grid mr-admin-grid--2">
                  <div class="mr-field">
                    <label class="mr-field__label" for="b-slug">URL Slug (kebab-case)</label>
                    <input class="mr-input" id="b-slug" name="slug" value="lemon-blueberry-loaf" required />
                  </div>
                  <div class="mr-field">
                    <label class="mr-field__label" for="b-cook">Family Cook Name</label>
                    <input class="mr-input" id="b-cook" name="cookName" value="Mom (Marion)" required />
                  </div>
                </div>

                <div class="mr-admin-grid mr-admin-grid--2" style="margin-top: 1rem;">
                  <div class="mr-field">
                    <label class="mr-field__label" for="b-diff">Difficulty</label>
                    <select class="mr-select" id="b-diff" name="difficulty">
                      <option value="easy">Easy weeknight</option>
                      <option value="weekend">Weekend project</option>
                      <option value="heirloom">Holiday heirloom</option>
                    </select>
                  </div>
                  <div class="mr-field">
                    <label class="mr-field__label" for="b-image">Photo URL</label>
                    <input class="mr-input" id="b-image" name="heroImageUrl" value="/images/recipe-placeholder.jpg" />
                  </div>
                </div>

                <div class="mr-admin-grid mr-admin-grid--2" style="margin-top: 1rem;">
                  <div class="mr-field">
                    <label class="mr-field__label" for="b-highlights">Highlights &amp; Kitchen Notes (one bullet per line)</label>
                    <textarea class="mr-textarea" id="b-highlights" name="highlights" style="min-height: 6rem;">Formatted in Mom's horizontal ingredient-to-action flow table
Includes both US volume and metric measurements</textarea>
                  </div>
                  <div class="mr-field">
                    <label class="mr-field__label" for="b-before">Before You Start Note</label>
                    <textarea class="mr-textarea" id="b-before" name="beforeYouStart" style="min-height: 6rem;">Read across the flow table columns from left to right before turning on the oven.</textarea>
                  </div>
                </div>

                <div class="mr-admin-grid mr-admin-grid--2" style="margin-top: 1rem;">
                  <div class="mr-field">
                    <label class="mr-field__label" for="b-banners">Top Preparation Banners (one per line — spans full table width)</label>
                    <textarea class="mr-textarea" id="b-banners" style="min-height: 4.5rem;">Butter and flour a 9x5-in loaf pan
Preheat oven to 350°F (175°C)</textarea>
                  </div>
                  <div class="mr-field">
                    <label class="mr-field__label" for="b-finish-banners">Bottom Finish Banners (optional, one per line — bake, cool, serve)</label>
                    <textarea class="mr-textarea" id="b-finish-banners" style="min-height: 4.5rem;" placeholder="Bake at 350°F (175°C) for 50–55 min&#10;Cool in pan 15 min before slicing"></textarea>
                  </div>
                </div>

                <div class="mr-admin-grid mr-admin-grid--2" style="margin-top: 1rem;">
                  <div class="mr-field">
                    <label class="mr-field__label" for="b-trad-ingredients">Traditional Ingredients Fallback (optional — one per line)</label>
                    <textarea class="mr-textarea" id="b-trad-ingredients" style="min-height: 6rem;" placeholder="Original ingredient list preserved as a fallback if needed"></textarea>
                  </div>
                  <div class="mr-field">
                    <label class="mr-field__label" for="b-trad-instructions">Traditional Instructions Fallback (optional — one step per line)</label>
                    <textarea class="mr-textarea" id="b-trad-instructions" style="min-height: 6rem;" placeholder="Original step-by-step directions preserved as a fallback if needed"></textarea>
                  </div>
                </div>

                <!-- INGREDIENT ROWS -->
                <div class="mr-builder-section">
                  <div class="mr-builder-section__head">
                    <div>
                      <h3>Left-Side Ingredient Rows</h3>
                      <p style="font-size: var(--text-xs); color: var(--color-text-secondary);">Each row gets a row number (Row 1, Row 2, …) that action columns on the right can span across.</p>
                    </div>
                    <button class="mr-btn mr-btn--soft mr-btn--sm" type="button" id="add-ing-row-btn">+ Add Ingredient Row</button>
                  </div>
                  <div class="mr-builder-rows" id="builder-ing-list"></div>
                </div>

                <!-- ACTION STEP COLUMNS -->
                <div class="mr-builder-section">
                  <div class="mr-builder-section__head">
                    <div>
                      <h3>Right-Side Action Step Cells (Row-Spanning Columns)</h3>
                      <p style="font-size: var(--text-xs); color: var(--color-text-secondary);">Choose exact Column (1, 2, 3…) and Ingredient Rows (From Row → To Row) for each action step.</p>
                    </div>
                    <div style="display: flex; flex-wrap: wrap; gap: 0.5rem;">
                      <button class="mr-btn mr-btn--soft mr-btn--sm" type="button" id="sort-act-cols-btn">Sort by Column &amp; Row</button>
                      <button class="mr-btn mr-btn--soft mr-btn--sm" type="button" id="add-act-row-btn">+ Add Action Cell</button>
                    </div>
                  </div>
                  <div class="mr-builder-rows" id="builder-act-list"></div>
                </div>
              </div>
            </details>

            <div style="margin-top: 1.5rem; display: flex; flex-wrap: wrap; align-items: center; gap: 1rem;">
              <button class="mr-btn mr-btn--primary" type="submit">Save Recipe to Live Site</button>
              <p class="mr-form-note" id="single-save-status" role="status" aria-live="polite"></p>
            </div>
          </form>
        </div>

        <!-- TAB 2: BULK JSON IMPORT / EXPORT -->
        <div class="mr-admin-panel" id="sp-bulk" role="tabpanel" aria-labelledby="st-bulk" hidden>
          <div class="mr-builder-section__head">
            <div>
              <h2>Bulk JSON Import &amp; Export</h2>
              <p style="font-size: var(--text-sm); color: var(--color-text-secondary);">
                Paste a single recipe object, an array of recipes <code>[ { ... }, { ... } ]</code>, or upload a <code>.json</code> file.
              </p>
            </div>
            <div style="display: flex; flex-wrap: wrap; gap: 0.5rem;">
              <button class="mr-btn mr-btn--soft mr-btn--sm" type="button" id="bulk-load-sample-btn">Load Sample JSON</button>
              <label class="mr-btn mr-btn--soft mr-btn--sm" for="bulk-file-input" style="cursor: pointer;">
                Upload .json File
                <input id="bulk-file-input" type="file" accept="application/json,.json" hidden />
              </label>
              <button class="mr-btn mr-btn--outline mr-btn--sm" type="button" id="bulk-export-all-btn">Download All Live Recipes (.json)</button>
            </div>
          </div>

          <div class="mr-field" style="margin-top: 1rem;">
            <label class="mr-field__label" for="bulk-json-textarea">Recipe JSON Payload</label>
            <textarea class="mr-textarea mr-json-editor" id="bulk-json-textarea" spellcheck="false">${esc(SAMPLE_BULK_JSON)}</textarea>
          </div>

          <div style="margin-top: 1.25rem; display: flex; flex-wrap: wrap; align-items: center; gap: 1rem;">
            <button class="mr-btn mr-btn--primary" type="button" id="bulk-import-btn">Validate &amp; Import JSON Recipes</button>
            <p class="mr-form-note" id="bulk-import-status" role="status" aria-live="polite"></p>
          </div>
        </div>

        <!-- TAB 3: MANAGE RECIPES -->
        <div class="mr-admin-panel" id="sp-manage" role="tabpanel" aria-labelledby="st-manage" hidden>
          <h2 style="margin-bottom: 0.75rem;">Live Recipes in Recipe Box</h2>
          <p style="font-size: var(--text-sm); color: var(--color-text-secondary); margin-bottom: 1.25rem;">
            Custom recipes added via the visual builder or bulk JSON can be opened, exported, or removed below.
          </p>
          <div class="mr-admin-list" id="admin-recipe-list"></div>
        </div>
      </div>
    </section>
  `;
}

export function renderAdminPageShell(): string {
  return `<div id="admin-root" class="mr-container" style="padding-block: 3rem;"><p>Checking kitchen session…</p></div>`;
}

export async function mountAdminPage(): Promise<void> {
  const mainEl = document.getElementById("page-content");
  if (!mainEl) return;

  const pendingImportUrl = getQueryParam("import");
  const session = await checkAdminSession();
  if (!session.authenticated) {
    mainEl.innerHTML = renderLoginGateHtml(pendingImportUrl);
    const form = document.getElementById("admin-login-form") as HTMLFormElement | null;
    const emailEl = document.getElementById("admin-email") as HTMLInputElement | null;
    const passEl = document.getElementById("admin-pass") as HTMLInputElement | null;
    const statusEl = document.getElementById("admin-login-status");

    form?.addEventListener("submit", async (e: SubmitEvent) => {
      e.preventDefault();
      if (!emailEl || !passEl) return;
      const res = await loginAdmin({
        email: emailEl.value.trim(),
        password: passEl.value,
      });
      if (statusEl) {
        statusEl.className = `mr-form-note ${res.ok ? "mr-form-note--ok" : "mr-form-note--err"}`;
        statusEl.textContent = res.message;
      }
      if (res.ok) {
        showToast("Welcome to Mom's Recipe Studio!");
        await mountAdminPage();
      }
    });
    return;
  }

  mainEl.innerHTML = renderStudioDashboardHtml(session.email ?? "admin@momsrecipebox.org");

  // Wire 1-click Bookmarklet href dynamically
  const bookmarkletEl = document.getElementById("bookmarklet-link") as HTMLAnchorElement | null;
  if (bookmarkletEl) {
    const origin = window.location.origin;
    bookmarkletEl.setAttribute(
      "href",
      `javascript:location.href='${origin}/admin.html?import='+encodeURIComponent(location.href)`,
    );
    bookmarkletEl.addEventListener("click", (e: MouseEvent) => {
      e.preventDefault();
      showToast("Drag this button up to your Bookmarks Bar (or copy the link) to use it on recipe websites!");
    });
  }

  // Sign out
  document.getElementById("admin-logout-btn")?.addEventListener("click", async () => {
    await logoutAdmin();
    showToast("Signed out of Recipe Studio.");
    await mountAdminPage();
  });

  // Studio tabs
  const tablist = mainEl.querySelector<HTMLElement>('[role="tablist"][aria-label="Studio modes"]');
  if (tablist) {
    const tabs = Array.from(tablist.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    const panels = Array.from(mainEl.querySelectorAll<HTMLElement>('[role="tabpanel"]'));
    tabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        tabs.forEach((t) => {
          const on = t === tab;
          t.setAttribute("aria-selected", String(on));
          t.tabIndex = on ? 0 : -1;
        });
        const targetId = tab.getAttribute("aria-controls");
        panels.forEach((p) => {
          p.hidden = p.id !== targetId;
        });
      });
    });
  }

  // State for Visual Single Recipe Builder
  const ingDrafts: BuilderIngredientDraft[] = [
    { amountText: "1 cup", metricText: "200 g", item: "granulated sugar + zest of 2 lemons" },
    { amountText: "1/2 cup", metricText: "120 g", item: "plain Greek yogurt, 2 large eggs & 1/3 cup olive oil" },
    { amountText: "1.5 cups", metricText: "190 g", item: "all-purpose flour, 1.5 tsp. baking powder & 1/2 tsp. salt" },
    { amountText: "1.5 cups", metricText: "210 g", item: "fresh blueberries tossed with 1 tsp. flour" },
  ];

  const actDrafts: BuilderActionDraft[] = [
    { columnIndex: 1, startRow: 1, endRow: 1, verb: "rub zest", detail: "fragrant" },
    { columnIndex: 2, startRow: 1, endRow: 2, verb: "whisk wet", detail: "smooth" },
    { columnIndex: 3, startRow: 1, endRow: 4, verb: "fold gently", detail: "" },
    { columnIndex: 4, startRow: 1, endRow: 4, verb: "bake", detail: "350°F\n50–55 min" },
  ];

  const ingListEl = document.getElementById("builder-ing-list");
  const actListEl = document.getElementById("builder-act-list");
  const visualCanvasEl = document.getElementById("builder-visual-canvas");
  const bannersEl = document.getElementById("b-banners") as HTMLTextAreaElement | null;
  const finishBannersEl = document.getElementById("b-finish-banners") as HTMLTextAreaElement | null;
  const tradIngredientsEl = document.getElementById("b-trad-ingredients") as HTMLTextAreaElement | null;
  const tradInstructionsEl = document.getElementById("b-trad-instructions") as HTMLTextAreaElement | null;
  let activeTraditionalSourceUrl: string | undefined;
  const titleInput = document.getElementById("b-title") as HTMLInputElement | null;
  const slugInput = document.getElementById("b-slug") as HTMLInputElement | null;

  titleInput?.addEventListener("input", () => {
    if (slugInput) {
      slugInput.value = titleInput.value
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
    }
  });

  const buildCurrentMatrix = (): FlowTableMatrix => {
    const banners = (bannersEl?.value ?? "")
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    const finishBanners = (finishBannersEl?.value ?? "")
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    const ingredients: FlowIngredientRow[] = ingDrafts.map((d, idx) => ({
      id: `ing-${idx + 1}`,
      amountText: d.amountText.trim() || "1 unit",
      metricText: d.metricText.trim() || undefined,
      item: d.item.trim() || `Ingredient ${idx + 1}`,
    }));

    const maxRow = Math.max(0, ingredients.length - 1);
    const maxCol = Math.max(
      1,
      ...actDrafts.map((a) => Math.max(1, a.columnIndex)),
    );

    const actions: FlowActionCell[] = actDrafts.map((a, idx) => {
      const sRow = Math.min(maxRow, Math.max(0, a.startRow - 1));
      const eRow = Math.min(maxRow, Math.max(sRow, a.endRow - 1));
      return {
        id: `act-${idx + 1}`,
        columnIndex: Math.max(0, a.columnIndex - 1),
        startRow: sRow,
        endRow: eRow,
        verb: a.verb.trim() || "mix",
        detail: a.detail.trim() || undefined,
      };
    });

    return {
      prepBanners: banners.length > 0 ? banners : ["Prep workspace"],
      finishBanners,
      ingredients,
      actions,
      columnCount: maxCol,
    };
  };

  const updateLivePreview = (): void => {
    if (!visualCanvasEl) return;
    renderInteractiveFlowCanvas(visualCanvasEl, {
      getBanners: () => {
        const lines = (bannersEl?.value ?? "")
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean);
        return lines.length > 0 ? lines : ["Prep workspace"];
      },
      setBanners: (nextBanners: string[]) => {
        if (bannersEl) {
          bannersEl.value = nextBanners.join("\n");
        }
      },
      getFinishBanners: () => {
        return (finishBannersEl?.value ?? "")
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean);
      },
      setFinishBanners: (nextFinish: string[]) => {
        if (finishBannersEl) {
          finishBannersEl.value = nextFinish.join("\n");
        }
      },
      getIngredients: () => ingDrafts,
      getActions: () => actDrafts,
      onMoveIngredientRow: (fromIdx: number, toIdx: number) => {
        moveIngredientRow(fromIdx, toIdx);
      },
      onSyncAll: () => {
        renderBuilderLists();
        updateLivePreview();
      },
      onNotify: (msg: string) => {
        showToast(msg);
      },
    });
  };

  const moveArrayItem = <T>(arr: T[], fromIdx: number, toIdx: number): void => {
    if (toIdx < 0 || toIdx >= arr.length || fromIdx === toIdx) return;
    const [moved] = arr.splice(fromIdx, 1);
    if (moved !== undefined) {
      arr.splice(toIdx, 0, moved);
    }
  };

  /**
   * Moves an ingredient row from `fromIdx` to `toIdx` (0-based), and shifts any
   * single-row action cells pinned to that row so they stay attached to their ingredient.
   */
  const moveIngredientRow = (fromIdx: number, toIdx: number): void => {
    if (toIdx < 0 || toIdx >= ingDrafts.length || fromIdx === toIdx) return;
    const oldRow1Based = fromIdx + 1;
    const newRow1Based = toIdx + 1;

    moveArrayItem(ingDrafts, fromIdx, toIdx);

    actDrafts.forEach((act) => {
      if (act.startRow === oldRow1Based && act.endRow === oldRow1Based) {
        act.startRow = newRow1Based;
        act.endRow = newRow1Based;
      } else if (
        fromIdx < toIdx &&
        act.startRow === act.endRow &&
        act.startRow > oldRow1Based &&
        act.startRow <= newRow1Based
      ) {
        act.startRow -= 1;
        act.endRow -= 1;
      } else if (
        fromIdx > toIdx &&
        act.startRow === act.endRow &&
        act.startRow >= newRow1Based &&
        act.startRow < oldRow1Based
      ) {
        act.startRow += 1;
        act.endRow += 1;
      }
    });

    renderBuilderLists();
    updateLivePreview();
  };

  let draggedIngIdx: number | null = null;
  let draggedActIdx: number | null = null;

  /**
   * Binds touch-friendly Pointer Events (`pointerdown`, `pointermove`, `pointerup`)
   * on the `.mr-builder-row__handle` (`⋮⋮`) so dragging rows works smoothly on iPad
   * touchscreens (Chrome & Safari) as well as desktop mice.
   */
  const bindTouchPointerReorder = (
    containerEl: HTMLElement,
    rowAttr: "data-ing-idx" | "data-act-idx",
    onReorder: (fromIdx: number, toIdx: number) => void,
  ): void => {
    const handles = containerEl.querySelectorAll<HTMLElement>(".mr-builder-row__handle");
    handles.forEach((handle) => {
      handle.addEventListener("pointerdown", (downEv: PointerEvent) => {
        if (downEv.pointerType === "mouse" && downEv.button !== 0) return;
        const sourceRow = handle.closest<HTMLElement>(`[${rowAttr}]`);
        if (!sourceRow) return;

        downEv.preventDefault();
        const fromIdx = Number(sourceRow.getAttribute(rowAttr) ?? "0");
        let targetIdx = fromIdx;

        sourceRow.classList.add("mr-builder-row--dragging");
        try {
          handle.setPointerCapture(downEv.pointerId);
        } catch {
          // Ignore if pointer capture is unsupported
        }

        const clearDragOverClasses = (): void => {
          containerEl
            .querySelectorAll<HTMLElement>(".mr-builder-row--dragover")
            .forEach((el) => el.classList.remove("mr-builder-row--dragover"));
        };

        const onPointerMove = (moveEv: PointerEvent): void => {
          moveEv.preventDefault();
          const hitEl = document.elementFromPoint(moveEv.clientX, moveEv.clientY);
          const overRow = hitEl?.closest<HTMLElement>(`[${rowAttr}]`);
          clearDragOverClasses();
          if (overRow && containerEl.contains(overRow)) {
            overRow.classList.add("mr-builder-row--dragover");
            targetIdx = Number(overRow.getAttribute(rowAttr) ?? String(fromIdx));
          }
        };

        const onPointerEnd = (endEv: PointerEvent): void => {
          handle.removeEventListener("pointermove", onPointerMove);
          handle.removeEventListener("pointerup", onPointerEnd);
          handle.removeEventListener("pointercancel", onPointerEnd);
          try {
            handle.releasePointerCapture(endEv.pointerId);
          } catch {
            // Ignore
          }
          sourceRow.classList.remove("mr-builder-row--dragging");
          clearDragOverClasses();
          if (targetIdx !== fromIdx) {
            onReorder(fromIdx, targetIdx);
          }
        };

        handle.addEventListener("pointermove", onPointerMove);
        handle.addEventListener("pointerup", onPointerEnd);
        handle.addEventListener("pointercancel", onPointerEnd);
      });
    });
  };

  const renderBuilderLists = (): void => {
    if (ingListEl) {
      ingListEl.innerHTML = ingDrafts
        .map(
          (row, idx) => `
          <div class="mr-builder-row mr-builder-row--ing" draggable="true" data-ing-idx="${idx}">
            <div class="mr-builder-row__bar">
              <div class="mr-builder-row__head">
                <span class="mr-builder-row__handle" title="Drag to reorder row" aria-hidden="true">⋮⋮</span>
                <span class="mr-builder-row__badge">Row ${idx + 1}</span>
              </div>
              <div class="mr-builder-row__tools">
                <button class="mr-builder-row__icon-btn" type="button" title="Move row up" aria-label="Move Row ${idx + 1} up" data-move-ing-up="${idx}" ${
                  idx === 0 ? "disabled" : ""
                }>↑ Up</button>
                <button class="mr-builder-row__icon-btn" type="button" title="Move row down" aria-label="Move Row ${idx + 1} down" data-move-ing-down="${idx}" ${
                  idx === ingDrafts.length - 1 ? "disabled" : ""
                }>↓ Down</button>
                <button class="mr-builder-row__icon-btn" type="button" title="Insert ingredient row below" aria-label="Insert row below Row ${idx + 1}" data-insert-ing="${idx}">+ Row Below</button>
                <button class="mr-builder-row__icon-btn mr-builder-row__icon-btn--danger" type="button" title="Remove row" aria-label="Remove Row ${idx + 1}" data-remove-ing="${idx}" ${
                  ingDrafts.length <= 1 ? "disabled" : ""
                }>✕ Remove</button>
              </div>
            </div>
            <div class="mr-builder-row__fields mr-builder-row__fields--ing">
              <input class="mr-input" aria-label="Row ${idx + 1} US Amount" placeholder="US (e.g. 1 cup)" value="${esc(row.amountText)}" data-ing-field="amountText" />
              <input class="mr-input" aria-label="Row ${idx + 1} Metric" placeholder="Metric (e.g. 200 g)" value="${esc(row.metricText)}" data-ing-field="metricText" />
              <input class="mr-input" aria-label="Row ${idx + 1} Ingredient" placeholder="Ingredient name" value="${esc(row.item)}" data-ing-field="item" />
            </div>
          </div>`,
        )
        .join("");

      ingListEl.querySelectorAll<HTMLInputElement>("[data-ing-field]").forEach((inp) => {
        inp.addEventListener("input", () => {
          const wrap = inp.closest<HTMLElement>("[data-ing-idx]");
          const idx = Number(wrap?.dataset.ingIdx ?? "0");
          const field = inp.dataset.ingField as keyof BuilderIngredientDraft;
          if (ingDrafts[idx] && field) {
            ingDrafts[idx][field] = inp.value;
            updateLivePreview();
          }
        });
      });

      ingListEl.querySelectorAll<HTMLButtonElement>("[data-move-ing-up]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.dataset.moveIngUp ?? "0");
          moveIngredientRow(idx, idx - 1);
        });
      });

      ingListEl.querySelectorAll<HTMLButtonElement>("[data-move-ing-down]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.dataset.moveIngDown ?? "0");
          moveIngredientRow(idx, idx + 1);
        });
      });

      ingListEl.querySelectorAll<HTMLButtonElement>("[data-insert-ing]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.dataset.insertIng ?? "0");
          ingDrafts.splice(idx + 1, 0, {
            amountText: "1/2 cup",
            metricText: "",
            item: "new ingredient",
          });
          // Expand any multi-row actions that span past this inserted row
          const insertedRow1Based = idx + 2;
          actDrafts.forEach((act) => {
            if (act.startRow >= insertedRow1Based) act.startRow += 1;
            if (act.endRow >= insertedRow1Based - 1) act.endRow += 1;
          });
          renderBuilderLists();
          updateLivePreview();
        });
      });

      ingListEl.querySelectorAll<HTMLButtonElement>("[data-remove-ing]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.dataset.removeIng ?? "0");
          if (ingDrafts.length > 1) {
            ingDrafts.splice(idx, 1);
            const maxR = ingDrafts.length;
            actDrafts.forEach((act) => {
              act.startRow = Math.min(maxR, Math.max(1, act.startRow));
              act.endRow = Math.min(maxR, Math.max(act.startRow, act.endRow));
            });
            renderBuilderLists();
            updateLivePreview();
          }
        });
      });

      // Drag and drop for ingredient rows
      ingListEl.querySelectorAll<HTMLElement>("[data-ing-idx]").forEach((rowEl) => {
        rowEl.addEventListener("dragstart", (e: DragEvent) => {
          if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
            e.preventDefault();
            return;
          }
          draggedIngIdx = Number(rowEl.dataset.ingIdx ?? "0");
          rowEl.classList.add("mr-builder-row--dragging");
        });
        rowEl.addEventListener("dragend", () => {
          draggedIngIdx = null;
          rowEl.classList.remove("mr-builder-row--dragging");
        });
        rowEl.addEventListener("dragover", (e: DragEvent) => {
          if (draggedIngIdx === null) return;
          e.preventDefault();
          rowEl.classList.add("mr-builder-row--dragover");
        });
        rowEl.addEventListener("dragleave", () => {
          rowEl.classList.remove("mr-builder-row--dragover");
        });
        rowEl.addEventListener("drop", (e: DragEvent) => {
          e.preventDefault();
          rowEl.classList.remove("mr-builder-row--dragover");
          const targetIdx = Number(rowEl.dataset.ingIdx ?? "0");
          if (draggedIngIdx !== null && draggedIngIdx !== targetIdx) {
            moveIngredientRow(draggedIngIdx, targetIdx);
          }
          draggedIngIdx = null;
        });
      });

      bindTouchPointerReorder(ingListEl, "data-ing-idx", (fromIdx, toIdx) => {
        moveIngredientRow(fromIdx, toIdx);
      });
    }

    if (actListEl) {
      actListEl.innerHTML = actDrafts
        .map(
          (act, idx) => `
          <div class="mr-builder-row mr-builder-row--act" draggable="true" data-act-idx="${idx}">
            <div class="mr-builder-row__bar">
              <div class="mr-builder-row__head">
                <span class="mr-builder-row__handle" title="Drag to reorder action step" aria-hidden="true">⋮⋮</span>
                <span class="mr-builder-row__badge">Step ${idx + 1} (Col ${act.columnIndex} · Rows ${act.startRow}–${act.endRow})</span>
              </div>
              <div class="mr-builder-row__tools">
                <button class="mr-builder-row__icon-btn" type="button" title="Move step one column left" aria-label="Move Step ${idx + 1} one column left" data-shift-col-left="${idx}" ${
                  act.columnIndex <= 1 ? "disabled" : ""
                }>← Col Left</button>
                <button class="mr-builder-row__icon-btn" type="button" title="Move step one column right" aria-label="Move Step ${idx + 1} one column right" data-shift-col-right="${idx}">Col Right →</button>
                <button class="mr-builder-row__icon-btn" type="button" title="Move step up in list" aria-label="Move Step ${idx + 1} up" data-move-act-up="${idx}" ${
                  idx === 0 ? "disabled" : ""
                }>↑ Up</button>
                <button class="mr-builder-row__icon-btn" type="button" title="Move step down in list" aria-label="Move Step ${idx + 1} down" data-move-act-down="${idx}" ${
                  idx === actDrafts.length - 1 ? "disabled" : ""
                }>↓ Down</button>
                <button class="mr-builder-row__icon-btn mr-builder-row__icon-btn--danger" type="button" title="Remove step" aria-label="Remove Step ${idx + 1}" data-remove-act="${idx}" ${
                  actDrafts.length <= 1 ? "disabled" : ""
                }>✕ Remove</button>
              </div>
            </div>
            <div class="mr-builder-row__fields mr-builder-row__fields--act">
              <label style="font-size: var(--text-xs); font-weight: 700;">
                Col #
                <input class="mr-input" type="number" min="1" max="12" value="${act.columnIndex}" data-act-field="columnIndex" />
              </label>
              <label style="font-size: var(--text-xs); font-weight: 700;">
                From Row
                <input class="mr-input" type="number" min="1" max="${ingDrafts.length}" value="${act.startRow}" data-act-field="startRow" />
              </label>
              <label style="font-size: var(--text-xs); font-weight: 700;">
                To Row
                <input class="mr-input" type="number" min="1" max="${ingDrafts.length}" value="${act.endRow}" data-act-field="endRow" />
              </label>
              <label style="font-size: var(--text-xs); font-weight: 700;">
                Action Verb
                <input class="mr-input" placeholder="e.g. melt, mix, fold in" value="${esc(act.verb)}" data-act-field="verb" />
              </label>
              <label style="font-size: var(--text-xs); font-weight: 700;">
                Temp / Time / Step Note
                <textarea class="mr-textarea" rows="2" style="min-height: 3.1rem; padding: 0.5rem 0.85rem;" placeholder="e.g. 350°F&#10;30–40 min" data-act-field="detail">${esc(act.detail)}</textarea>
              </label>
            </div>
          </div>`,
        )
        .join("");

      actListEl.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("[data-act-field]").forEach((inp) => {
        inp.addEventListener("input", () => {
          const wrap = inp.closest<HTMLElement>("[data-act-idx]");
          const idx = Number(wrap?.dataset.actIdx ?? "0");
          const field = inp.dataset.actField;
          const draft = actDrafts[idx];
          if (!draft || !field) return;
          if (field === "columnIndex" || field === "startRow" || field === "endRow") {
            draft[field] = Math.max(1, Number(inp.value) || 1);
          } else if (field === "verb" || field === "detail") {
            draft[field] = inp.value;
          }
          updateLivePreview();
        });
      });

      actListEl.querySelectorAll<HTMLButtonElement>("[data-shift-col-left]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.dataset.shiftColLeft ?? "0");
          const draft = actDrafts[idx];
          if (draft && draft.columnIndex > 1) {
            draft.columnIndex -= 1;
            renderBuilderLists();
            updateLivePreview();
          }
        });
      });

      actListEl.querySelectorAll<HTMLButtonElement>("[data-shift-col-right]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.dataset.shiftColRight ?? "0");
          const draft = actDrafts[idx];
          if (draft && draft.columnIndex < 12) {
            draft.columnIndex += 1;
            renderBuilderLists();
            updateLivePreview();
          }
        });
      });

      actListEl.querySelectorAll<HTMLButtonElement>("[data-move-act-up]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.dataset.moveActUp ?? "0");
          moveArrayItem(actDrafts, idx, idx - 1);
          renderBuilderLists();
          updateLivePreview();
        });
      });

      actListEl.querySelectorAll<HTMLButtonElement>("[data-move-act-down]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.dataset.moveActDown ?? "0");
          moveArrayItem(actDrafts, idx, idx + 1);
          renderBuilderLists();
          updateLivePreview();
        });
      });

      actListEl.querySelectorAll<HTMLButtonElement>("[data-remove-act]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.dataset.removeAct ?? "0");
          if (actDrafts.length > 1) {
            actDrafts.splice(idx, 1);
            renderBuilderLists();
            updateLivePreview();
          }
        });
      });

      // Drag and drop for action step rows
      actListEl.querySelectorAll<HTMLElement>("[data-act-idx]").forEach((rowEl) => {
        rowEl.addEventListener("dragstart", (e: DragEvent) => {
          if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
            e.preventDefault();
            return;
          }
          draggedActIdx = Number(rowEl.dataset.actIdx ?? "0");
          rowEl.classList.add("mr-builder-row--dragging");
        });
        rowEl.addEventListener("dragend", () => {
          draggedActIdx = null;
          rowEl.classList.remove("mr-builder-row--dragging");
        });
        rowEl.addEventListener("dragover", (e: DragEvent) => {
          if (draggedActIdx === null) return;
          e.preventDefault();
          rowEl.classList.add("mr-builder-row--dragover");
        });
        rowEl.addEventListener("dragleave", () => {
          rowEl.classList.remove("mr-builder-row--dragover");
        });
        rowEl.addEventListener("drop", (e: DragEvent) => {
          e.preventDefault();
          rowEl.classList.remove("mr-builder-row--dragover");
          const targetIdx = Number(rowEl.dataset.actIdx ?? "0");
          if (draggedActIdx !== null && draggedActIdx !== targetIdx) {
            moveArrayItem(actDrafts, draggedActIdx, targetIdx);
            renderBuilderLists();
            updateLivePreview();
          }
          draggedActIdx = null;
        });
      });

      bindTouchPointerReorder(actListEl, "data-act-idx", (fromIdx, toIdx) => {
        moveArrayItem(actDrafts, fromIdx, toIdx);
        renderBuilderLists();
        updateLivePreview();
      });
    }
  };

  renderBuilderLists();
  updateLivePreview();

  // Website URL Importer controls
  const urlInput = document.getElementById("url-import-input") as HTMLInputElement | null;
  const urlStatus = document.getElementById("url-import-status");
  const urlFetchBtn = document.getElementById("url-fetch-builder-btn") as HTMLButtonElement | null;
  const urlSaveBtn = document.getElementById("url-direct-save-btn") as HTMLButtonElement | null;

  const populateBuilderFromRecipe = (r: RecipeItem): void => {
    if (titleInput) titleInput.value = r.title;
    if (slugInput) slugInput.value = r.slug;
    const cookEl = document.getElementById("b-cook") as HTMLInputElement | null;
    if (cookEl) cookEl.value = r.cookName;
    const catEl = document.getElementById("b-cat") as HTMLSelectElement | null;
    if (catEl) catEl.value = r.category;
    const diffEl = document.getElementById("b-diff") as HTMLSelectElement | null;
    if (diffEl) diffEl.value = r.difficulty;
    const servEl = document.getElementById("b-servings") as HTMLInputElement | null;
    if (servEl) servEl.value = r.servings;
    const prepEl = document.getElementById("b-prep") as HTMLInputElement | null;
    if (prepEl) prepEl.value = String(r.prepMinutes);
    const cookMinEl = document.getElementById("b-cook-min") as HTMLInputElement | null;
    if (cookMinEl) cookMinEl.value = String(r.cookMinutes);
    const imgEl = document.getElementById("b-image") as HTMLInputElement | null;
    if (imgEl) imgEl.value = r.heroImageUrl;
    const subEl = document.getElementById("b-subtitle") as HTMLTextAreaElement | null;
    if (subEl) subEl.value = r.subtitle;
    const highEl = document.getElementById("b-highlights") as HTMLTextAreaElement | null;
    if (highEl) highEl.value = r.highlights.join("\n");
    const beforeEl = document.getElementById("b-before") as HTMLTextAreaElement | null;
    if (beforeEl) beforeEl.value = r.beforeYouStart;
    if (bannersEl) bannersEl.value = r.flowTable.prepBanners.join("\n");
    if (finishBannersEl) finishBannersEl.value = (r.flowTable.finishBanners ?? []).join("\n");
    if (tradIngredientsEl) {
      tradIngredientsEl.value = (r.traditionalRecipe?.ingredients ?? []).join("\n");
    }
    if (tradInstructionsEl) {
      tradInstructionsEl.value = (r.traditionalRecipe?.instructions ?? []).join("\n");
    }
    activeTraditionalSourceUrl = r.traditionalRecipe?.sourceUrl;

    ingDrafts.length = 0;
    for (const ing of r.flowTable.ingredients) {
      ingDrafts.push({
        amountText: ing.amountText,
        metricText: ing.metricText ?? "",
        item: ing.item,
      });
    }

    actDrafts.length = 0;
    for (const act of r.flowTable.actions) {
      actDrafts.push({
        columnIndex: act.columnIndex + 1,
        startRow: act.startRow + 1,
        endRow: act.endRow + 1,
        verb: act.verb,
        detail: act.detail ?? "",
      });
    }

    renderBuilderLists();
    updateLivePreview();
  };

  const runUrlImport = async (autoSave: boolean): Promise<void> => {
    const rawUrl = (urlInput?.value ?? "").trim();
    if (!rawUrl) {
      if (urlStatus) {
        urlStatus.className = "mr-form-note mr-form-note--err";
        urlStatus.textContent = "Please paste a recipe website URL first.";
      }
      urlInput?.focus();
      return;
    }
    if (urlStatus) {
      urlStatus.className = "mr-form-note";
      urlStatus.textContent = "Fetching recipe page & converting to flow table…";
    }
    if (urlFetchBtn) urlFetchBtn.disabled = true;
    if (urlSaveBtn) urlSaveBtn.disabled = true;

    const res = await importRecipeFromWebsiteUrl(rawUrl, autoSave);
    if (urlFetchBtn) urlFetchBtn.disabled = false;
    if (urlSaveBtn) urlSaveBtn.disabled = false;

    if (urlStatus) {
      urlStatus.className = `mr-form-note ${res.ok ? "mr-form-note--ok" : "mr-form-note--err"}`;
      urlStatus.textContent = res.message;
    }

    if (res.ok && res.recipe) {
      populateBuilderFromRecipe(res.recipe);
      showToast(res.message);
      if (autoSave) {
        await refreshManagedList();
      }
    }
  };

  urlFetchBtn?.addEventListener("click", () => {
    void runUrlImport(false);
  });

  urlSaveBtn?.addEventListener("click", () => {
    void runUrlImport(true);
  });

  // If arrived via 1-Click Bookmarklet (?import=https://...), auto-import & redirect to the finished recipe!
  if (pendingImportUrl && urlInput) {
    urlInput.value = pendingImportUrl;
    void (async () => {
      showToast("Importing recipe from bookmarklet…");
      const res = await importRecipeFromWebsiteUrl(pendingImportUrl, true);
      if (res.ok && res.recipe) {
        window.location.href = `/recipe.html?slug=${encodeURIComponent(res.recipe.slug)}`;
      } else if (urlStatus) {
        urlStatus.className = "mr-form-note mr-form-note--err";
        urlStatus.textContent = res.message;
      }
    })();
  }

  bannersEl?.addEventListener("input", updateLivePreview);
  finishBannersEl?.addEventListener("input", updateLivePreview);

  document.getElementById("add-ing-row-btn")?.addEventListener("click", () => {
    ingDrafts.push({ amountText: "1/2 cup", metricText: "60 g", item: "new ingredient" });
    renderBuilderLists();
    updateLivePreview();
  });

  document.getElementById("add-act-row-btn")?.addEventListener("click", () => {
    const nextCol = Math.max(1, ...actDrafts.map((a) => a.columnIndex)) + 1;
    actDrafts.push({
      columnIndex: nextCol,
      startRow: 1,
      endRow: ingDrafts.length,
      verb: "mix",
      detail: "",
    });
    renderBuilderLists();
    updateLivePreview();
  });

  document.getElementById("sort-act-cols-btn")?.addEventListener("click", () => {
    actDrafts.sort((a, b) => a.columnIndex - b.columnIndex || a.startRow - b.startRow);
    // Normalize column numbers to contiguous 1..N without gaps
    const uniqueCols = Array.from(new Set(actDrafts.map((a) => a.columnIndex))).sort(
      (a, b) => a - b,
    );
    actDrafts.forEach((act) => {
      act.columnIndex = uniqueCols.indexOf(act.columnIndex) + 1;
    });
    renderBuilderLists();
    updateLivePreview();
    showToast("Sorted action steps left-to-right by Column & Row.");
  });

  // Refresh Managed Recipe List
  const refreshManagedList = async (): Promise<void> => {
    const listEl = document.getElementById("admin-recipe-list");
    if (!listEl) return;
    const { recipes, customSlugs } = await fetchAllRecipes();
    const customSet = new Set(customSlugs);

    listEl.innerHTML = recipes
      .map((r) => {
        const isCustom = customSet.has(r.slug);
        return `
          <div class="mr-admin-list__item">
            <div>
              <strong>${esc(r.title)}</strong>
              <span class="mr-pill ${isCustom ? "mr-pill--sage" : "mr-pill--peach"}" style="margin-left: 0.5rem;">
                ${isCustom ? "Saved in KV" : "Built-in"}
              </span>
              <p style="font-size: var(--text-xs); color: var(--color-text-secondary); margin-top: 0.25rem;">
                Slug: <code>${esc(r.slug)}</code> · ${r.flowTable.ingredients.length} rows · ${r.flowTable.columnCount} columns
              </p>
            </div>
            <div style="display: flex; flex-wrap: wrap; gap: 0.5rem;">
              <button class="mr-btn mr-btn--primary mr-btn--sm" type="button" data-edit-slug="${esc(r.slug)}">Edit in Builder</button>
              <button class="mr-btn mr-btn--ink mr-btn--sm" type="button" data-ai-opt-slug="${esc(r.slug)}">✨ AI Optimize</button>
              <a class="mr-btn mr-btn--soft mr-btn--sm" href="/recipe.html?slug=${encodeURIComponent(r.slug)}">Open Page</a>
              ${
                isCustom
                  ? `<button class="mr-btn mr-btn--outline mr-btn--sm" type="button" data-del-slug="${esc(r.slug)}">Delete</button>`
                  : ""
              }
            </div>
          </div>
        `;
      })
      .join("");

    listEl.querySelectorAll<HTMLButtonElement>("[data-edit-slug]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const slug = btn.dataset.editSlug;
        const targetRecipe = recipes.find((r) => r.slug === slug);
        if (!targetRecipe) return;
        populateBuilderFromRecipe(targetRecipe);
        const firstTab = document.getElementById("st-single") as HTMLButtonElement | null;
        firstTab?.click();
        window.scrollTo({ top: 0, behavior: "smooth" });
        showToast(`Loaded "${targetRecipe.title}" into the Visual Builder for editing.`);
      });
    });

    listEl.querySelectorAll<HTMLButtonElement>("[data-ai-opt-slug]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const slug = btn.dataset.aiOptSlug;
        const targetRecipe = recipes.find((r) => r.slug === slug);
        if (!targetRecipe) return;
        btn.disabled = true;
        btn.textContent = "✨ Optimizing…";
        const res = await optimizeRecipeWithAi(targetRecipe, true);
        btn.disabled = false;
        btn.textContent = "✨ AI Optimize";
        showToast(res.message);
        if (res.ok) {
          await refreshManagedList();
        }
      });
    });

    listEl.querySelectorAll<HTMLButtonElement>("[data-del-slug]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const slug = btn.dataset.delSlug;
        if (!slug) return;
        const res = await deleteCustomRecipe(slug);
        showToast(res.message);
        await refreshManagedList();
      });
    });
  };

  await refreshManagedList();

  // If arrived via ?edit=<slug> from a recipe detail page, load that recipe directly into the Visual Builder!
  const editSlugParam = getQueryParam("edit");
  if (editSlugParam) {
    const { recipes } = await fetchAllRecipes();
    const targetRecipe = recipes.find((r) => r.slug === editSlugParam);
    if (targetRecipe) {
      populateBuilderFromRecipe(targetRecipe);
      showToast(`Editing "${targetRecipe.title}" — make your changes and click Save.`);
    }
  }

  const collectCurrentBuilderRecipe = (): RecipeItem => {
    const catVal = ((document.getElementById("b-cat") as HTMLSelectElement)?.value ??
      "baking") as RecipeCategory;
    const catLabels: Record<RecipeCategory, string> = {
      baking: "Baking & Desserts",
      mains: "Mains & Pasta",
      soups: "Soups & Stews",
      sides: "Sides & Breads",
    };
    const diffVal = ((document.getElementById("b-diff") as HTMLSelectElement)?.value ??
      "easy") as RecipeDifficulty;
    const prepMins = Number((document.getElementById("b-prep") as HTMLInputElement)?.value ?? "15");
    const cookMins = Number((document.getElementById("b-cook-min") as HTMLInputElement)?.value ?? "30");

    const highlightsRaw =
      (document.getElementById("b-highlights") as HTMLTextAreaElement)?.value ?? "";
    const highlightsList = highlightsRaw
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    const beforeYouStartVal = (
      (document.getElementById("b-before") as HTMLTextAreaElement)?.value ?? ""
    ).trim();

    return {
      slug: (slugInput?.value ?? "custom-recipe").trim() || "custom-recipe",
      title: (titleInput?.value ?? "Mom's Custom Recipe").trim() || "Mom's Custom Recipe",
      subtitle: (
        (document.getElementById("b-subtitle") as HTMLTextAreaElement)?.value ?? ""
      ).trim(),
      category: catVal,
      categoryLabel: catLabels[catVal],
      difficulty: diffVal,
      difficultyLabel: `${diffVal.charAt(0).toUpperCase() + diffVal.slice(1)} · ${prepMins + cookMins}m`,
      tone: catVal === "baking" || catVal === "sides" ? "peach" : "sage",
      prepMinutes: prepMins,
      cookMinutes: cookMins,
      totalTimeLabel: `${prepMins + cookMins}m total`,
      servings: (
        (document.getElementById("b-servings") as HTMLInputElement)?.value ?? "8 servings"
      ).trim(),
      rating: 5.0,
      reviewCount: 1,
      timesCooked: 1,
      cookName: (
        (document.getElementById("b-cook") as HTMLInputElement)?.value ?? "Mom (Marion)"
      ).trim(),
      cookRole: "Family Kitchen Contributor",
      cookAvatarUrl:
        "https://images.pexels.com/photos/1181742/pexels-photo-1181742.jpeg?auto=compress&cs=tinysrgb&w=160&h=160&fit=crop",
      heroImageUrl:
        ((document.getElementById("b-image") as HTMLInputElement)?.value ?? "").trim() ||
        "/images/recipe-placeholder.jpg",
      heroImageAlt: (titleInput?.value ?? "Family dish").trim(),
      handwrittenTag: "Added in Kitchen Studio!",
      highlights:
        highlightsList.length > 0
          ? highlightsList
          : ["Formatted in Mom's horizontal ingredient-to-action flow table"],
      beforeYouStart:
        beforeYouStartVal ||
        "Read across the flow table columns from left to right before turning on the oven.",
      flowTable: buildCurrentMatrix(),
      traditionalRecipe: (() => {
        const tradIngs = (tradIngredientsEl?.value ?? "")
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean);
        const tradSteps = (tradInstructionsEl?.value ?? "")
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean);
        if (tradIngs.length === 0 && tradSteps.length === 0) return undefined;
        return {
          sourceUrl: activeTraditionalSourceUrl,
          ingredients: tradIngs,
          instructions: tradSteps,
        };
      })(),
      stepNotes: [],
      reviews: [],
    };
  };

  // Builder "✨ AI Clean & Organize Layout" button & Daily Free-Tier Usage Meter
  const builderAiBtn = document.getElementById("builder-ai-optimize-btn") as HTMLButtonElement | null;
  const builderAiHint = document.getElementById("builder-ai-hint") as HTMLInputElement | null;
  const builderAiUsageBar = document.getElementById("builder-ai-usage-bar");

  // Recipe Photo Scanner controls
  const photoDropzone = document.getElementById("photo-dropzone");
  const photoInput = document.getElementById("photo-import-input") as HTMLInputElement | null;
  const photoPreviewWrap = document.getElementById("photo-preview-wrap");
  const photoPreviewImg = document.getElementById("photo-preview-img") as HTMLImageElement | null;
  const photoPreviewName = document.getElementById("photo-preview-name");
  const photoPreviewInfo = document.getElementById("photo-preview-info");
  const photoClearBtn = document.getElementById("photo-clear-btn") as HTMLButtonElement | null;
  const photoHintInput = document.getElementById("photo-import-hint") as HTMLInputElement | null;
  const photoScanBuilderBtn = document.getElementById("photo-scan-builder-btn") as HTMLButtonElement | null;
  const photoScanSaveBtn = document.getElementById("photo-scan-save-btn") as HTMLButtonElement | null;
  const photoStatusEl = document.getElementById("photo-import-status");

  let selectedPhotoDataUrl: string | null = null;
  let aiQuotaBlocked = false;
  let isScanningPhoto = false;

  const syncPhotoScanButtons = (): void => {
    const disabled = !selectedPhotoDataUrl || aiQuotaBlocked || isScanningPhoto;
    if (photoScanBuilderBtn) {
      photoScanBuilderBtn.disabled = disabled;
      if (aiQuotaBlocked) {
        photoScanBuilderBtn.textContent = "🛑 Daily Free Limit Reached";
      } else if (!isScanningPhoto) {
        photoScanBuilderBtn.textContent = "📷 Read Photo into Visual Builder";
      }
    }
    if (photoScanSaveBtn) {
      photoScanSaveBtn.disabled = disabled;
      if (aiQuotaBlocked) {
        photoScanSaveBtn.textContent = "🛑 Daily Free Limit Reached";
      } else if (!isScanningPhoto) {
        photoScanSaveBtn.textContent = "✨ Scan Photo & Save";
      }
    }
  };

  const prepareRecipePhotoDataUrl = (
    file: File,
  ): Promise<{ dataUrl: string; width: number; height: number; kb: number }> => {
    return new Promise((resolve, reject) => {
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 1600;
          let targetW = img.naturalWidth || img.width;
          let targetH = img.naturalHeight || img.height;
          if (targetW > maxDim || targetH > maxDim) {
            if (targetW >= targetH) {
              targetH = Math.max(1, Math.round((targetH / targetW) * maxDim));
              targetW = maxDim;
            } else {
              targetW = Math.max(1, Math.round((targetW / targetH) * maxDim));
              targetH = maxDim;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            reject(new Error("Browser canvas is unavailable."));
            return;
          }
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, targetW, targetH);
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
          const approxKb = Math.round((dataUrl.length * 3) / 4 / 1024);
          resolve({ dataUrl, width: targetW, height: targetH, kb: approxKb });
        } catch (err) {
          reject(err);
        } finally {
          URL.revokeObjectURL(objectUrl);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error("Could not decode that image file. Please try a JPG, PNG, or WebP photo."));
      };
      img.src = objectUrl;
    });
  };

  const loadPhotoFile = async (file: File): Promise<void> => {
    if (!file.type.startsWith("image/")) {
      if (photoStatusEl) {
        photoStatusEl.className = "mr-form-note mr-form-note--err";
        photoStatusEl.textContent = "Please choose an image file (JPG, PNG, or WebP).";
      }
      return;
    }
    if (photoStatusEl) {
      photoStatusEl.className = "mr-form-note";
      photoStatusEl.textContent = "Preparing photo for AI vision…";
    }
    try {
      const prepared = await prepareRecipePhotoDataUrl(file);
      selectedPhotoDataUrl = prepared.dataUrl;
      if (photoPreviewImg) photoPreviewImg.src = prepared.dataUrl;
      if (photoPreviewName) photoPreviewName.textContent = file.name || "Pasted recipe photo";
      if (photoPreviewInfo) {
        photoPreviewInfo.textContent = `${prepared.width}×${prepared.height}px · ~${prepared.kb} KB JPEG ready for AI`;
      }
      if (photoPreviewWrap) photoPreviewWrap.hidden = false;
      if (photoDropzone) photoDropzone.hidden = true;
      if (photoStatusEl) {
        photoStatusEl.className = "mr-form-note mr-form-note--ok";
        photoStatusEl.textContent = "Photo ready! Click a button below to read it into a flow table.";
      }
      syncPhotoScanButtons();
    } catch (err) {
      selectedPhotoDataUrl = null;
      if (photoStatusEl) {
        photoStatusEl.className = "mr-form-note mr-form-note--err";
        photoStatusEl.textContent =
          err instanceof Error ? err.message : "Could not read that image file.";
      }
      syncPhotoScanButtons();
    }
  };

  const clearSelectedPhoto = (): void => {
    selectedPhotoDataUrl = null;
    if (photoInput) photoInput.value = "";
    if (photoPreviewImg) photoPreviewImg.removeAttribute("src");
    if (photoPreviewWrap) photoPreviewWrap.hidden = true;
    if (photoDropzone) photoDropzone.hidden = false;
    if (photoStatusEl) {
      photoStatusEl.className = "mr-form-note";
      photoStatusEl.textContent = "";
    }
    syncPhotoScanButtons();
  };

  photoInput?.addEventListener("change", () => {
    const file = photoInput.files?.[0];
    if (file) {
      void loadPhotoFile(file);
    }
  });

  photoClearBtn?.addEventListener("click", clearSelectedPhoto);

  if (photoDropzone) {
    photoDropzone.addEventListener("dragover", (e: DragEvent) => {
      e.preventDefault();
      photoDropzone.classList.add("is-dragover");
    });
    photoDropzone.addEventListener("dragleave", () => {
      photoDropzone.classList.remove("is-dragover");
    });
    photoDropzone.addEventListener("drop", (e: DragEvent) => {
      e.preventDefault();
      photoDropzone.classList.remove("is-dragover");
      const file = e.dataTransfer?.files?.[0];
      if (file) {
        void loadPhotoFile(file);
      }
    });
  }

  document.addEventListener("paste", (e: ClipboardEvent) => {
    const singlePanel = document.getElementById("sp-single");
    if (!singlePanel || singlePanel.hidden) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          void loadPhotoFile(file);
          showToast("Pasted recipe screenshot — ready to scan with AI!");
          break;
        }
      }
    }
  });

  const paintAiUsage = (usage: AiUsageInfo | null): void => {
    if (!usage) return;
    const pct = Math.min(100, Math.round((usage.usedNeurons / usage.hardStopLimit) * 100));
    const isBlocked = usage.status === "blocked";
    const isWarn = usage.status === "warning";
    aiQuotaBlocked = isBlocked;

    if (builderAiUsageBar) {
      const bg = isBlocked ? "#fdecea" : isWarn ? "#fff4db" : "rgba(255,255,255,0.75)";
      const border = isBlocked ? "#c0392b" : isWarn ? "#d69e2e" : "var(--color-border-subtle)";
      const textCol = isBlocked ? "#8f1d14" : isWarn ? "#7a5200" : "var(--color-text-secondary)";
      const headline = isBlocked
        ? `🛑 Daily free AI hard stop reached (${usage.usedNeurons.toLocaleString()} / ${usage.hardStopLimit.toLocaleString()} Neurons; free cap is 10,000) — blocked to prevent charges. Resets at midnight UTC.`
        : isWarn
          ? `⚠️ Approaching daily free AI limit: ~${usage.estimatedRecipesLeft} recipe${usage.estimatedRecipesLeft === 1 ? "" : "s"} left today (${usage.usedNeurons.toLocaleString()} / ${usage.hardStopLimit.toLocaleString()} Neurons before automatic hard stop).`
          : `Free AI Quota Today: ~${usage.usedNeurons.toLocaleString()} / ${usage.hardStopLimit.toLocaleString()} Neurons (${pct}%) · ~${usage.estimatedRecipesLeft} recipes left before hard stop`;

      builderAiUsageBar.innerHTML = `
        <div style="padding: 0.45rem 0.7rem; border-radius: 8px; background-color: ${bg}; border: 1px solid ${border}; color: ${textCol}; font-weight: ${isBlocked || isWarn ? "700" : "600"};">
          ${esc(headline)}
        </div>
      `;
    }

    if (builderAiBtn) {
      builderAiBtn.disabled = isBlocked;
      builderAiBtn.textContent = isBlocked
        ? "🛑 Daily Free Limit Reached"
        : "✨ AI Clean & Organize Layout";
    }

    document.querySelectorAll<HTMLButtonElement>("[data-ai-opt-slug]").forEach((btn) => {
      btn.disabled = isBlocked;
      if (isBlocked) {
        btn.textContent = "🛑 Limit Reached";
      }
    });

    syncPhotoScanButtons();
  };

  const runPhotoScan = async (autoSave: boolean): Promise<void> => {
    if (!selectedPhotoDataUrl || isScanningPhoto) return;
    isScanningPhoto = true;
    syncPhotoScanButtons();
    if (photoScanBuilderBtn && !autoSave) {
      photoScanBuilderBtn.textContent = "📷 Reading recipe photo…";
    }
    if (photoScanSaveBtn && autoSave) {
      photoScanSaveBtn.textContent = "✨ Scanning & saving…";
    }
    if (photoStatusEl) {
      photoStatusEl.className = "mr-form-note";
      photoStatusEl.textContent =
        "AI Vision is reading your recipe photo and building the flow table…";
    }
    showToast("Reading recipe photo with Cloudflare Workers AI…");

    const res = await importRecipeFromImage(
      selectedPhotoDataUrl,
      autoSave,
      photoHintInput?.value,
    );

    isScanningPhoto = false;
    if (res.usage) {
      paintAiUsage(res.usage);
    } else {
      syncPhotoScanButtons();
    }

    if (photoStatusEl) {
      photoStatusEl.className = `mr-form-note ${res.ok ? "mr-form-note--ok" : "mr-form-note--err"}`;
      photoStatusEl.textContent = res.message;
    }

    showToast(res.message);

    if (res.ok && res.recipe) {
      populateBuilderFromRecipe(res.recipe);
      if (autoSave) {
        await refreshManagedList();
      }
    }
  };

  photoScanBuilderBtn?.addEventListener("click", () => {
    void runPhotoScan(false);
  });

  photoScanSaveBtn?.addEventListener("click", () => {
    void runPhotoScan(true);
  });

  void fetchAiUsageStatus().then(paintAiUsage);

  builderAiBtn?.addEventListener("click", async () => {
    builderAiBtn.disabled = true;
    builderAiBtn.textContent = "✨ Organizing with AI…";
    showToast("AI is reviewing your ingredients and reorganizing the flow table…");
    const draft = collectCurrentBuilderRecipe();
    const res = await optimizeRecipeWithAi(draft, false, builderAiHint?.value);
    if (res.usage) {
      paintAiUsage(res.usage);
    } else {
      builderAiBtn.disabled = false;
      builderAiBtn.textContent = "✨ AI Clean & Organize Layout";
    }
    showToast(res.message);
    if (res.ok && res.recipe) {
      populateBuilderFromRecipe(res.recipe);
    }
  });

  // Save Single Visual Recipe
  const singleForm = document.getElementById("single-recipe-form") as HTMLFormElement | null;
  const singleStatus = document.getElementById("single-save-status");
  singleForm?.addEventListener("submit", async (e: SubmitEvent) => {
    e.preventDefault();
    const newRecipe = collectCurrentBuilderRecipe();

    const res = await saveSingleRecipe(newRecipe);
    if (singleStatus) {
      singleStatus.className = `mr-form-note ${res.ok ? "mr-form-note--ok" : "mr-form-note--err"}`;
      singleStatus.textContent = res.message;
    }
    if (res.ok) {
      showToast(res.message);
      await refreshManagedList();
    }
  });

  // Bulk JSON Controls
  const bulkTextarea = document.getElementById("bulk-json-textarea") as HTMLTextAreaElement | null;
  const bulkStatus = document.getElementById("bulk-import-status");

  document.getElementById("bulk-load-sample-btn")?.addEventListener("click", () => {
    if (bulkTextarea) bulkTextarea.value = SAMPLE_BULK_JSON;
    showToast("Loaded sample Snickerdoodle flow-table JSON.");
  });

  const fileInput = document.getElementById("bulk-file-input") as HTMLInputElement | null;
  fileInput?.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    if (!file || !bulkTextarea) return;
    const text = await file.text();
    bulkTextarea.value = text;
    showToast(`Loaded "${file.name}" into JSON editor.`);
  });

  document.getElementById("bulk-export-all-btn")?.addEventListener("click", async () => {
    const { recipes } = await fetchAllRecipes();
    const blob = new Blob([JSON.stringify(recipes, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "moms-recipes-flow-tables.json";
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${recipes.length} recipes as JSON.`);
  });

  document.getElementById("bulk-import-btn")?.addEventListener("click", async () => {
    if (!bulkTextarea) return;
    const res = await bulkImportRecipes(bulkTextarea.value);
    if (bulkStatus) {
      bulkStatus.className = `mr-form-note ${res.ok ? "mr-form-note--ok" : "mr-form-note--err"}`;
      bulkStatus.textContent = res.message;
    }
    if (res.ok) {
      showToast(res.message);
      await refreshManagedList();
    }
  });
}
