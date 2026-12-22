import type { SiteConfig } from "../types/recipe.js";
import { esc } from "../utils/sanitize.js";

export function renderFooter(config: SiteConfig): string {
  const year = new Date().getFullYear();
  return `
    <div class="mr-container">
      <div class="mr-footer__bottom" style="margin-top: 0; padding-top: 0; border-top: 0;">
        <p>&copy; ${year} ${esc(config.siteName)}. Family recipes in step-by-step flow tables.</p>
        <p><a href="/privacy.html">Privacy</a> · <a href="/terms.html">Terms</a> · <a href="/admin.html">Kitchen Studio (Admin)</a></p>
      </div>
    </div>
  `;
}

export function mountFooter(config: SiteConfig): void {
  const footerEl = document.getElementById("site-footer");
  if (!footerEl) return;
  footerEl.innerHTML = renderFooter(config);
}
