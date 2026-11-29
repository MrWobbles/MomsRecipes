import { RecipeItemSchema } from "../../src/schemas/recipeSchema.js";
import type {
  FlowActionCell,
  FlowIngredientRow,
  FlowTableMatrix,
  RecipeItem,
} from "../../src/types/recipe.js";
import { requireAdminSession } from "../_lib/auth.js";
import { getTenantsKv, putJsonKv } from "../_lib/storage.js";
import type { Env } from "../_lib/types.js";
import { loadCustomRecipesFromKv } from "./recipes.js";

const CUSTOM_RECIPES_KV_KEY = "recipes:custom:v1";

interface AiOptimizeRequestBody {
  readonly recipe?: RecipeItem;
  readonly autoSave?: boolean;
}

interface AiRawFlowResponse {
  readonly prepBanners?: unknown;
  readonly ingredients?: unknown;
  readonly actions?: unknown;
  readonly beforeYouStart?: unknown;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function extractJsonObject(raw: string): AiRawFlowResponse | null {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");

  try {
    return JSON.parse(cleaned) as AiRawFlowResponse;
  } catch {
    // Try extracting the outermost {...} block if the model included prose around JSON
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as AiRawFlowResponse;
      } catch {
        return null;
      }
    }
    return null;
  }
}

function sanitizeAiFlowTable(
  raw: AiRawFlowResponse,
  fallback: FlowTableMatrix,
): FlowTableMatrix | null {
  const rawIngs = Array.isArray(raw.ingredients) ? raw.ingredients : [];
  const ingredients: FlowIngredientRow[] = [];

  for (let i = 0; i < rawIngs.length && ingredients.length < 30; i++) {
    const entry = rawIngs[i];
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    const item = String(obj.item ?? "").trim();
    const amountText = String(obj.amountText ?? "").trim();
    const metricText = String(obj.metricText ?? "").trim();
    if (!item) continue;
    ingredients.push({
      id: `ai-ing-${ingredients.length + 1}`,
      amountText: amountText || "to taste",
      metricText: metricText || undefined,
      item,
    });
  }

  if (ingredients.length === 0) return null;

  const maxRow = ingredients.length - 1;
  const rawActs = Array.isArray(raw.actions) ? raw.actions : [];
  const candidateActions: FlowActionCell[] = [];

  for (let i = 0; i < rawActs.length && candidateActions.length < 40; i++) {
    const entry = rawActs[i];
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    const verb = String(obj.verb ?? "").trim();
    if (!verb) continue;
    const col = Math.max(0, Math.min(11, Math.round(Number(obj.columnIndex) || 0)));
    const sR = Math.max(0, Math.min(maxRow, Math.round(Number(obj.startRow) || 0)));
    const eR = Math.max(sR, Math.min(maxRow, Math.round(Number(obj.endRow ?? sR))));
    const detail = String(obj.detail ?? "").trim();
    candidateActions.push({
      id: `ai-act-${candidateActions.length + 1}`,
      columnIndex: col,
      startRow: sR,
      endRow: eR,
      verb: verb.slice(0, 48),
      detail: detail ? detail.slice(0, 120) : undefined,
    });
  }

  // Sort left-to-right, top-to-bottom and resolve any same-column overlaps
  candidateActions.sort((a, b) => a.columnIndex - b.columnIndex || a.startRow - b.startRow);
  const occupied = new Set<string>();
  const cleanActions: FlowActionCell[] = [];

  for (const act of candidateActions) {
    let col = act.columnIndex;
    while (col < 12) {
      let conflict = false;
      for (let r = act.startRow; r <= act.endRow; r++) {
        if (occupied.has(`${r}:${col}`)) {
          conflict = true;
          break;
        }
      }
      if (!conflict) break;
      col += 1;
    }
    if (col >= 12) continue;
    for (let r = act.startRow; r <= act.endRow; r++) {
      occupied.add(`${r}:${col}`);
    }
    cleanActions.push({ ...act, columnIndex: col });
  }

  if (cleanActions.length === 0) {
    cleanActions.push({
      id: "ai-act-1",
      columnIndex: 0,
      startRow: 0,
      endRow: maxRow,
      verb: "combine & cook",
    });
  }

  // Re-index columns to contiguous 0..N-1 with no empty column gaps
  const uniqueCols = Array.from(new Set(cleanActions.map((a) => a.columnIndex))).sort(
    (a, b) => a - b,
  );
  const normalizedActions: FlowActionCell[] = cleanActions.map((a, idx) => ({
    ...a,
    id: `ai-act-${idx + 1}`,
    columnIndex: uniqueCols.indexOf(a.columnIndex),
  }));

  const prepBanners = Array.isArray(raw.prepBanners)
    ? raw.prepBanners
        .map((b) => String(b ?? "").trim())
        .filter((b) => b.length > 0 && b.length <= 160)
        .slice(0, 4)
    : fallback.prepBanners;

  return {
    prepBanners: prepBanners.length > 0 ? prepBanners : fallback.prepBanners,
    ingredients,
    actions: normalizedActions,
    columnCount: Math.max(1, uniqueCols.length),
  };
}

function buildAiMessages(recipe: RecipeItem): Array<{ role: string; content: string }> {
  const systemPrompt = `You are a culinary editor specializing in Cooking For Engineers horizontal flow-table recipe cards.
Your job is to clean up and reorganize a recipe into a crystal-clear, easy-to-cook, easy-to-shop flow table.

STRICT RULES:
1. LEFT COLUMN ("ingredients") MUST CONTAIN ONLY REAL, SHOPPABLE INGREDIENTS — NEVER instructions, NEVER section headers (like "For the sauce:"), NEVER equipment.
2. SPLIT combined ingredient lines (like "1 cup butter + 1 cup sugar" or "flour, baking soda, and salt") into SEPARATE rows so each row is ONE grocery item (this powers an Add-to-Cart button per ingredient!).
3. ORDER ingredient rows from top to bottom in the exact order they are combined in the recipe, so right-side action steps can span contiguous rows (startRow..endRow) cleanly.
4. For each ingredient row provide:
   - "amountText": US measurement or count (e.g. "1 cup", "2 large", "1/2 tsp.")
   - "metricText": metric weight/volume (e.g. "200 g", "120 mL") — estimate accurately if missing
   - "item": clean ingredient name with brief prep only (e.g. "unsalted butter, softened", "all-purpose flour")
5. Put oven preheating, pan greasing/lining, or marinating/prep setup into "prepBanners" (1 to 3 concise strings).
6. RIGHT COLUMNS ("actions") flow LEFT-TO-RIGHT (columnIndex 0, 1, 2, ... up to 6 columns):
   - Each action has 0-based "columnIndex", 0-based inclusive "startRow" and "endRow", a short bold "verb" (2-4 words max, e.g. "melt", "cream", "whisk dry", "fold in", "simmer", "bake"), and optional concise "detail" (temps, times, visual cues separated by \\n, e.g. "350°F (175°C)\\n25-30 min").
   - Actions in the same columnIndex MUST NOT overlap rows.
   - Early columns operate on subsets of rows (e.g. column 0 creams rows 0-1 while column 0 also whisks dry rows 3-5); later columns span across the combined rows (e.g. column 1 folds rows 0-5; final column bakes/serves rows 0..lastRow).
   - Keep instructions logical, concise, and genuinely helpful to cook from.

Return ONLY valid JSON matching this exact shape (no markdown, no explanation):
{
  "prepBanners": ["Preheat oven to 350°F (175°C)", "Grease an 8x8-in pan"],
  "beforeYouStart": "One concise helpful sentence before cooking.",
  "ingredients": [
    { "amountText": "1/2 cup", "metricText": "115 g", "item": "unsalted butter" }
  ],
  "actions": [
    { "columnIndex": 0, "startRow": 0, "endRow": 1, "verb": "cream", "detail": "2 min\\nfluffy" }
  ]
}`;

  const currentSnapshot = {
    title: recipe.title,
    subtitle: recipe.subtitle,
    servings: recipe.servings,
    prepMinutes: recipe.prepMinutes,
    cookMinutes: recipe.cookMinutes,
    beforeYouStart: recipe.beforeYouStart,
    prepBanners: recipe.flowTable.prepBanners,
    ingredients: recipe.flowTable.ingredients.map((i) => ({
      amountText: i.amountText,
      metricText: i.metricText ?? "",
      item: i.item,
    })),
    actions: recipe.flowTable.actions.map((a) => ({
      columnIndex: a.columnIndex,
      startRow: a.startRow,
      endRow: a.endRow,
      verb: a.verb,
      detail: a.detail ?? "",
    })),
    stepNotes: recipe.stepNotes.map((n) => ({
      title: n.title,
      summary: n.summary,
      tips: n.tips,
    })),
  };

  return [
    { role: "system", content: systemPrompt },
    {
      role: "user",
      content: `Optimize and reorganize this recipe into a clean Cooking For Engineers flow table:\n\n${JSON.stringify(currentSnapshot, null, 2)}`,
    },
  ];
}

async function runWorkersAiOptimize(
  recipe: RecipeItem,
  env: Env,
): Promise<{ rawText: string; modelUsed: string }> {
  if (!env.AI) {
    throw new Error("Cloudflare Workers AI binding (env.AI) is not configured.");
  }

  const messages = buildAiMessages(recipe);
  const models = [
    "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    "@cf/meta/llama-3.1-8b-instruct-fast",
  ];

  let lastError: unknown = null;
  for (const model of models) {
    try {
      const output = (await env.AI.run(model, {
        messages,
        max_tokens: 2400,
        temperature: 0.2,
      })) as { response?: string; choices?: Array<{ message?: { content?: string } }> } | string;

      let text = "";
      if (typeof output === "string") {
        text = output;
      } else if (typeof output?.response === "string") {
        text = output.response;
      } else if (typeof output?.choices?.[0]?.message?.content === "string") {
        text = output.choices[0].message.content;
      }

      if (text.trim().length > 10) {
        return { rawText: text, modelUsed: model };
      }
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Cloudflare Workers AI did not return a response.");
}

export async function handleAiOptimizeRecipe(
  request: Request,
  env: Env,
): Promise<Response> {
  if (request.method !== "POST") {
    return jsonResponse({ ok: false, message: "Method not allowed." }, 405);
  }

  const session = await requireAdminSession(request, env);
  if (!session) {
    return jsonResponse({ ok: false, message: "Admin sign-in required." }, 401);
  }

  let body: AiOptimizeRequestBody;
  try {
    body = (await request.json()) as AiOptimizeRequestBody;
  } catch {
    return jsonResponse({ ok: false, message: "Invalid JSON body." }, 400);
  }

  if (!body.recipe) {
    return jsonResponse({ ok: false, message: "Missing recipe payload." }, 400);
  }

  const parsedInput = RecipeItemSchema.safeParse(body.recipe);
  if (!parsedInput.success) {
    return jsonResponse(
      { ok: false, message: "Invalid recipe payload." },
      400,
    );
  }
  const inputRecipe = parsedInput.data;

  try {
    const { rawText } = await runWorkersAiOptimize(inputRecipe, env);
    const parsedJson = extractJsonObject(rawText);
    if (!parsedJson) {
      return jsonResponse(
        { ok: false, message: "AI returned an unreadable format — please try again." },
        502,
      );
    }

    const optimizedMatrix = sanitizeAiFlowTable(parsedJson, inputRecipe.flowTable);
    if (!optimizedMatrix) {
      return jsonResponse(
        { ok: false, message: "AI could not extract ingredients — please try again." },
        502,
      );
    }

    const updatedBefore =
      typeof parsedJson.beforeYouStart === "string" && parsedJson.beforeYouStart.trim().length > 5
        ? parsedJson.beforeYouStart.trim()
        : inputRecipe.beforeYouStart;

    const updatedRecipe: RecipeItem = {
      ...inputRecipe,
      beforeYouStart: updatedBefore,
      flowTable: optimizedMatrix,
    };

    if (body.autoSave) {
      const kv = getTenantsKv(env);
      if (kv) {
        const existing = await loadCustomRecipesFromKv(env);
        const filtered = existing.filter((r) => r.slug !== updatedRecipe.slug);
        await putJsonKv(kv, CUSTOM_RECIPES_KV_KEY, [updatedRecipe, ...filtered]);
      }
    }

    return jsonResponse({
      ok: true,
      message: body.autoSave
        ? `AI optimized "${updatedRecipe.title}" (${optimizedMatrix.ingredients.length} clean ingredients, ${optimizedMatrix.columnCount} columns) and saved it!`
        : `AI organized "${updatedRecipe.title}" into ${optimizedMatrix.ingredients.length} clean ingredients & ${optimizedMatrix.columnCount} columns — review and click Save!`,
      recipe: updatedRecipe,
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Unknown AI error";
    return jsonResponse(
      { ok: false, message: `AI optimization failed: ${detail}` },
      502,
    );
  }
}
