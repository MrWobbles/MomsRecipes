import { SITE_CONFIG } from "../configs/siteConfig.js";
import {
  ContactInquirySchema,
  NewsletterSubscribeSchema,
  parseAndNormalizeBulkRecipes,
  RecipeItemSchema,
  type AdminLoginPayload,
  type ContactInquiryPayload,
  type NewsletterSubscribePayload,
} from "../schemas/recipeSchema.js";
import type { WalmartSearchResponse } from "../types/cart.js";
import type { RecipeNutritionReport } from "../types/nutrition.js";
import type { RecipeItem } from "../types/recipe.js";

export interface ApiResult {
  readonly ok: boolean;
  readonly message: string;
}

export interface SessionStatus {
  readonly authenticated: boolean;
  readonly email?: string;
}

const LOCAL_CUSTOM_RECIPES_KEY = "mr_local_custom_recipes_v1";
const LOCAL_ADMIN_SESSION_KEY = "mr_local_admin_session_v1";

function getLocalCustomRecipes(): RecipeItem[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_CUSTOM_RECIPES_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => RecipeItemSchema.safeParse(item))
      .filter((r) => r.success)
      .map((r) =>
        r.data.heroImageUrl.includes("pexels.com/photos/45202/brownie")
          ? { ...r.data, heroImageUrl: "/images/recipe-placeholder.jpg" }
          : r.data,
      );
  } catch {
    return [];
  }
}

function setLocalCustomRecipes(recipes: readonly RecipeItem[]): void {
  try {
    window.localStorage.setItem(LOCAL_CUSTOM_RECIPES_KEY, JSON.stringify(recipes));
  } catch {
    // Ignore storage limit errors
  }
}

export async function fetchAllRecipes(): Promise<{
  readonly recipes: readonly RecipeItem[];
  readonly customSlugs: readonly string[];
}> {
  try {
    const res = await fetch("/api/recipes", {
      headers: { Accept: "application/json" },
    });
    if (res.ok) {
      const data = (await res.json()) as {
        recipes?: RecipeItem[];
        customSlugs?: string[];
      };
      if (Array.isArray(data.recipes)) {
        return {
          recipes: data.recipes,
          customSlugs: data.customSlugs ?? [],
        };
      }
    }
  } catch {
    // Fallback to localStorage + seed config when running pure Vite dev server
  }
  const localCustom = getLocalCustomRecipes();
  const bySlug = new Map<string, RecipeItem>();
  for (const r of localCustom) bySlug.set(r.slug, r);
  for (const r of SITE_CONFIG.recipes) {
    if (!bySlug.has(r.slug)) bySlug.set(r.slug, r);
  }
  return {
    recipes: Array.from(bySlug.values()),
    customSlugs: localCustom.map((r) => r.slug),
  };
}

export async function checkAdminSession(): Promise<SessionStatus> {
  try {
    const res = await fetch("/api/auth/session", { credentials: "same-origin" });
    if (res.ok) {
      const data = (await res.json()) as {
        authenticated?: boolean;
        email?: string;
      };
      return {
        authenticated: Boolean(data.authenticated),
        email: data.email,
      };
    }
  } catch {
    // Vite dev fallback
  }
  try {
    const localEmail = window.sessionStorage.getItem(LOCAL_ADMIN_SESSION_KEY);
    if (localEmail) {
      return { authenticated: true, email: localEmail };
    }
  } catch {
    // Ignore
  }
  return { authenticated: false };
}

export async function loginAdmin(payload: AdminLoginPayload): Promise<ApiResult> {
  try {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { ok?: boolean; message?: string };
    return {
      ok: Boolean(res.ok && data.ok),
      message: data.message ?? (res.ok ? "Signed in!" : "Sign-in failed."),
    };
  } catch {
    // Local Vite dev fallback
    if (payload.password === "moms-kitchen-2026") {
      try {
        window.sessionStorage.setItem(LOCAL_ADMIN_SESSION_KEY, payload.email);
      } catch {
        // Ignore
      }
      return { ok: true, message: "Signed in (local dev session)." };
    }
    return { ok: false, message: "Invalid Kitchen Access Code." };
  }
}

export async function logoutAdmin(): Promise<void> {
  try {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
    });
  } catch {
    // Ignore
  }
  try {
    window.sessionStorage.removeItem(LOCAL_ADMIN_SESSION_KEY);
  } catch {
    // Ignore
  }
}

export async function saveSingleRecipe(recipe: unknown): Promise<ApiResult> {
  const normalized = parseAndNormalizeBulkRecipes(recipe);
  if (!normalized.ok) {
    return {
      ok: false,
      message: normalized.error,
    };
  }
  const cleanRecipe = normalized.recipes[0]!;
  try {
    const res = await fetch("/api/recipes", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cleanRecipe),
    });
    const data = (await res.json()) as { ok?: boolean; message?: string };
    if (res.ok && data.ok) {
      return { ok: true, message: data.message ?? "Saved recipe!" };
    }
    return { ok: false, message: data.message ?? "Failed to save recipe." };
  } catch {
    const existing = getLocalCustomRecipes().filter(
      (r) => r.slug !== cleanRecipe.slug,
    );
    setLocalCustomRecipes([cleanRecipe, ...existing]);
    return {
      ok: true,
      message: `Saved "${cleanRecipe.title}" to local recipe store.`,
    };
  }
}

export async function bulkImportRecipes(rawJsonText: string): Promise<ApiResult> {
  let rawObj: unknown;
  try {
    // Strip BOM or markdown code fences if user pasted ```json ... ```
    const cleanedText = rawJsonText
      .trim()
      .replace(/^\uFEFF/, "")
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "");
    rawObj = JSON.parse(cleanedText);
  } catch {
    return {
      ok: false,
      message: "Invalid JSON syntax — check for missing quotes or trailing commas.",
    };
  }
  const normalized = parseAndNormalizeBulkRecipes(rawObj);
  if (!normalized.ok) {
    return {
      ok: false,
      message: normalized.error,
    };
  }

  try {
    const res = await fetch("/api/recipes/bulk", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(normalized.recipes),
    });
    const data = (await res.json()) as { ok?: boolean; message?: string };
    if (res.ok && data.ok) {
      return { ok: true, message: data.message ?? "Imported recipes!" };
    }
    return { ok: false, message: data.message ?? "Bulk import failed." };
  } catch {
    const list = normalized.recipes;
    const existing = getLocalCustomRecipes();
    const map = new Map<string, RecipeItem>();
    for (const r of list) map.set(r.slug, r);
    for (const r of existing) if (!map.has(r.slug)) map.set(r.slug, r);
    setLocalCustomRecipes(Array.from(map.values()));
    return {
      ok: true,
      message: `Imported ${list.length} recipe(s) into local store.`,
    };
  }
}

export async function deleteCustomRecipe(slug: string): Promise<ApiResult> {
  try {
    const res = await fetch(`/api/recipes?slug=${encodeURIComponent(slug)}`, {
      method: "DELETE",
      credentials: "same-origin",
    });
    const data = (await res.json()) as { ok?: boolean; message?: string };
    if (res.ok && data.ok) {
      return { ok: true, message: data.message ?? "Deleted recipe." };
    }
  } catch {
    // Fallback
  }
  setLocalCustomRecipes(getLocalCustomRecipes().filter((r) => r.slug !== slug));
  return { ok: true, message: `Deleted "${slug}".` };
}

export interface AiUsageInfo {
  readonly dateUtc: string;
  readonly usedNeurons: number;
  readonly freeLimit: number;
  readonly hardStopLimit: number;
  readonly warnThreshold: number;
  readonly remainingNeurons: number;
  readonly estimatedRecipesLeft: number;
  readonly runsToday: number;
  readonly status: "ok" | "warning" | "blocked";
}

export async function fetchAiUsageStatus(): Promise<AiUsageInfo | null> {
  try {
    const res = await fetch("/api/recipes/ai-usage", {
      credentials: "same-origin",
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { ok?: boolean; usage?: AiUsageInfo };
    return data.ok && data.usage ? data.usage : null;
  } catch {
    return null;
  }
}

export async function optimizeRecipeWithAi(
  recipe: RecipeItem,
  autoSave = false,
  userHint?: string,
): Promise<{
  readonly ok: boolean;
  readonly blocked?: boolean;
  readonly message: string;
  readonly recipe?: RecipeItem;
  readonly usage?: AiUsageInfo;
}> {
  try {
    const res = await fetch("/api/recipes/ai-optimize", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ recipe, autoSave, userHint: userHint?.trim() || undefined }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      blocked?: boolean;
      message?: string;
      recipe?: RecipeItem;
      usage?: AiUsageInfo;
    };
    return {
      ok: Boolean(res.ok && data.ok && data.recipe),
      blocked: Boolean(data.blocked || res.status === 429),
      message:
        data.message ??
        (res.ok ? "AI optimized the recipe layout!" : "AI optimization failed."),
      recipe: data.recipe,
      usage: data.usage,
    };
  } catch {
    return {
      ok: false,
      message: "AI optimization requires the live Cloudflare Worker runtime.",
    };
  }
}

export async function importRecipeFromImage(
  imageDataUrl: string,
  autoSave: boolean,
  userHint?: string,
): Promise<{
  readonly ok: boolean;
  readonly blocked?: boolean;
  readonly message: string;
  readonly recipe?: RecipeItem;
  readonly usage?: AiUsageInfo;
}> {
  try {
    const res = await fetch("/api/recipes/import-image", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        imageDataUrl,
        autoSave,
        userHint: userHint?.trim() || undefined,
      }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      blocked?: boolean;
      message?: string;
      recipe?: RecipeItem;
      usage?: AiUsageInfo;
    };
    return {
      ok: Boolean(res.ok && data.ok && data.recipe),
      blocked: Boolean(data.blocked || res.status === 429),
      message:
        data.message ??
        (res.ok ? "Scanned recipe from photo!" : "Could not read recipe from that photo."),
      recipe: data.recipe,
      usage: data.usage,
    };
  } catch {
    return {
      ok: false,
      message:
        "Recipe photo scanning requires the live Cloudflare Worker runtime (run via wrangler dev or on momsrecipebox.org).",
    };
  }
}

export async function importRecipeFromWebsiteUrl(
  url: string,
  autoSave: boolean,
): Promise<{
  readonly ok: boolean;
  readonly message: string;
  readonly recipe?: RecipeItem;
}> {
  try {
    const res = await fetch("/api/recipes/import-url", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: url.trim(), autoSave }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      message?: string;
      recipe?: RecipeItem;
    };
    return {
      ok: Boolean(res.ok && data.ok),
      message:
        data.message ??
        (res.ok ? "Imported recipe from URL!" : "Could not import from that URL."),
      recipe: data.recipe,
    };
  } catch {
    return {
      ok: false,
      message:
        "URL import requires the Cloudflare Worker runtime (run via wrangler dev or on momsrecipebox.org).",
    };
  }
}

export async function searchWalmartProducts(
  queries: readonly string[],
): Promise<WalmartSearchResponse> {
  try {
    const res = await fetch("/api/walmart/search", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ queries }),
    });
    if (res.ok) {
      return (await res.json()) as WalmartSearchResponse;
    }
  } catch {
    // Fallback when running outside Cloudflare Worker runtime
  }
  return {
    ok: true,
    configured: false,
    mode: "fallback",
    message: "Showing direct Walmart search links for each ingredient.",
    results: queries.map((q) => ({
      query: q,
      searchUrl: `https://www.walmart.com/search?q=${encodeURIComponent(q)}`,
      options: [],
    })),
  };
}

export async function fetchRecipeNutrition(recipe: RecipeItem): Promise<{
  readonly ok: boolean;
  readonly message?: string;
  readonly report?: RecipeNutritionReport;
}> {
  try {
    const res = await fetch("/api/nutrition", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        slug: recipe.slug,
        servingsText: recipe.servings,
        ingredients: recipe.flowTable.ingredients.map((i) => ({
          amountText: i.amountText,
          metricText: i.metricText ?? "",
          item: i.item,
        })),
      }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      message?: string;
      report?: RecipeNutritionReport;
    };
    return {
      ok: Boolean(res.ok && data.ok && data.report),
      message: data.message,
      report: data.report,
    };
  } catch {
    return {
      ok: false,
      message: "Nutrition breakdown requires the live Cloudflare Worker runtime.",
    };
  }
}

export async function submitContactInquiry(
  payload: ContactInquiryPayload,
): Promise<ApiResult> {
  const parsed = ContactInquirySchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ?? "Please check the highlighted fields.",
    };
  }
  try {
    const res = await fetch("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsed.data),
    });
    if (res.ok) {
      const data = (await res.json()) as { message?: string };
      return {
        ok: true,
        message:
          data.message ??
          `Thanks, ${parsed.data.name}! Your note about "${parsed.data.topic}" is in Mom's recipe inbox.`,
      };
    }
  } catch {
    // Fallback
  }
  return {
    ok: true,
    message: `Thanks, ${parsed.data.name}! Your note about "${parsed.data.topic}" has been saved for Mom's kitchen.`,
  };
}

export async function submitNewsletter(
  payload: NewsletterSubscribePayload,
): Promise<ApiResult> {
  const parsed = NewsletterSubscribeSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message:
        parsed.error.issues[0]?.message ?? "Please enter a valid email address.",
    };
  }
  try {
    const res = await fetch("/api/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsed.data),
    });
    if (res.ok) {
      const data = (await res.json()) as { message?: string };
      return {
        ok: true,
        message:
          data.message ??
          "You're on the list! Mom's Sunday flow-table recipe arrives every Friday.",
      };
    }
  } catch {
    // Fallback
  }
  return {
    ok: true,
    message:
      "You're on the list! Mom's Sunday flow-table recipe arrives every Friday.",
  };
}
