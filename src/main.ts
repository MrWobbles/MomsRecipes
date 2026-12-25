import "./scss/styles.scss";
import { mountFooter } from "./components/Footer.js";
import { mountHeader } from "./components/Header.js";
import {
  initSavedDisplayPreferences,
  mountRecipeQuickMenu,
} from "./components/RecipeQuickMenu.js";
import { SITE_CONFIG } from "./configs/siteConfig.js";
import { mountAdminPage, renderAdminPageShell } from "./pages/AdminPage.js";
import { mountCartPage, renderCartPage } from "./pages/CartPage.js";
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

const PLACEHOLDER_IMAGE_PATH = "/images/recipe-placeholder.jpg";
let globalImageFallbackBound = false;

function bindBrokenImageFallback(root: ParentNode = document): void {
  if (!globalImageFallbackBound) {
    globalImageFallbackBound = true;
    // Capture-phase error listener catches any <img> load failure anywhere in the DOM
    document.addEventListener(
      "error",
      (e: Event) => {
        const target = e.target;
        if (
          target instanceof HTMLImageElement &&
          !target.src.endsWith(PLACEHOLDER_IMAGE_PATH)
        ) {
          target.src = PLACEHOLDER_IMAGE_PATH;
        }
      },
      true,
    );
  }

  // Also check any already-rendered images that failed before listener attachment
  root.querySelectorAll<HTMLImageElement>("img").forEach((img) => {
    if (
      img.complete &&
      img.naturalWidth === 0 &&
      !img.src.endsWith(PLACEHOLDER_IMAGE_PATH)
    ) {
      img.src = PLACEHOLDER_IMAGE_PATH;
    }
  });
}

function renderRouteWithConfig(
  route: ReturnType<typeof detectRoute>,
  config: SiteConfig,
): void {
  const mainEl = document.getElementById("page-content");
  if (!mainEl) return;

  bindBrokenImageFallback();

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
    case "cart":
      mainEl.innerHTML = renderCartPage(config);
      mountCartPage(config);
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

  bindBrokenImageFallback(mainEl);
  mountRecipeQuickMenu(route);
}

async function bootstrapApp(): Promise<void> {
  initSavedDisplayPreferences();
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
