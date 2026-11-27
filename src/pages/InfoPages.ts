import {
  bindAccordions,
  renderCookCard,
  renderFaqAccordion,
} from "../components/RecipeCard.js";
import {
  mountRecipeFlowCard,
  renderRecipeFlowCard,
} from "../components/RecipeFlowTable.js";
import { ContactInquirySchema } from "../schemas/recipeSchema.js";
import { submitContactInquiry } from "../services/apiClient.js";
import type { SiteConfig } from "../types/recipe.js";
import { esc } from "../utils/sanitize.js";

export function renderAboutPage(config: SiteConfig): string {
  const cooksHtml = config.cooks.map((c) => renderCookCard(c)).join("");
  return `
    <section class="mr-phead" aria-labelledby="pg-title">
      <div class="mr-container">
        <div class="mr-phead__inner">
          <ol class="mr-crumbs">
            <li><a href="/index.html">Home</a></li>
            <li aria-current="page">Our Kitchen</li>
          </ol>
          <h1 id="pg-title">We write recipes the way we <span class="mr-hl">a</span>ctually cook</h1>
          <p class="mr-phead__lede">
            Mom started redrawing our family index cards into horizontal flow tables after too many holiday bakes where someone missed an ingredient buried in paragraph three.
          </p>
        </div>
      </div>
    </section>

    <section class="mr-container" aria-label="Kitchen figures">
      <dl class="mr-figures">
        <div class="mr-figures__item mr-figures__item--peach"><dt>heirloom recipes converted to flow tables</dt><dd>97+</dd></div>
        <div class="mr-figures__item mr-figures__item--sage"><dt>family cooks contributing notes</dt><dd>4</dd></div>
        <div class="mr-figures__item"><dt>generations of handwritten index cards</dt><dd>3</dd></div>
        <div class="mr-figures__item mr-figures__item--peach"><dt>forgotten baking soda incidents since 2006</dt><dd>0</dd></div>
      </dl>
    </section>

    <section class="mr-section" aria-labelledby="val-title">
      <div class="mr-container">
        <div class="mr-shead mr-shead--center">
          <p class="mr-note">Our kitchen rules</p>
          <h2 id="val-title">Three promises on every recipe card</h2>
        </div>
        <ol class="mr-values">
          <li class="mr-value mr-value--peach">
            <span class="mr-value__n mr-hand">01</span>
            <h3>Instructions right beside the ingredients</h3>
            <p>Every ingredient row connects directly to its action cell on the right so your eyes never jump up and down the page.</p>
          </li>
          <li class="mr-value mr-value--sage">
            <span class="mr-value__n mr-hand">02</span>
            <h3>Cups, spoons, and grams together</h3>
            <p>Whether you scoop with Mom's measuring cups or weigh on Dad's kitchen scale, both measurements sit on the same line.</p>
          </li>
          <li class="mr-value mr-value--peach">
            <span class="mr-value__n mr-hand">03</span>
            <h3>Tested in real family kitchens</h3>
            <p>Every pan size, oven temp, and bake window comes straight from our well-worn kitchen binder.</p>
          </li>
        </ol>
      </div>
    </section>

    <section class="mr-section mr-section--soft" id="cooks" aria-labelledby="cooks-title">
      <div class="mr-container">
        <div class="mr-shead__row">
          <div class="mr-shead">
            <p class="mr-note">The people behind the stove</p>
            <h2 id="cooks-title">Our family cooks</h2>
          </div>
          <a class="mr-btn mr-btn--ink" href="/contact.html">Share a Family Recipe</a>
        </div>
        <ul class="mr-mentors">${cooksHtml}</ul>
      </div>
    </section>
  `;
}

export function renderSubmitGuidePage(config: SiteConfig): string {
  const brownie = config.recipes[0]!;
  const pancake = config.recipes[1]!;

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
          <p class="mr-note">Pattern 1: One-Bowl Sequential Cascade</p>
          <h2 id="demo-1-title">Mom's 8×8-inch Espresso Brownies</h2>
          <p>Notice how "melt" acts only on Row 1 (butter), the first "mix" spans Rows 1–4, the second "mix" folds in Row 5 (eggs), and "fold in" &amp; "bake" span all 9 rows.</p>
        </div>
        ${renderRecipeFlowCard(brownie.flowTable, brownie.title, "guide-brownie-flow")}
      </div>
    </section>

    <section class="mr-section mr-section--tight" aria-labelledby="demo-2-title">
      <div class="mr-container">
        <div class="mr-shead">
          <p class="mr-note">Pattern 2: Parallel Wet &amp; Dry Bowls</p>
          <h2 id="demo-2-title">Dad's Crispy-Edge Buttermilk Pancakes</h2>
          <p>When a recipe uses two bowls before combining, Column 1 handles the dry ingredients (Rows 1–4) while Column 2 whisks the wet ingredients (Rows 5–7), and Column 3 brings all 7 rows together.</p>
        </div>
        ${renderRecipeFlowCard(pancake.flowTable, pancake.title, "guide-pancake-flow")}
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

export function mountSubmitGuidePage(config: SiteConfig): void {
  const brownie = config.recipes[0];
  const pancake = config.recipes[1];
  if (brownie) mountRecipeFlowCard(brownie.flowTable, "guide-brownie-flow");
  if (pancake) mountRecipeFlowCard(pancake.flowTable, "guide-pancake-flow");
  bindAccordions();
}

export function renderContactPage(config: SiteConfig): string {
  return `
    <section class="mr-phead" aria-labelledby="pg-title">
      <div class="mr-container">
        <div class="mr-phead__inner">
          <ol class="mr-crumbs">
            <li><a href="/index.html">Home</a></li>
            <li aria-current="page">Contact</li>
          </ol>
          <h1 id="pg-title">Send Mom a <span class="mr-hl">r</span>ecipe or note</h1>
          <p class="mr-phead__lede">
            Want one of your family index cards converted into a green-bordered flow table, or have a question about a step? Send a message below.
          </p>
        </div>
      </div>
    </section>

    <section class="mr-section mr-section--tight" aria-labelledby="form-title">
      <div class="mr-container mr-contact">
        <form class="mr-contact__form" id="contact-form" novalidate>
          <h2 id="form-title">Send a message to the kitchen</h2>
          <div class="mr-contact__row">
            <div class="mr-field" id="wrap-name">
              <label class="mr-field__label" for="c-name">Your name</label>
              <input class="mr-input" id="c-name" name="name" autocomplete="name" aria-describedby="err-name" required />
              <p class="mr-field__err" id="err-name" role="alert"></p>
            </div>
            <div class="mr-field" id="wrap-email">
              <label class="mr-field__label" for="c-email">Email address</label>
              <input class="mr-input" id="c-email" name="email" type="email" autocomplete="email" aria-describedby="err-email" required />
              <p class="mr-field__err" id="err-email" role="alert"></p>
            </div>
          </div>
          <fieldset class="mr-field">
            <legend class="mr-field__label">What is this about?</legend>
            <div class="mr-chips" id="contact-topics">
              <button class="mr-chip" type="button" aria-pressed="true" data-topic="Convert a recipe to a flow table">Convert a recipe to a flow table</button>
              <button class="mr-chip" type="button" aria-pressed="false" data-topic="Question about a step">Question about a step</button>
              <button class="mr-chip" type="button" aria-pressed="false" data-topic="Sunday bake-along">Sunday bake-along</button>
              <button class="mr-chip" type="button" aria-pressed="false" data-topic="Something else">Something else</button>
            </div>
            <input type="hidden" id="c-topic" name="topic" value="Convert a recipe to a flow table" />
          </fieldset>
          <div class="mr-field" id="wrap-msg">
            <label class="mr-field__label" for="c-msg">Recipe ingredients / instructions or question</label>
            <textarea class="mr-textarea" id="c-msg" name="message" aria-describedby="err-msg" required minlength="10"></textarea>
            <p class="mr-field__err" id="err-msg" role="alert"></p>
          </div>
          <button class="mr-btn mr-btn--primary" type="submit">Send to Mom's Kitchen</button>
          <p class="mr-form-note" id="contact-status" role="status" aria-live="polite"></p>
        </form>

        <aside class="mr-info" aria-label="Kitchen details">
          <div class="mr-info__card mr-info__card--peach">
            <p class="mr-note">Mom's Kitchen Binder</p>
            <p style="margin-top: 0.5rem;">Include both your ingredient measurements and the order you mix them so we can line up the vertical action columns.</p>
          </div>
          <div class="mr-info__card mr-info__card--sage">
            <p class="mr-note">Direct Email</p>
            <p style="margin-top: 0.5rem;"><a href="mailto:hello@momsrecipebox.org"><strong>hello@momsrecipebox.org</strong></a></p>
            <p style="font-size: var(--text-sm); margin-top: 0.35rem;">We usually reply after dinner within one day.</p>
          </div>
          <div class="mr-info__card mr-info__card--ink">
            <p style="font-family: var(--font-heading); font-weight: 700; font-size: var(--text-lg);">See the Brownie Example</p>
            <p style="font-size: var(--text-sm); color: #cbcad1;">Check how the 9-row espresso brownie table is structured.</p>
            <a class="mr-btn mr-btn--primary mr-btn--sm" href="/recipe.html?slug=espresso-fudge-brownies">View Brownie Table</a>
          </div>
        </aside>
      </div>
    </section>

    <section class="mr-section mr-section--soft" aria-labelledby="faq-title">
      <div class="mr-container">
        <div class="mr-shead">
          <p class="mr-note">Quick answers</p>
          <h2 id="faq-title">Frequently Asked Questions</h2>
        </div>
        ${renderFaqAccordion(config.faqs, "contact-faq")}
      </div>
    </section>
  `;
}

export function mountContactPage(): void {
  bindAccordions();
  const form = document.getElementById("contact-form") as HTMLFormElement | null;
  if (!form) return;

  const topicInput = document.getElementById("c-topic") as HTMLInputElement | null;
  const topicBtns = Array.from(
    document.querySelectorAll<HTMLButtonElement>("#contact-topics [data-topic]"),
  );
  topicBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      topicBtns.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      if (topicInput && btn.dataset.topic) {
        topicInput.value = btn.dataset.topic;
      }
    });
  });

  const setFieldError = (
    inputId: string,
    wrapId: string,
    errId: string,
    msg: string,
  ): void => {
    const input = document.getElementById(inputId);
    const wrap = document.getElementById(wrapId);
    const err = document.getElementById(errId);
    wrap?.classList.toggle("mr-field--invalid", Boolean(msg));
    input?.setAttribute("aria-invalid", msg ? "true" : "false");
    if (err) err.textContent = msg;
  };

  form.addEventListener("submit", async (e: SubmitEvent) => {
    e.preventDefault();
    const nameEl = document.getElementById("c-name") as HTMLInputElement;
    const emailEl = document.getElementById("c-email") as HTMLInputElement;
    const msgEl = document.getElementById("c-msg") as HTMLTextAreaElement;
    const statusEl = document.getElementById("contact-status");

    const raw = {
      name: nameEl?.value ?? "",
      email: emailEl?.value ?? "",
      topic: topicInput?.value ?? "Convert a recipe to a flow table",
      message: msgEl?.value ?? "",
    };

    const parsed = ContactInquirySchema.safeParse(raw);
    setFieldError("c-name", "wrap-name", "err-name", "");
    setFieldError("c-email", "wrap-email", "err-email", "");
    setFieldError("c-msg", "wrap-msg", "err-msg", "");

    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === "name") setFieldError("c-name", "wrap-name", "err-name", issue.message);
        if (field === "email") setFieldError("c-email", "wrap-email", "err-email", issue.message);
        if (field === "message") setFieldError("c-msg", "wrap-msg", "err-msg", issue.message);
      }
      if (statusEl) {
        statusEl.className = "mr-form-note mr-form-note--err";
        statusEl.textContent = "Please check the highlighted fields.";
      }
      return;
    }

    const res = await submitContactInquiry(parsed.data);
    if (statusEl) {
      statusEl.className = `mr-form-note ${res.ok ? "mr-form-note--ok" : "mr-form-note--err"}`;
      statusEl.textContent = res.message;
    }
    if (res.ok) {
      form.reset();
    }
  });
}

export function renderLegalPage(kind: "privacy" | "terms"): string {
  const isPrivacy = kind === "privacy";
  const title = isPrivacy ? "Privacy Policy" : "Terms of Use";
  const body = isPrivacy
    ? "Mom's Recipes stores your saved recipe bookmarks locally in your browser (localStorage) and only collects your name and email when you explicitly submit a recipe card or subscribe to Friday recipe notes."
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
