import { SITE_CONFIG } from "../../src/configs/siteConfig.js";
import {
  parseAndNormalizeBulkRecipes,
  RecipeItemSchema,
} from "../../src/schemas/recipeSchema.js";
import type { RecipeItem } from "../../src/types/recipe.js";
import { requireAdminSession } from "../_lib/auth.js";
import { getTenantsKv, putJsonKv } from "../_lib/storage.js";
import type { Env } from "../_lib/types.js";

const CUSTOM_RECIPES_KV_KEY = "recipes:custom:v1";
const OLD_BROWNIE_PLACEHOLDER_FRAGMENT = "pexels.com/photos/45202/brownie";
const NEW_PLACEHOLDER_URL = "/images/recipe-placeholder.jpg";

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
    let needsMigrationWrite = false;
    for (const item of parsed) {
      const check = RecipeItemSchema.safeParse(item);
      if (check.success) {
        const recipe = check.data;
        if (
          !recipe.heroImageUrl ||
          recipe.heroImageUrl.includes(OLD_BROWNIE_PLACEHOLDER_FRAGMENT)
        ) {
          valid.push({
            ...recipe,
            heroImageUrl: NEW_PLACEHOLDER_URL,
          });
          needsMigrationWrite = true;
        } else {
          valid.push(recipe);
        }
      }
    }
    if (needsMigrationWrite) {
      await putJsonKv(kv, CUSTOM_RECIPES_KV_KEY, valid);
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
    const normalized = parseAndNormalizeBulkRecipes(raw);
    if (!normalized.ok) {
      return jsonResponse(
        {
          ok: false,
          message: normalized.error,
        },
        400,
      );
    }

    const newRecipe: RecipeItem = normalized.recipes[0]!;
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
    const normalized = parseAndNormalizeBulkRecipes(raw);
    if (!normalized.ok) {
      return jsonResponse(
        {
          ok: false,
          message: normalized.error,
        },
        400,
      );
    }

    const incomingList: readonly RecipeItem[] = normalized.recipes;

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
