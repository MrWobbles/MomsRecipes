import { RecipeItemSchema } from "../../src/schemas/recipeSchema.js";
import type {
  FlowTableMatrix,
  RecipeCategory,
  RecipeDifficulty,
  RecipeItem,
} from "../../src/types/recipe.js";
import { requireAdminSession } from "../_lib/auth.js";
import { getTenantsKv, putJsonKv } from "../_lib/storage.js";
import type { Env } from "../_lib/types.js";
import {
  buildUsageStatus,
  DAILY_FREE_LIMIT,
  extractJsonObject,
  readDailyUsage,
  recordDailyUsage,
  sanitizeAiFlowTable,
  stripMarkdown,
  type AiRawFlowResponse,
} from "./aiOptimize.js";
import { loadCustomRecipesFromKv } from "./recipes.js";

const CUSTOM_RECIPES_KV_KEY = "recipes:custom:v1";
const MAX_IMAGE_DATA_URL_CHARS = 6_000_000; // ~4.5 MB base64 ceiling

interface ImportImageRequestBody {
  readonly imageDataUrl?: unknown;
  readonly userHint?: unknown;
  readonly autoSave?: unknown;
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

function toSlug(input: string): string {
  const cleaned = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return cleaned || `scanned-recipe-${Date.now()}`;
}

function normalizeCategory(raw: unknown, title: string): {
  readonly category: RecipeCategory;
  readonly categoryLabel: string;
} {
  const combined = `${typeof raw === "string" ? raw : ""} ${title}`.toLowerCase();
  if (/\b(soup|stew|chili|broth|chowder)\b/.test(combined)) {
    return { category: "soups", categoryLabel: "Soups & Stews" };
  }
  if (/\b(side|salad|potato|cornbread|vegetable|slaw|dip|roll|biscuit)\b/.test(combined)) {
    return { category: "sides", categoryLabel: "Sides & Breads" };
  }
  if (
    /\b(main|dinner|pasta|chicken|beef|pork|lasagna|gravy|sauce|casserole|skillet|roast|steak|salmon|taco|meatball)\b/.test(
      combined,
    )
  ) {
    return { category: "mains", categoryLabel: "Mains & Dinner" };
  }
  return { category: "baking", categoryLabel: "Baking & Desserts" };
}

function normalizeDifficulty(raw: unknown, totalMins: number): RecipeDifficulty {
  const str = typeof raw === "string" ? raw.toLowerCase() : "";
  if (str.includes("heirloom") || str.includes("hard") || str.includes("advanced")) {
    return "heirloom";
  }
  if (str.includes("weekend") || str.includes("medium") || totalMins > 75) {
    return "weekend";
  }
  return "easy";
}

function estimateVisionCallNeurons(promptChars: number, outputChars: number): number {
  // Vision inputs include ~1,200–1,800 image tokens plus text prompt + JSON output.
  // Use a conservative estimate with a 1.2x buffer so we stay safely under the 10,000 free Neurons/day cap.
  const inputTokens = 1_800 + Math.max(200, promptChars / 4);
  const outputTokens = Math.max(150, outputChars / 4);
  const rawNeurons =
    (inputTokens / 1_000_000) * 26_668 + (outputTokens / 1_000_000) * 204_805;
  return Math.max(180, Math.round(rawNeurons * 1.2));
}

function buildVisionMessages(
  imageDataUrl: string,
  userHint?: string,
): Array<Record<string, unknown>> {
  const systemPrompt = `You are a culinary editor specializing in transcribing recipe photos (handwritten cards, cookbook pages, magazine clippings, or screenshots) into Michael Chu's "Cooking For Engineers" horizontal flow-table recipe cards.

Your job is to read EVERY ingredient, measurement, temperature, time, and instruction in the image accurately and return a single clean JSON object.

HOW THE FLOW TABLE WORKS:
- "prepBanners": Full-width top preparation banners (oven preheating, greasing/lining pans, equipment prep).
- "ingredients": ONLY real, shoppable grocery ingredients — 1 ingredient per row, with sequential IDs ("i1", "i2", "i3", ...), ordered top-to-bottom in the order they are grouped and combined.
  * NEVER put instructions, verbs, equipment, or section headers as ingredient rows.
  * ALWAYS split combined lines into separate rows (1 grocery item per row).
  * Include "amountText" (US volume/count from the photo), "metricText" (add standard metric conversion like "200 g" or "120 mL" if not printed), and clean "item".
- "actions": Vertical row-spanning cells moving LEFT-TO-RIGHT in chronological order (columnIndex 0, 1, 2, ... up to 6 columns) for steps that prepare or combine ingredients.
  * Column 0 can hold parallel sub-mixtures on separate contiguous ingredient groups.
  * Whenever a later step merges earlier mixtures or adds a new ingredient into an existing mixture, its "ingredientIds" MUST include ALL ingredients now in that bowl/pan (or the string "all" when combining the final batch of ingredients).
  * Keep the step that incorporates the final batch of ingredients as the last vertical column so every ingredient row flows into a step.
  * Actions in the SAME columnIndex MUST NOT share any ingredientIds.
  * Every ingredient ("i1" through the last one) MUST be included in the flow!
  * "verb": short plain-text heading (1–4 words max, NO markdown asterisks).
  * "detail": concise plain-text temps, times, or cues separated by \\n (NO markdown).
- "finishBanners": Full-width bottom finishing banners for POST-COMBINATION steps after ALL ingredients are combined (e.g., rising/shaping, baking temp & time, doneness cues, cooling, resting, serving). Do NOT create redundant full-height vertical columns for steps that add no new ingredients — put them in "finishBanners" instead!

REQUIRED JSON SCHEMA (return ONLY valid JSON, no markdown fences, no commentary):
{
  "title": "Recipe Title",
  "subtitle": "One crisp plain-text sentence describing the dish.",
  "category": "baking | mains | soups | sides",
  "difficulty": "easy | weekend | heirloom",
  "servings": "e.g. 12 cookies or 6 servings",
  "prepMinutes": 15,
  "cookMinutes": 30,
  "cookName": "Author or Family Note if visible, otherwise Mom's Recipe Box",
  "beforeYouStart": "One helpful plain-text tip before starting.",
  "highlights": ["Short helpful note 1", "Short helpful note 2"],
  "prepBanners": ["Grease 8x8-in pan", "Preheat oven to 350°F (175°C)"],
  "ingredients": [
    { "id": "i1", "amountText": "1/2 cup", "metricText": "115 g", "item": "unsalted butter" }
  ],
  "actions": [
    { "columnIndex": 0, "ingredientIds": ["i1"], "verb": "melt", "detail": "gentle heat" }
  ],
  "finishBanners": [
    "Bake at 350°F (175°C) for 25–30 min until set"
  ],
  "traditionalIngredients": [
    "1/2 cup unsalted butter"
  ],
  "traditionalInstructions": [
    "Preheat oven to 350°F (175°C) and grease an 8x8-in pan.",
    "Melt butter gently, then combine remaining ingredients and bake 25–30 min until set."
  ]
}

IMPORTANT: Also transcribe the traditional recipe faithfully into "traditionalIngredients" (each ingredient line as written in the photo) and "traditionalInstructions" (complete step-by-step plain-text directions as written in the photo) so the cook always has the full original recipe as a fallback.`;

  const hintText =
    userHint && userHint.trim().length > 0
      ? `\n\nADDITIONAL USER NOTE: ${userHint.trim()}`
      : "";

  return [
    { role: "system", content: systemPrompt },
    {
      role: "user",
      content: [
        {
          type: "text",
          text: `Read this recipe photo carefully and convert it into a clean Cooking For Engineers flow-table recipe JSON object.${hintText}`,
        },
        {
          type: "image_url",
          image_url: {
            url: imageDataUrl,
          },
        },
      ],
    },
  ];
}

async function runWorkersAiVisionExtract(
  imageDataUrl: string,
  env: Env,
  userHint?: string,
): Promise<{ rawText: string; modelUsed: string; estimatedNeurons: number }> {
  if (!env.AI) {
    throw new Error("Cloudflare Workers AI binding (env.AI) is not configured.");
  }

  const messages = buildVisionMessages(imageDataUrl, userHint);
  const promptChars = JSON.stringify(messages[0]).length + (userHint?.length ?? 0) + 160;
  const models = [
    "@cf/meta/llama-4-scout-17b-16e-instruct",
    "@cf/google/gemma-3-12b-it",
  ];

  let lastError: unknown = null;
  for (const model of models) {
    try {
      const output = (await env.AI.run(model, {
        messages,
        max_tokens: 2600,
        temperature: 0.15,
      })) as
        | { response?: string; choices?: Array<{ message?: { content?: string } }> }
        | string;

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
          estimatedNeurons: estimateVisionCallNeurons(promptChars, text.length),
        };
      }
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Cloudflare Workers AI vision model did not return a response.");
}

function buildRecipeFromVisionJson(
  parsed: AiRawFlowResponse,
  flowTable: FlowTableMatrix,
): RecipeItem {
  const rawTitle =
    typeof parsed.title === "string" && stripMarkdown(parsed.title).length > 0
      ? stripMarkdown(parsed.title).slice(0, 140)
      : "Scanned Family Recipe";

  const rawSubtitle =
    typeof parsed.subtitle === "string" && stripMarkdown(parsed.subtitle).length > 3
      ? stripMarkdown(parsed.subtitle).slice(0, 320)
      : `${rawTitle} — scanned from a recipe photo and organized into a step-by-step flow table.`;

  const { category, categoryLabel } = normalizeCategory(parsed.category, rawTitle);
  const prepMinutes = Math.max(
    0,
    Math.min(1440, Math.round(Number(parsed.prepMinutes) || 15)),
  );
  const cookMinutes = Math.max(
    0,
    Math.min(1440, Math.round(Number(parsed.cookMinutes) || 30)),
  );
  const totalMins = prepMinutes + cookMinutes;
  const difficulty = normalizeDifficulty(parsed.difficulty, totalMins);

  const servings =
    typeof parsed.servings === "string" && stripMarkdown(parsed.servings).length > 0
      ? stripMarkdown(parsed.servings).slice(0, 80)
      : "6 servings";

  const cookName =
    typeof parsed.cookName === "string" && stripMarkdown(parsed.cookName).length > 0
      ? stripMarkdown(parsed.cookName).slice(0, 80)
      : "Mom's Recipe Box";

  const beforeYouStart =
    typeof parsed.beforeYouStart === "string" &&
    stripMarkdown(parsed.beforeYouStart).length > 5
      ? stripMarkdown(parsed.beforeYouStart).slice(0, 400)
      : flowTable.prepBanners[0] ??
        "Read across the flow table columns from left to right before starting.";

  const highlights = Array.isArray(parsed.highlights)
    ? parsed.highlights
        .map((h) => stripMarkdown(String(h ?? "")))
        .filter((h) => h.length > 0 && h.length <= 200)
        .slice(0, 6)
    : [];

  const traditionalIngredients = Array.isArray(parsed.traditionalIngredients)
    ? parsed.traditionalIngredients
        .map((line) => stripMarkdown(String(line ?? "")))
        .filter((line) => line.length > 0 && line.length <= 240)
        .slice(0, 40)
    : flowTable.ingredients.map((i) =>
        `${i.amountText}${i.metricText ? ` (${i.metricText})` : ""} ${i.item}`.trim(),
      );

  const traditionalInstructions = Array.isArray(parsed.traditionalInstructions)
    ? parsed.traditionalInstructions
        .map((step) => stripMarkdown(String(step ?? "")))
        .filter((step) => step.length > 0 && step.length <= 600)
        .slice(0, 40)
    : [];

  const traditionalRecipe =
    traditionalIngredients.length > 0 || traditionalInstructions.length > 0
      ? {
          ingredients: traditionalIngredients,
          instructions: traditionalInstructions,
        }
      : undefined;

  return {
    slug: toSlug(rawTitle),
    title: rawTitle,
    subtitle: rawSubtitle,
    category,
    categoryLabel,
    difficulty,
    difficultyLabel: `${difficulty.charAt(0).toUpperCase() + difficulty.slice(1)} · ${totalMins}m`,
    tone: category === "baking" || category === "sides" ? "peach" : "sage",
    prepMinutes,
    cookMinutes,
    totalTimeLabel: `${totalMins}m total`,
    servings,
    rating: 5.0,
    reviewCount: 1,
    timesCooked: 1,
    cookName,
    cookRole: "Scanned from Recipe Photo",
    cookAvatarUrl:
      "https://images.pexels.com/photos/1181742/pexels-photo-1181742.jpeg?auto=compress&cs=tinysrgb&w=160&h=160&fit=crop",
    heroImageUrl: "/images/recipe-placeholder.jpg",
    heroImageAlt: rawTitle,
    handwrittenTag: "Scanned from photo ✨",
    highlights:
      highlights.length > 0
        ? highlights
        : ["Scanned from a recipe photo and formatted into Mom's horizontal flow table"],
    beforeYouStart,
    flowTable,
    traditionalRecipe,
    stepNotes: [],
    reviews: [],
  };
}

export async function handleImportRecipeFromImage(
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

  let body: ImportImageRequestBody;
  try {
    body = (await request.json()) as ImportImageRequestBody;
  } catch {
    return jsonResponse({ ok: false, message: "Invalid JSON body." }, 400);
  }

  const imageDataUrl =
    typeof body.imageDataUrl === "string" ? body.imageDataUrl.trim() : "";
  const userHint =
    typeof body.userHint === "string" ? body.userHint.trim() : undefined;
  const autoSave = Boolean(body.autoSave);

  if (
    !imageDataUrl ||
    !/^data:image\/(?:jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(
      imageDataUrl,
    )
  ) {
    return jsonResponse(
      {
        ok: false,
        message: "Please upload a valid JPG, PNG, or WebP recipe photo.",
      },
      400,
    );
  }

  if (imageDataUrl.length > MAX_IMAGE_DATA_URL_CHARS) {
    return jsonResponse(
      {
        ok: false,
        message: "Image is too large — please try a smaller photo (under 4 MB).",
      },
      413,
    );
  }

  // Enforce daily free-tier hard stop BEFORE calling Workers AI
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
    const { rawText, estimatedNeurons } = await runWorkersAiVisionExtract(
      imageDataUrl,
      env,
      userHint,
    );
    const updatedUsage = await recordDailyUsage(
      env,
      dateUtc,
      stored,
      estimatedNeurons,
    );

    const parsedJson = extractJsonObject(rawText);
    if (!parsedJson) {
      return jsonResponse(
        {
          ok: false,
          usage: updatedUsage,
          message:
            "AI could not read structured recipe data from that photo — try a clearer, brighter photo and try again.",
        },
        502,
      );
    }

    const fallbackMatrix: FlowTableMatrix = {
      prepBanners: ["Prep ingredients and preheat pan or oven as needed"],
      finishBanners: [],
      ingredients: [
        { id: "ing-1", amountText: "1 unit", item: "ingredient" },
      ],
      actions: [
        {
          id: "act-1",
          columnIndex: 0,
          startRow: 0,
          endRow: 0,
          verb: "combine",
        },
      ],
      columnCount: 1,
    };

    const flowTable = sanitizeAiFlowTable(parsedJson, fallbackMatrix);
    if (!flowTable) {
      return jsonResponse(
        {
          ok: false,
          usage: updatedUsage,
          message:
            "AI could not find any ingredients in that photo — make sure the ingredient list is clearly visible.",
        },
        422,
      );
    }

    const candidateRecipe = buildRecipeFromVisionJson(parsedJson, flowTable);
    const validated = RecipeItemSchema.safeParse(candidateRecipe);
    if (!validated.success) {
      return jsonResponse(
        {
          ok: false,
          usage: updatedUsage,
          message:
            validated.error.issues[0]?.message ??
            "Could not build a valid flow-table recipe from that photo.",
        },
        422,
      );
    }

    const finalRecipe = validated.data;

    if (autoSave) {
      const kv = getTenantsKv(env);
      if (kv) {
        const existing = await loadCustomRecipesFromKv(env);
        const filtered = existing.filter((r) => r.slug !== finalRecipe.slug);
        await putJsonKv(kv, CUSTOM_RECIPES_KV_KEY, [finalRecipe, ...filtered]);
      }
    }

    const finishCount = finalRecipe.flowTable.finishBanners?.length ?? 0;
    const finishSummary =
      finishCount > 0
        ? `, ${finishCount} finish banner${finishCount === 1 ? "" : "s"}`
        : "";
    const quotaNote =
      updatedUsage.status === "blocked"
        ? " (Daily free AI hard stop now reached — resets at midnight UTC.)"
        : updatedUsage.status === "warning"
          ? ` (⚠️ Approaching free limit: ~${updatedUsage.estimatedRecipesLeft} recipes left today.)`
          : "";

    return jsonResponse({
      ok: true,
      saved: autoSave,
      usage: updatedUsage,
      recipe: finalRecipe,
      message:
        (autoSave
          ? `Scanned & saved "${finalRecipe.title}" (${finalRecipe.flowTable.ingredients.length} ingredients, ${finalRecipe.flowTable.columnCount} columns${finishSummary})!`
          : `Read "${finalRecipe.title}" from photo (${finalRecipe.flowTable.ingredients.length} ingredients, ${finalRecipe.flowTable.columnCount} columns${finishSummary}) — review in the Visual Builder and click Save!`) +
        quotaNote,
    });
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Unknown vision AI error";
    return jsonResponse(
      {
        ok: false,
        usage: preStatus,
        message: `Photo scan failed: ${detail}`,
      },
      502,
    );
  }
}
