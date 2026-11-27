import { submitNewsletter } from "../services/apiClient.js";
import type { SiteConfig } from "../types/recipe.js";
import { esc } from "../utils/sanitize.js";

export function renderFooter(config: SiteConfig): string {
  const year = new Date().getFullYear();
  return `
    <div class="mr-container">
      <div class="mr-footer__cta">
        <p class="mr-footer__big">Bake something wonderful<br /><span class="mr-footer__hl">this weekend.</span></p>
        <form class="mr-subscribe" id="footer-subscribe-form" novalidate>
          <label class="mr-footer__label" for="sub-email">Get one new flow-table family recipe every Friday</label>
          <div class="mr-subscribe__row">
            <input class="mr-subscribe__input" id="sub-email" type="email" name="email" placeholder="you@example.com" autocomplete="email" aria-describedby="sub-note" required />
            <button class="mr-btn mr-btn--primary" type="submit">Subscribe</button>
          </div>
          <p class="mr-form-note" id="sub-note" role="status" aria-live="polite"></p>
        </form>
      </div>

      <div class="mr-footer__grid">
        <div class="mr-footer__about">
          <a class="mr-brand mr-brand--light" href="/index.html" aria-label="${esc(config.siteName)} — home">
            <svg class="mr-brand__mark" viewBox="0 0 32 32" aria-hidden="true">
              <path d="M4 8.5c4-1.9 7.8-1.6 12 .9 4.2-2.5 8-2.8 12-.9v16c-4-1.9-7.8-1.6-12 .9-4.2-2.5-8-2.8-12-.9Z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" />
              <path d="M16 9.4v16" stroke="currentColor" stroke-width="2.4" />
              <circle cx="25" cy="6" r="3.2" fill="var(--color-surface-sage)" />
            </svg>
            <span class="mr-brand__word">${esc(config.siteName)}</span>
          </a>
          <p>Heirloom family dishes formatted in the horizontal ingredient-to-action flow table so you never lose your place mid-recipe.</p>
        </div>
        <div>
          <p class="mr-footer__heading">Recipe Box</p>
          <ul class="mr-footer__list">
            <li><a href="/recipes.html">All flow-table recipes</a></li>
            <li><a href="/recipe.html?slug=espresso-fudge-brownies">Mom's Espresso Brownies</a></li>
            <li><a href="/recipe.html?slug=sunday-buttermilk-pancakes">Dad's Buttermilk Pancakes</a></li>
            <li><a href="/submit.html">Interactive Flow-Table Builder</a></li>
          </ul>
        </div>
        <div>
          <p class="mr-footer__heading">Family Kitchen</p>
          <ul class="mr-footer__list">
            <li><a href="/about.html">Our story &amp; cooks</a></li>
            <li><a href="/index.html#how">How flow tables work</a></li>
            <li><a href="/contact.html">Share a recipe card</a></li>
            <li><a href="/privacy.html">Privacy Policy</a></li>
            <li><a href="/terms.html">Terms of Use</a></li>
          </ul>
        </div>
        <div>
          <p class="mr-footer__heading">Kitchen Table</p>
          <address class="mr-footer__address">
            Mom's Test Kitchen<br />
            18 Canal Street, Unit 4<br />
            <a href="mailto:hello@momsrecipebox.org">hello@momsrecipebox.org</a><br />
            <a href="tel:+15552345678">+1 (555) 234-5678</a>
          </address>
        </div>
      </div>

      <div class="mr-footer__bottom">
        <p>&copy; ${year} ${esc(config.siteName)}. Built with love &amp; green-bordered flow tables.</p>
        <p><a href="/privacy.html">Privacy</a> · <a href="/terms.html">Terms</a> · <a href="/admin.html">Kitchen Login</a></p>
      </div>
    </div>
  `;
}

export function mountFooter(config: SiteConfig): void {
  const footerEl = document.getElementById("site-footer");
  if (!footerEl) return;
  footerEl.innerHTML = renderFooter(config);

  const form = document.getElementById("footer-subscribe-form") as HTMLFormElement | null;
  const emailInput = document.getElementById("sub-email") as HTMLInputElement | null;
  const noteEl = document.getElementById("sub-note");
  if (!form || !emailInput || !noteEl) return;

  form.addEventListener("submit", async (e: SubmitEvent) => {
    e.preventDefault();
    const res = await submitNewsletter({ email: emailInput.value });
    noteEl.className = `mr-form-note ${res.ok ? "mr-form-note--ok" : "mr-form-note--err"}`;
    noteEl.textContent = res.message;
    emailInput.setAttribute("aria-invalid", res.ok ? "false" : "true");
    if (res.ok) {
      form.reset();
    } else {
      emailInput.focus();
    }
  });
}
