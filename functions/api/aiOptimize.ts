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
export const DAILY_FREE_LIMIT = 10_000;
const HARD_STOP_LIMIT = 9_200; // Hard stop 800 Neurons below 10,000 to guarantee $0.00 overage
const WARN_THRESHOLD = 7_500; // Warn at 75% of free daily tier
const AVG_NEURONS_PER_RECIPE = 200; // Conservative per-recipe estimate (~150 actual + buffer)

export interface AiUsageStatus {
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

export interface StoredDailyAiUsage {
  usedNeurons: number;
  runsToday: number;
}

function getTodayUtcDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function getDailyUsageKvKey(dateUtc: string): string {
  return `ai_neurons_daily_v1:${dateUtc}`;
}

export function buildUsageStatus(dateUtc: string, stored: StoredDailyAiUsage): AiUsageStatus {
  const used = Math.max(0, Math.round(stored.usedNeurons));
  const remainingBeforeStop = Math.max(0, HARD_STOP_LIMIT - used);
  const estimatedRecipesLeft = Math.floor(remainingBeforeStop / AVG_NEURONS_PER_RECIPE);
  const status: "ok" | "warning" | "blocked" =
    used >= HARD_STOP_LIMIT || estimatedRecipesLeft <= 0
      ? "blocked"
      : used >= WARN_THRESHOLD
        ? "warning"
        : "ok";

  return {
    dateUtc,
    usedNeurons: used,
    freeLimit: DAILY_FREE_LIMIT,
    hardStopLimit: HARD_STOP_LIMIT,
    warnThreshold: WARN_THRESHOLD,
    remainingNeurons: remainingBeforeStop,
    estimatedRecipesLeft,
    runsToday: stored.runsToday,
    status,
  };
}

export async function readDailyUsage(env: Env): Promise<{ dateUtc: string; stored: StoredDailyAiUsage }> {
  const dateUtc = getTodayUtcDate();
  const kv = getTenantsKv(env);
  if (kv) {
    try {
      const raw = await kv.get(getDailyUsageKvKey(dateUtc));
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StoredDailyAiUsage>;
        return {
          dateUtc,
          stored: {
            usedNeurons: Number(parsed.usedNeurons) || 0,
            runsToday: Number(parsed.runsToday) || 0,
          },
        };
      }
    } catch {
      // Ignore KV read error
    }
  }
  return { dateUtc, stored: { usedNeurons: 0, runsToday: 0 } };
}

export async function recordDailyUsage(
  env: Env,
  dateUtc: string,
  prev: StoredDailyAiUsage,
  addedNeurons: number,
): Promise<AiUsageStatus> {
  const next: StoredDailyAiUsage = {
    usedNeurons: Math.round(prev.usedNeurons + addedNeurons),
    runsToday: prev.runsToday + 1,
  };
  const kv = getTenantsKv(env);
  if (kv) {
    try {
      await kv.put(getDailyUsageKvKey(dateUtc), JSON.stringify(next), {
        expirationTtl: 60 * 60 * 48, // 48 hours
      });
    } catch {
      // Ignore KV write error
    }
  }
  return buildUsageStatus(dateUtc, next);
}

function estimateCallNeurons(inputChars: number, outputChars: number): number {
  // ~4 chars/token; Llama 3.3 70B fp8-fast: 26,668 Neurons/M input + 204,805 Neurons/M output
  // Apply a 1.15x safety margin so we never undercount vs Cloudflare's meter.
  const inputTokens = Math.max(100, inputChars / 4);
  const outputTokens = Math.max(100, outputChars / 4);
  const rawNeurons = (inputTokens / 1_000_000) * 26_668 + (outputTokens / 1_000_000) * 204_805;
  return Math.max(80, Math.round(rawNeurons * 1.15));
}

export async function handleAiUsageStatus(
  request: Request,
  env: Env,
): Promise<Response> {
  if (request.method !== "GET") {
    return jsonResponse({ ok: false, message: "Method not allowed." }, 405);
  }
  const session = await requireAdminSession(request, env);
  if (!session) {
    return jsonResponse({ ok: false, message: "Admin sign-in required." }, 401);
  }
  const { dateUtc, stored } = await readDailyUsage(env);
  return jsonResponse({
    ok: true,
    usage: buildUsageStatus(dateUtc, stored),
  });
}

interface AiOptimizeRequestBody {
  readonly recipe?: RecipeItem;
  readonly autoSave?: boolean;
  readonly userHint?: string;
}

export interface AiRawFlowResponse {
  readonly prepBanners?: unknown;
  readonly finishBanners?: unknown;
  readonly ingredients?: unknown;
  readonly actions?: unknown;
  readonly beforeYouStart?: unknown;
  readonly title?: unknown;
  readonly subtitle?: unknown;
  readonly category?: unknown;
  readonly difficulty?: unknown;
  readonly servings?: unknown;
  readonly prepMinutes?: unknown;
  readonly cookMinutes?: unknown;
  readonly highlights?: unknown;
  readonly cookName?: unknown;
  readonly traditionalIngredients?: unknown;
  readonly traditionalInstructions?: unknown;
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

export function extractJsonObject(raw: string): AiRawFlowResponse | null {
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

export function stripMarkdown(input: string): string {
  return input
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/__(.*?)__/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^\s*[*#]+\s*/gm, "")
    .replace(/\*\*/g, "")
    .trim();
}

export function sanitizeAiFlowTable(
  raw: AiRawFlowResponse,
  fallback: FlowTableMatrix,
): FlowTableMatrix | null {
  const rawIngs = Array.isArray(raw.ingredients) ? raw.ingredients : [];
  const ingredients: FlowIngredientRow[] = [];
  const idToRowIndex = new Map<string, number>();

  for (let i = 0; i < rawIngs.length && ingredients.length < 30; i++) {
    const entry = rawIngs[i];
    if (!entry || typeof entry !== "object") continue;
    const obj = entry as Record<string, unknown>;
    const item = stripMarkdown(String(obj.item ?? ""));
    const amountText = stripMarkdown(String(obj.amountText ?? ""));
    const metricText = stripMarkdown(String(obj.metricText ?? ""));
    if (!item) continue;

    const rowIdx = ingredients.length;
    const cleanId = `ai-ing-${rowIdx + 1}`;
    const rawId = String(obj.id ?? "").trim();
    if (rawId) {
      idToRowIndex.set(rawId.toLowerCase(), rowIdx);
    }
    idToRowIndex.set(cleanId, rowIdx);
    idToRowIndex.set(String(rowIdx + 1), rowIdx);
    idToRowIndex.set(`row-${rowIdx + 1}`, rowIdx);
    idToRowIndex.set(item.toLowerCase(), rowIdx);

    ingredients.push({
      id: cleanId,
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
    const verb = stripMarkdown(String(obj.verb ?? ""));
    if (!verb) continue;

    const col = Math.max(0, Math.min(11, Math.round(Number(obj.columnIndex) || 0)));

    // Prefer deterministic ingredientIds / "all" over raw numeric indices to eliminate off-by-one errors
    let sR: number | null = null;
    let eR: number | null = null;

    if (obj.ingredientIds === "all" || obj.allIngredients === true) {
      sR = 0;
      eR = maxRow;
    } else if (Array.isArray(obj.ingredientIds) && obj.ingredientIds.length > 0) {
      const matchedIndices: number[] = [];
      for (const rawRef of obj.ingredientIds) {
        const key = String(rawRef ?? "").trim().toLowerCase();
        if (!key) continue;
        if (key === "all") {
          matchedIndices.push(0, maxRow);
          continue;
        }
        const idx = idToRowIndex.get(key);
        if (idx !== undefined) {
          matchedIndices.push(idx);
        }
      }
      if (matchedIndices.length > 0) {
        sR = Math.min(...matchedIndices);
        eR = Math.max(...matchedIndices);
      }
    }

    // Fallback to startRow / endRow if ingredientIds wasn't provided or matched
    if (sR === null || eR === null) {
      sR = Math.max(0, Math.min(maxRow, Math.round(Number(obj.startRow) || 0)));
      eR = Math.max(sR, Math.min(maxRow, Math.round(Number(obj.endRow ?? sR))));
    }

    const detail = stripMarkdown(String(obj.detail ?? ""));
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

  // Safety invariant: ensure every ingredient row is covered by at least one action!
  // If any trailing rows were orphaned (not covered by any action), extend the final column's last action to include them.
  const coveredRows = new Set<number>();
  for (const a of cleanActions) {
    for (let r = a.startRow; r <= a.endRow; r++) coveredRows.add(r);
  }
  if (coveredRows.size < ingredients.length) {
    const lastCol = Math.max(...cleanActions.map((a) => a.columnIndex));
    const lastColActs = cleanActions.filter((a) => a.columnIndex === lastCol);
    if (lastColActs.length === 1 && lastColActs[0]) {
      const idxInClean = cleanActions.indexOf(lastColActs[0]);
      if (idxInClean >= 0) {
        cleanActions[idxInClean] = {
          ...lastColActs[0],
          startRow: 0,
          endRow: maxRow,
        };
      }
    }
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
        .map((b) => stripMarkdown(String(b ?? "")))
        .filter((b) => b.length > 0 && b.length <= 160)
        .slice(0, 4)
    : fallback.prepBanners;

  const finishBanners = Array.isArray(raw.finishBanners)
    ? raw.finishBanners
        .map((b) => stripMarkdown(String(b ?? "")))
        .filter((b) => b.length > 0 && b.length <= 200)
        .slice(0, 6)
    : (fallback.finishBanners ?? []);

  return {
    prepBanners: prepBanners.length > 0 ? prepBanners : fallback.prepBanners,
    finishBanners,
    ingredients,
    actions: normalizedActions,
    columnCount: Math.max(1, uniqueCols.length),
  };
}

function buildAiMessages(
  recipe: RecipeItem,
  userHint?: string,
): Array<{ role: string; content: string }> {
  const systemPrompt = `You are a culinary editor specializing in Michael Chu's "Cooking For Engineers" horizontal flow-table recipe cards.
Your job is to transform messy or imported recipes into a crystal-clear, genuinely visual, easy-to-cook, easy-to-shop flow table.

HOW A COOKING FOR ENGINEERS FLOW TABLE WORKS (SIDEWAYS TOURNAMENT BRACKET):
- Top rows ("prepBanners"): Full-width preparation banners for oven preheating, pan lining/greasing, or equipment prep.
- Left column ("ingredients"): ONLY real, shoppable grocery ingredients — one ingredient per row, with sequential IDs ("i1", "i2", "i3", ...), ordered top-to-bottom in the exact order they are grouped and combined.
- Right columns ("actions"): Vertical row-spanning cells moving LEFT-TO-RIGHT in chronological order (columnIndex 0, 1, 2, ... up to 6 columns) for steps that prepare or combine ingredients.
- Bottom rows ("finishBanners"): Full-width finishing banners for POST-COMBINATION steps that happen AFTER all ingredients have already been combined (e.g., rising/shaping, baking, simmering to finish, broiling, cooling, resting, slicing & serving).
  * CRITICAL BRACKET RULE — CUMULATIVE MERGING:
    - Column 0 handles initial sub-mixtures in PARALLEL on separate contiguous groups (e.g., "dissolve yeast" covers ["i1","i2","i3"] while "mix wet" covers ["i4","i5","i6","i7"] in the SAME Column 0).
    - When a later step merges earlier mixtures or adds a new ingredient INTO an existing mixture, its "ingredientIds" MUST include ALL ingredients now in that bowl/pan!
      Example: After Column 0 has ["i1","i2","i3"] (yeast) and ["i4","i5","i6","i7"] (wet), Column 1 "combine & beat in eggs" merges yeast + wet + eggs ("i8"), so its ingredientIds are ["i1","i2","i3","i4","i5","i6","i7","i8"].
    - Then Column 2 "mix dough" adds flour ("i9") into that mixture, so it covers "all" (every ingredient i1..i9)!
    - KEEP the step that incorporates the final batch of ingredients as the last vertical column so every ingredient row flows into its combining step.
    - PUT subsequent post-combination steps that add NO new ingredients (rise, shape, bake, cool, rest, serve) into "finishBanners" instead of creating redundant full-height vertical columns! This keeps the matrix compact and easy to read on phones and tablets.
    - NEVER leave any ingredient (like flour!) out of the steps.

STRICT RULES:
1. LEFT COLUMN ("ingredients") MUST CONTAIN ONLY SHOPPABLE GROCERY INGREDIENTS:
   - Assign sequential string IDs: "i1", "i2", "i3", ...
   - NEVER put instructions, verbs, equipment, or section headers (like "For the frosting:") as ingredient rows.
   - ALWAYS SPLIT combined lines (like "1 cup butter + 1.5 cups sugar") into SEPARATE rows — 1 grocery item per row so each row's "+Cart" button adds one clean item to Walmart!
   - Provide "amountText" (US volume/count), "metricText" (e.g. "200 g", "120 mL"), and clean "item".
2. RIGHT COLUMNS ("actions"):
   - For each action provide:
     * "columnIndex": 0-based integer (0, 1, 2, ...)
     * "ingredientIds": either an array of the EXACT contiguous ingredient IDs this step operates on (e.g. ["i1","i2","i3"]), OR the string "all" when the step combines the final ingredients into the whole recipe!
     * "verb": short plain-text heading (1–4 words max, NO markdown asterisks like **): "bloom yeast", "mix wet", "beat in eggs", "mix dough", "fold in"
     * "detail": concise plain-text temps, times, or cues separated by \\n (NO markdown): "5 min\\nuntil foamy"
   - Actions in the SAME columnIndex MUST NOT share any ingredientIds.
   - Every single ingredient ("i1" through the last one) MUST be included in the flow!
3. BOTTOM ROWS ("finishBanners"):
   - Array of 1–4 concise, plain-text full-width finishing steps (NO markdown) for everything that happens AFTER all ingredients are combined: baking temps/times, doneness cues, cooling, resting, or serving.
   - If the recipe truly has no post-combination steps (e.g. a no-cook tossed salad), return an empty array [].

GOLD-STANDARD EXAMPLE OUTPUT (Yeast Dinner Rolls):
{
  "prepBanners": ["Grease a baking sheet or 9x13-in pan", "Preheat oven to 350°F (175°C) before baking"],
  "beforeYouStart": "Use warm water (105–110°F) so the yeast blooms without overheating.",
  "ingredients": [
    { "id": "i1", "amountText": "1/2 cup", "metricText": "120 mL", "item": "warm water" },
    { "id": "i2", "amountText": "2 pkg", "metricText": "14 g", "item": "active dry yeast" },
    { "id": "i3", "amountText": "1 tsp.", "metricText": "4 g", "item": "granulated sugar" },
    { "id": "i4", "amountText": "1/2 cup", "metricText": "115 g", "item": "unsalted butter, melted" },
    { "id": "i5", "amountText": "3/4 cup", "metricText": "180 mL", "item": "milk" },
    { "id": "i6", "amountText": "1/2 cup", "metricText": "100 g", "item": "granulated sugar" },
    { "id": "i7", "amountText": "1 tsp.", "metricText": "6 g", "item": "salt" },
    { "id": "i8", "amountText": "2 large", "metricText": "100 g", "item": "eggs" },
    { "id": "i9", "amountText": "4 cups", "metricText": "500 g", "item": "all-purpose flour" }
  ],
  "actions": [
    { "columnIndex": 0, "ingredientIds": ["i1", "i2", "i3"], "verb": "bloom yeast", "detail": "5 min\\nuntil foamy" },
    { "columnIndex": 0, "ingredientIds": ["i4", "i5", "i6", "i7"], "verb": "mix wet", "detail": "until sugar dissolves" },
    { "columnIndex": 1, "ingredientIds": ["i1", "i2", "i3", "i4", "i5", "i6", "i7", "i8"], "verb": "combine & beat", "detail": "stir yeast, wet & eggs" },
    { "columnIndex": 2, "ingredientIds": "all", "verb": "mix dough", "detail": "add flour until dough\\npulls from bowl" }
  ],
  "finishBanners": [
    "Rise 1 hr until doubled, shape into rolls, and rise again until puffy",
    "Bake at 350°F (175°C) for 15–18 min until golden brown"
  ]
}

Return ONLY valid JSON matching that exact schema (no markdown fences, no commentary).`;

  const currentSnapshot = {
    title: recipe.title,
    subtitle: recipe.subtitle,
    servings: recipe.servings,
    prepMinutes: recipe.prepMinutes,
    cookMinutes: recipe.cookMinutes,
    beforeYouStart: recipe.beforeYouStart,
    prepBanners: recipe.flowTable.prepBanners,
    finishBanners: recipe.flowTable.finishBanners ?? [],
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
    traditionalRecipe: recipe.traditionalRecipe
      ? {
          ingredients: recipe.traditionalRecipe.ingredients,
          instructions: recipe.traditionalRecipe.instructions,
        }
      : undefined,
  };

  const hintBlock =
    userHint && userHint.trim().length > 0
      ? `\n\nADDITIONAL ADMIN INSTRUCTIONS:\n${userHint.trim()}`
      : "";

  return [
    { role: "system", content: systemPrompt },
    {
      role: "user",
      content: `Optimize and reorganize this recipe into a clean Cooking For Engineers flow table:${hintBlock}\n\n${JSON.stringify(currentSnapshot, null, 2)}`,
    },
  ];
}

async function runWorkersAiOptimize(
  recipe: RecipeItem,
  env: Env,
  userHint?: string,
): Promise<{ rawText: string; modelUsed: string; estimatedNeurons: number }> {
  if (!env.AI) {
    throw new Error("Cloudflare Workers AI binding (env.AI) is not configured.");
  }

  const messages = buildAiMessages(recipe, userHint);
  const inputChars = messages.reduce((sum, m) => sum + m.content.length, 0);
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
        return {
          rawText: text,
          modelUsed: model,
          estimatedNeurons: estimateCallNeurons(inputChars, text.length),
        };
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

  // Enforce hard stop BEFORE invoking Cloudflare Workers AI so we never exceed 10,000 free Neurons/day
  const { dateUtc, stored } = await readDailyUsage(env);
  const preStatus = buildUsageStatus(dateUtc, stored);
  if (preStatus.status === "blocked") {
    return jsonResponse(
      {
        ok: false,
        blocked: true,
        usage: preStatus,
        message: `Daily free AI hard stop reached (${preStatus.usedNeurons.toLocaleString()} / ${DAILY_FREE_LIMIT.toLocaleString()} free Neurons) to prevent any charges. Resets at midnight UTC.`,
      },
      429,
    );
  }

  try {
    const { rawText, estimatedNeurons } = await runWorkersAiOptimize(
      inputRecipe,
      env,
      body.userHint,
    );
    const updatedUsage = await recordDailyUsage(env, dateUtc, stored, estimatedNeurons);
    const parsedJson = extractJsonObject(rawText);
    if (!parsedJson) {
      return jsonResponse(
        {
          ok: false,
          usage: updatedUsage,
          message: "AI returned an unreadable format — please try again.",
        },
        502,
      );
    }

    const optimizedMatrix = sanitizeAiFlowTable(parsedJson, inputRecipe.flowTable);
    if (!optimizedMatrix) {
      return jsonResponse(
        {
          ok: false,
          usage: updatedUsage,
          message: "AI could not extract ingredients — please try again.",
        },
        502,
      );
    }

    const updatedBefore =
      typeof parsedJson.beforeYouStart === "string" &&
      stripMarkdown(parsedJson.beforeYouStart).length > 5
        ? stripMarkdown(parsedJson.beforeYouStart)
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

    const quotaNote =
      updatedUsage.status === "blocked"
        ? " (Daily free AI hard stop now reached — resets at midnight UTC.)"
        : updatedUsage.status === "warning"
          ? ` (⚠️ Approaching free limit: ~${updatedUsage.estimatedRecipesLeft} recipes left today.)`
          : "";

    const finishCount = optimizedMatrix.finishBanners?.length ?? 0;
    const finishSummary =
      finishCount > 0 ? `, ${finishCount} finish banner${finishCount === 1 ? "" : "s"}` : "";

    return jsonResponse({
      ok: true,
      usage: updatedUsage,
      message:
        (body.autoSave
          ? `AI optimized "${updatedRecipe.title}" (${optimizedMatrix.ingredients.length} clean ingredients, ${optimizedMatrix.columnCount} columns${finishSummary}) and saved it!`
          : `AI organized "${updatedRecipe.title}" into ${optimizedMatrix.ingredients.length} clean ingredients, ${optimizedMatrix.columnCount} columns${finishSummary} — review and click Save!`) +
        quotaNote,
      recipe: updatedRecipe,
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Unknown AI error";
    return jsonResponse(
      { ok: false, usage: preStatus, message: `AI optimization failed: ${detail}` },
      502,
    );
  }
}
