import { SITE_CONFIG } from "../src/configs/siteConfig.js";
import { requireAdminSession } from "../functions/_lib/auth.js";
import type { Env } from "../functions/_lib/types.js";
import {
  handleContactSubmission,
  handleNewsletterSubscription,
} from "../functions/api/inquiries.js";

const STRICT_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https://images.pexels.com; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'";

interface RouteSeoMeta {
  readonly title: string;
  readonly description: string;
  readonly canonicalPath: string;
}

function resolveRouteSeo(url: URL): RouteSeoMeta {
  const path = url.pathname.toLowerCase();
  if (path.includes("recipe") && !path.includes("recipes")) {
    const slug = url.searchParams.get("slug");
    const recipe =
      SITE_CONFIG.recipes.find((r) => r.slug === slug) ?? SITE_CONFIG.recipes[0]!;
    return {
      title: `${recipe.title} (Flow-Table Recipe) — ${SITE_CONFIG.siteName}`,
      description: recipe.subtitle,
      canonicalPath: `/recipe.html?slug=${encodeURIComponent(recipe.slug)}`,
    };
  }
  if (path.includes("recipes")) {
    return {
      title: `All Family Flow-Table Recipes — ${SITE_CONFIG.siteName}`,
      description:
        "Browse and search Mom's heirloom recipes in our step-by-step horizontal ingredient flow tables.",
      canonicalPath: "/recipes.html",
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
  if (path.includes("about")) {
    return {
      title: `About Mom's Kitchen — ${SITE_CONFIG.siteName}`,
      description: "Meet our family cooks and the story behind Mom's recipe box.",
      canonicalPath: "/about.html",
    };
  }
  if (path.includes("contact")) {
    return {
      title: `Contact & Share a Recipe — ${SITE_CONFIG.siteName}`,
      description: "Send Mom a family recipe card to convert into a flow table.",
      canonicalPath: "/contact.html",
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

function buildSitemapXml(origin: string): Response {
  const staticPaths = [
    "/",
    "/recipes.html",
    "/submit.html",
    "/about.html",
    "/contact.html",
    "/privacy.html",
    "/terms.html",
  ];
  const recipePaths = SITE_CONFIG.recipes.map(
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
      return buildSitemapXml(url.origin);
    }

    if (pathname.startsWith("/admin") || pathname.startsWith("/assets/admin-")) {
      const session = await requireAdminSession(request, env);
      if (!session) {
        return new Response("Unauthorized — valid admin JWT required.", {
          status: 401,
          headers: {
            "Cache-Control": "no-store",
            "Content-Type": "text/plain; charset=utf-8",
          },
        });
      }
    }

    if (pathname === "/api/contact") {
      return applySecurityHeaders(await handleContactSubmission(request, env), true);
    }
    if (pathname === "/api/subscribe") {
      return applySecurityHeaders(
        await handleNewsletterSubscription(request, env),
        true,
      );
    }
    if (pathname === "/api/recipes" && request.method === "GET") {
      return applySecurityHeaders(
        new Response(JSON.stringify({ ok: true, recipes: SITE_CONFIG.recipes }), {
          status: 200,
          headers: { "Content-Type": "application/json; charset=utf-8" },
        }),
      );
    }

    const assetResponse = await env.ASSETS.fetch(request);
    const contentType = assetResponse.headers.get("Content-Type") ?? "";
    if (!contentType.includes("text/html")) {
      return applySecurityHeaders(assetResponse);
    }

    const seo = resolveRouteSeo(url);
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
    return applySecurityHeaders(transformed);
  },
};
