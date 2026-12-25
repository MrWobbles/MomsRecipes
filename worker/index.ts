import { SITE_CONFIG } from "../src/configs/siteConfig.js";
import {
  handleAdminLogin,
  handleAdminLogout,
  handleAdminSessionCheck,
} from "../functions/_lib/auth.js";
import type { Env } from "../functions/_lib/types.js";
import {
  handleAiOptimizeRecipe,
  handleAiUsageStatus,
} from "../functions/api/aiOptimize.js";
import { handleImportRecipeFromImage } from "../functions/api/importImage.js";
import { handleImportRecipeFromUrl } from "../functions/api/importUrl.js";
import { handleRecipeNutrition } from "../functions/api/nutrition.js";
import { handleWalmartSearch } from "../functions/api/walmart.js";
import {
  handleBulkImportRecipes,
  handleDeleteRecipe,
  handleGetRecipes,
  handleUpsertSingleRecipe,
  loadAllMergedRecipes,
} from "../functions/api/recipes.js";

const STRICT_CSP =
  "default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: https:; connect-src 'self' https://cloudflareinsights.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'";

interface RouteSeoMeta {
  readonly title: string;
  readonly description: string;
  readonly canonicalPath: string;
}

async function resolveRouteSeo(url: URL, env: Env): Promise<RouteSeoMeta> {
  const path = url.pathname.toLowerCase();
  if (path.includes("admin")) {
    return {
      title: `Recipe Studio (Admin) — ${SITE_CONFIG.siteName}`,
      description: "Private kitchen studio to add single flow-table recipes or bulk import JSON.",
      canonicalPath: "/admin.html",
    };
  }
  if (path.includes("recipe") && !path.includes("recipes")) {
    const slug = url.searchParams.get("slug");
    const allRecipes = await loadAllMergedRecipes(env);
    const recipe =
      allRecipes.find((r) => r.slug === slug) ?? allRecipes[0];
    if (recipe) {
      return {
        title: `${recipe.title} (Flow-Table Recipe) — ${SITE_CONFIG.siteName}`,
        description: recipe.subtitle,
        canonicalPath: `/recipe.html?slug=${encodeURIComponent(recipe.slug)}`,
      };
    }
  }
  if (path.includes("recipes")) {
    return {
      title: `All Family Flow-Table Recipes — ${SITE_CONFIG.siteName}`,
      description:
        "Browse and search Mom's heirloom recipes in our step-by-step horizontal ingredient flow tables.",
      canonicalPath: "/recipes.html",
    };
  }
  if (path.includes("cart")) {
    return {
      title: `Walmart Grocery Cart Builder — ${SITE_CONFIG.siteName}`,
      description:
        "Pick the recipes you want to cook, review combined ingredients and Walmart prices, swap substitutions, and build your Walmart cart.",
      canonicalPath: "/cart.html",
    };
  }
  if (path.includes("submit")) {
    return {
      title: `Flow-Table Recipe Guide — ${SITE_CONFIG.siteName}`,
      description:
        "Learn how horizontal ingredient-to-action recipe flow tables work.",
      canonicalPath: "/submit.html",
    };
  }
  return {
    title: `${SITE_CONFIG.siteName} — Heirloom Family Recipes in Step-by-Step Flow Tables`,
    description: SITE_CONFIG.tagline,
    canonicalPath: "/",
  };
}

function applySecurityHeaders(response: Response, noStore = false): Response {
  const headers = new Headers(response.headers);
  headers.set("Content-Security-Policy", STRICT_CSP);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "camera=(self), microphone=(self), geolocation=()");
  if (noStore) {
    headers.set("Cache-Control", "no-store");
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function buildRobotsTxt(origin: string): Response {
  const body = [
    "User-agent: *",
    "Allow: /",
    "Disallow: /admin",
    "Disallow: /admin.html",
    "Disallow: /api/",
    "Disallow: /assets/admin-",
    `Sitemap: ${origin}/sitemap.xml`,
    "",
  ].join("\n");
  return new Response(body, {
    status: 200,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

async function buildSitemapXml(origin: string, env: Env): Promise<Response> {
  const staticPaths = [
    "/",
    "/recipes.html",
    "/submit.html",
    "/privacy.html",
    "/terms.html",
  ];
  const allRecipes = await loadAllMergedRecipes(env);
  const recipePaths = allRecipes.map(
    (r) => `/recipe.html?slug=${encodeURIComponent(r.slug)}`,
  );
  const urls = [...staticPaths, ...recipePaths]
    .map((p) => `  <url><loc>${origin}${p}</loc></url>`)
    .join("\n");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`;
  return new Response(xml, {
    status: 200,
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname === "/robots.txt") {
      return buildRobotsTxt(url.origin);
    }
    if (pathname === "/sitemap.xml") {
      return await buildSitemapXml(url.origin, env);
    }

    // Auth endpoints
    if (pathname === "/api/auth/login") {
      return applySecurityHeaders(await handleAdminLogin(request, env), true);
    }
    if (pathname === "/api/auth/logout") {
      return applySecurityHeaders(handleAdminLogout(request), true);
    }
    if (pathname === "/api/auth/session") {
      return applySecurityHeaders(
        await handleAdminSessionCheck(request, env),
        true,
      );
    }

    // Recipe endpoints
    if (pathname === "/api/recipes") {
      if (request.method === "GET") {
        return applySecurityHeaders(await handleGetRecipes(env), true);
      }
      if (request.method === "POST") {
        return applySecurityHeaders(
          await handleUpsertSingleRecipe(request, env),
          true,
        );
      }
      if (request.method === "DELETE") {
        return applySecurityHeaders(
          await handleDeleteRecipe(request, env),
          true,
        );
      }
    }
    if (pathname === "/api/recipes/bulk") {
      return applySecurityHeaders(
        await handleBulkImportRecipes(request, env),
        true,
      );
    }
    if (pathname === "/api/recipes/import-url") {
      return applySecurityHeaders(
        await handleImportRecipeFromUrl(request, env),
        true,
      );
    }
    if (pathname === "/api/recipes/import-image") {
      return applySecurityHeaders(
        await handleImportRecipeFromImage(request, env),
        true,
      );
    }
    if (pathname === "/api/recipes/ai-optimize") {
      return applySecurityHeaders(
        await handleAiOptimizeRecipe(request, env),
        true,
      );
    }
    if (pathname === "/api/recipes/ai-usage") {
      return applySecurityHeaders(
        await handleAiUsageStatus(request, env),
        true,
      );
    }
    if (pathname === "/api/nutrition") {
      return applySecurityHeaders(await handleRecipeNutrition(request, env), false);
    }
    if (pathname === "/api/walmart/search") {
      return applySecurityHeaders(await handleWalmartSearch(request, env), true);
    }

    const assetResponse = await env.ASSETS.fetch(request);
    const contentType = assetResponse.headers.get("Content-Type") ?? "";
    if (!contentType.includes("text/html")) {
      return applySecurityHeaders(assetResponse, pathname.startsWith("/admin"));
    }

    const seo = await resolveRouteSeo(url, env);
    const canonicalUrl = `${url.origin}${seo.canonicalPath}`;

    const rewriter = new HTMLRewriter()
      .on("title", {
        element(el) {
          el.setInnerContent(seo.title);
        },
      })
      .on('meta[name="description"]', {
        element(el) {
          el.setAttribute("content", seo.description);
        },
      })
      .on("head", {
        element(el) {
          el.append(
            `<link rel="canonical" href="${canonicalUrl}" /><meta property="og:title" content="${seo.title}" /><meta property="og:description" content="${seo.description}" /><meta property="og:url" content="${canonicalUrl}" /><meta name="twitter:card" content="summary_large_image" />`,
            { html: true },
          );
        },
      });

    const transformed = rewriter.transform(assetResponse);
    return applySecurityHeaders(transformed, pathname.startsWith("/admin"));
  },
};
