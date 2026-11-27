import { SITE_CONFIG } from "../../src/configs/siteConfig.js";
import {
  BulkRecipesImportSchema,
  RecipeItemSchema,
} from "../../src/schemas/recipeSchema.js";
import type { RecipeItem } from "../../src/types/recipe.js";
import { requireAdminSession } from "../_lib/auth.js";
import { getTenantsKv, putJsonKv } from "../_lib/storage.js";
import type { Env } from "../_lib/types.js";

const CUSTOM_RECIPES_KV_KEY = "recipes:custom:v1";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export async function loadCustomRecipesFromKv(
  env: Env,
): Promise<readonly RecipeItem[]> {
  const kv = getTenantsKv(env);
  if (!kv) return [];
  try {
    const raw = await kv.get(CUSTOM_RECIPES_KV_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: RecipeItem[] = [];
    for (const item of parsed) {
      const check = RecipeItemSchema.safeParse(item);
      if (check.success) {
        valid.push(check.data);
      }
    }
    return valid;
  } catch {
    return [];
  }
}

export async function loadAllMergedRecipes(
  env: Env,
): Promise<readonly RecipeItem[]> {
  const custom = await loadCustomRecipesFromKv(env);
  if (custom.length === 0) {
    return SITE_CONFIG.recipes;
  }
  const bySlug = new Map<string, RecipeItem>();
  for (const r of custom) {
    bySlug.set(r.slug, r);
  }
  for (const seed of SITE_CONFIG.recipes) {
    if (!bySlug.has(seed.slug)) {
      bySlug.set(seed.slug, seed);
    }
  }
  return Array.from(bySlug.values());
}

export async function handleGetRecipes(env: Env): Promise<Response> {
  const custom = await loadCustomRecipesFromKv(env);
  const all = await loadAllMergedRecipes(env);
  return jsonResponse({
    ok: true,
    recipes: all,
    customCount: custom.length,
    customSlugs: custom.map((r) => r.slug),
  });
}

export async function handleUpsertSingleRecipe(
  request: Request,
  env: Env,
): Promise<Response> {
  const session = await requireAdminSession(request, env);
  if (!session) {
    return jsonResponse(
      { ok: false, message: "Unauthorized — please sign in to Mom's Recipe Studio." },
      401,
    );
  }

  try {
    const raw: unknown = await request.json();
    const parsed = RecipeItemSchema.safeParse(raw);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      const pathLabel = firstIssue?.path.join(".") || "recipe";
      return jsonResponse(
        {
          ok: false,
          message: `${pathLabel}: ${firstIssue?.message ?? "Invalid recipe format."}`,
        },
        400,
      );
    }

    const newRecipe: RecipeItem = parsed.data;
    const existing = await loadCustomRecipesFromKv(env);
    const updated = [
      newRecipe,
      ...existing.filter((r) => r.slug !== newRecipe.slug),
    ];

    const kv = getTenantsKv(env);
    await putJsonKv(kv, CUSTOM_RECIPES_KV_KEY, updated);

    return jsonResponse({
      ok: true,
      recipe: newRecipe,
      totalCustom: updated.length,
      message: `Saved "${newRecipe.title}" (${newRecipe.flowTable.ingredients.length} rows, ${newRecipe.flowTable.columnCount} step columns)!`,
    });
  } catch {
    return jsonResponse({ ok: false, message: "Invalid JSON body." }, 400);
  }
}

export async function handleBulkImportRecipes(
  request: Request,
  env: Env,
): Promise<Response> {
  const session = await requireAdminSession(request, env);
  if (!session) {
    return jsonResponse(
      { ok: false, message: "Unauthorized — please sign in first." },
      401,
    );
  }

  try {
    const raw: unknown = await request.json();
    const parsed = BulkRecipesImportSchema.safeParse(raw);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      const pathLabel = firstIssue?.path.join(".") || "json";
      return jsonResponse(
        {
          ok: false,
          message: `Validation error at ${pathLabel}: ${firstIssue?.message ?? "Invalid recipe JSON."}`,
        },
        400,
      );
    }

    const incomingList: readonly RecipeItem[] = Array.isArray(parsed.data)
      ? parsed.data
      : "recipes" in parsed.data
        ? parsed.data.recipes
        : [parsed.data];

    const existing = await loadCustomRecipesFromKv(env);
    const mergedMap = new Map<string, RecipeItem>();
    for (const r of incomingList) {
      mergedMap.set(r.slug, r);
    }
    for (const r of existing) {
      if (!mergedMap.has(r.slug)) {
        mergedMap.set(r.slug, r);
      }
    }

    const updated = Array.from(mergedMap.values());
    const kv = getTenantsKv(env);
    await putJsonKv(kv, CUSTOM_RECIPES_KV_KEY, updated);

    return jsonResponse({
      ok: true,
      importedCount: incomingList.length,
      totalCustom: updated.length,
      message: `Successfully imported ${incomingList.length} flow-table recipe${
        incomingList.length === 1 ? "" : "s"
      }!`,
    });
  } catch {
    return jsonResponse(
      { ok: false, message: "Could not parse JSON. Check for trailing commas or quotes." },
      400,
    );
  }
}

export async function handleDeleteRecipe(
  request: Request,
  env: Env,
): Promise<Response> {
  const session = await requireAdminSession(request, env);
  if (!session) {
    return jsonResponse({ ok: false, message: "Unauthorized." }, 401);
  }
  const url = new URL(request.url);
  const slug = url.searchParams.get("slug");
  if (!slug) {
    return jsonResponse({ ok: false, message: "Missing slug parameter." }, 400);
  }
  const existing = await loadCustomRecipesFromKv(env);
  const filtered = existing.filter((r) => r.slug !== slug);
  const kv = getTenantsKv(env);
  await putJsonKv(kv, CUSTOM_RECIPES_KV_KEY, filtered);
  return jsonResponse({
    ok: true,
    message: `Removed "${slug}" from custom KV recipes.`,
  });
}
