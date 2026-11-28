import "./scss/styles.scss";
import { mountFooter } from "./components/Footer.js";
import { mountHeader } from "./components/Header.js";
import { SITE_CONFIG } from "./configs/siteConfig.js";
import { mountAdminPage, renderAdminPageShell } from "./pages/AdminPage.js";
import { mountHomePage, renderHomePage } from "./pages/HomePage.js";
import {
  mountSubmitGuidePage,
  renderLegalPage,
  renderNotFoundPage,
  renderSubmitGuidePage,
} from "./pages/InfoPages.js";
import {
  mountRecipeDetailPage,
  renderRecipeDetailPage,
} from "./pages/RecipeDetailPage.js";
import { mountRecipesPage, renderRecipesPage } from "./pages/RecipesPage.js";
import { fetchAllRecipes } from "./services/apiClient.js";
import type { SiteConfig } from "./types/recipe.js";
import { detectRoute } from "./utils/routing.js";

function renderRouteWithConfig(
  route: ReturnType<typeof detectRoute>,
  config: SiteConfig,
): void {
  const mainEl = document.getElementById("page-content");
  if (!mainEl) return;

  switch (route) {
    case "home":
      mainEl.innerHTML = renderHomePage(config);
      mountHomePage(config);
      break;
    case "recipes":
      mainEl.innerHTML = renderRecipesPage(config);
      mountRecipesPage();
      break;
    case "recipe":
      mainEl.innerHTML = renderRecipeDetailPage(config);
      mountRecipeDetailPage(config);
      break;
    case "submit":
      mainEl.innerHTML = renderSubmitGuidePage(config);
      mountSubmitGuidePage();
      break;
    case "admin":
      mainEl.innerHTML = renderAdminPageShell();
      void mountAdminPage();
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

async function bootstrapApp(): Promise<void> {
  const route = detectRoute();
  mountHeader(SITE_CONFIG, route);
  mountFooter(SITE_CONFIG);

  if (route === "home" || route === "recipes" || route === "recipe") {
    const { recipes } = await fetchAllRecipes();
    const mergedConfig: SiteConfig = {
      ...SITE_CONFIG,
      recipes,
    };
    renderRouteWithConfig(route, mergedConfig);
    return;
  }

  renderRouteWithConfig(route, SITE_CONFIG);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => {
    void bootstrapApp();
  });
} else {
  void bootstrapApp();
}
