import "./scss/styles.scss";
import { mountFooter } from "./components/Footer.js";
import { mountHeader } from "./components/Header.js";
import { SITE_CONFIG } from "./configs/siteConfig.js";
import { mountHomePage, renderHomePage } from "./pages/HomePage.js";
import {
  mountContactPage,
  mountSubmitGuidePage,
  renderAboutPage,
  renderContactPage,
  renderLegalPage,
  renderNotFoundPage,
  renderSubmitGuidePage,
} from "./pages/InfoPages.js";
import {
  mountRecipeDetailPage,
  renderRecipeDetailPage,
} from "./pages/RecipeDetailPage.js";
import { mountRecipesPage, renderRecipesPage } from "./pages/RecipesPage.js";
import { detectRoute } from "./utils/routing.js";

function bootstrapApp(): void {
  const route = detectRoute();
  mountHeader(SITE_CONFIG, route);
  mountFooter(SITE_CONFIG);

  const mainEl = document.getElementById("page-content");
  if (!mainEl) return;

  switch (route) {
    case "home":
      mainEl.innerHTML = renderHomePage(SITE_CONFIG);
      mountHomePage(SITE_CONFIG);
      break;
    case "recipes":
      mainEl.innerHTML = renderRecipesPage(SITE_CONFIG);
      mountRecipesPage();
      break;
    case "recipe":
      mainEl.innerHTML = renderRecipeDetailPage(SITE_CONFIG);
      mountRecipeDetailPage(SITE_CONFIG);
      break;
    case "about":
      mainEl.innerHTML = renderAboutPage(SITE_CONFIG);
      break;
    case "submit":
      mainEl.innerHTML = renderSubmitGuidePage(SITE_CONFIG);
      mountSubmitGuidePage(SITE_CONFIG);
      break;
    case "contact":
      mainEl.innerHTML = renderContactPage(SITE_CONFIG);
      mountContactPage();
      break;
    case "privacy":
      mainEl.innerHTML = renderLegalPage("privacy");
      break;
    case "terms":
      mainEl.innerHTML = renderLegalPage("terms");
      break;
    case "404":
    default:
      mainEl.innerHTML = renderNotFoundPage();
      break;
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootstrapApp);
} else {
  bootstrapApp();
}
