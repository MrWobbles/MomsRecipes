import { RecipeItemSchema } from "../../src/schemas/recipeSchema.js";
import type {
  FlowActionCell,
  FlowIngredientRow,
  RecipeCategory,
  RecipeItem,
} from "../../src/types/recipe.js";
import { requireAdminSession } from "../_lib/auth.js";
import { getTenantsKv, putJsonKv } from "../_lib/storage.js";
import type { Env } from "../_lib/types.js";
import { loadCustomRecipesFromKv } from "./recipes.js";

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

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&nbsp;/gi, " ")
    .replace(/&frac12;|&#189;/gi, "1/2")
    .replace(/&frac14;|&#188;/gi, "1/4")
    .replace(/&frac34;|&#190;/gi, "3/4")
    .replace(/&deg;|&#176;/gi, "°")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, " ")
    .trim();
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, " "));
}

function parseIsoDurationToMinutes(iso: unknown): number | null {
  if (typeof iso !== "string") return null;
  const match = iso.match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/i);
  if (!match) return null;
  const days = Number(match[1] ?? "0");
  const hours = Number(match[2] ?? "0");
  const mins = Number(match[3] ?? "0");
  const total = days * 1440 + hours * 60 + mins;
  return total > 0 ? total : null;
}

function findRecipeNodeInJsonLd(node: unknown): Record<string, unknown> | null {
  if (!node || typeof node !== "object") return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findRecipeNodeInJsonLd(item);
      if (found) return found;
    }
    return null;
  }
  const obj = node as Record<string, unknown>;
  const typeVal = obj["@type"];
  const isRecipeType =
    typeVal === "Recipe" ||
    (Array.isArray(typeVal) && typeVal.includes("Recipe"));
  if (isRecipeType) {
    return obj;
  }
  if ("@graph" in obj) {
    return findRecipeNodeInJsonLd(obj["@graph"]);
  }
  return null;
}

function extractInstructionsList(rawInstructions: unknown): string[] {
  if (!rawInstructions) return [];
  if (typeof rawInstructions === "string") {
    return rawInstructions
      .split(/\r?\n|(?<=\.)\s+(?=[A-Z])/)
      .map((s) => stripTags(s))
      .filter((s) => s.length > 3);
  }
  if (Array.isArray(rawInstructions)) {
    const out: string[] = [];
    for (const entry of rawInstructions) {
      if (typeof entry === "string") {
        const clean = stripTags(entry);
        if (clean.length > 3) out.push(clean);
      } else if (entry && typeof entry === "object") {
        const obj = entry as Record<string, unknown>;
        if (typeof obj.text === "string") {
          const clean = stripTags(obj.text);
          if (clean.length > 3) out.push(clean);
        } else if (Array.isArray(obj.itemListElement)) {
          out.push(...extractInstructionsList(obj.itemListElement));
        }
      }
    }
    return out;
  }
  return [];
}

function parseRawIngredientLine(
  line: string,
  idx: number,
): FlowIngredientRow {
  const cleaned = stripTags(line)
    .replace(/^[•\-*▪]+\s*/, "")
    .replace(/¼/g, "1/4")
    .replace(/½/g, "1/2")
    .replace(/¾/g, "3/4")
    .replace(/⅓/g, "1/3")
    .replace(/⅔/g, "2/3")
    .replace(/⅛/g, "1/8")
    .trim();

  // Extract optional parenthetical metric like "(115 g)" or "(200g)"
  let metricText: string | undefined;
  let withoutMetric = cleaned;
  const metricMatch = cleaned.match(
    /\((\d+(?:\.\d+)?\s*(?:g|kg|ml|mL|L|oz|lb)[^)]*)\)/i,
  );
  if (metricMatch && metricMatch[1]) {
    metricText = metricMatch[1].trim();
    withoutMetric = cleaned.replace(metricMatch[0], "").replace(/\s+/g, " ").trim();
  }

  // Match leading quantity + unit: e.g. "1 1/2 cups", "4 oz", "2 large", "1/4 tsp."
  const qtyRegex =
    /^((?:\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)(?:\s*(?:-|to)\s*(?:\d+\/\d+|\d+(?:\.\d+)?))?)\s*(cups?|cup|tbsp?\.?|tbs\.?|tablespoons?|tsp\.?|teaspoons?|oz\.?|ounces?|lbs?\.?|pounds?|g|grams?|kg|ml|l|cloves?|cans?|large|medium|small|shots?|sticks?|pinch(?:es)?|packages?|sheets?)?\b\s*(.*)$/i;

  const match = withoutMetric.match(qtyRegex);
  if (match && match[1]) {
    const numStr = match[1].trim();
    const unitStr = (match[2] ?? "").trim();
    const restItem = (match[3] ?? "").replace(/^of\s+/i, "").trim();
    const amountText = unitStr ? `${numStr} ${unitStr}` : numStr;
    return {
      id: `ing-${idx + 1}`,
      amountText,
      metricText,
      item: restItem || withoutMetric,
    };
  }

  return {
    id: `ing-${idx + 1}`,
    amountText: "to taste",
    metricText,
    item: withoutMetric || `Ingredient ${idx + 1}`,
  };
}

const ACTION_VERB_PATTERNS: readonly {
  readonly regex: RegExp;
  readonly verb: string;
}[] = [
  { regex: /\b(melt|brown\s+butter)\b/i, verb: "melt" },
  { regex: /\b(cream|beat)\b/i, verb: "cream" },
  { regex: /\b(whisk)\b/i, verb: "whisk" },
  { regex: /\b(saut[eé]|sweat|sizzle|fry|sear|brown)\b/i, verb: "sauté" },
  { regex: /\b(simmer|boil|poach|reduce)\b/i, verb: "simmer" },
  { regex: /\b(fold)\b/i, verb: "fold in" },
  { regex: /\b(toss|coat)\b/i, verb: "toss" },
  { regex: /\b(knead|shape|roll)\b/i, verb: "shape" },
  { regex: /\b(layer|assemble|spread)\b/i, verb: "layer" },
  { regex: /\b(bake|roast|broil)\b/i, verb: "bake" },
  { regex: /\b(chill|refrigerate|freeze|rest|cool)\b/i, verb: "rest & serve" },
  { regex: /\b(mix|stir|combine|blend)\b/i, verb: "mix" },
];

function extractVerbAndDetailFromStep(stepText: string): {
  readonly verb: string;
  readonly detail?: string;
} {
  let verb = "mix";
  for (const entry of ACTION_VERB_PATTERNS) {
    if (entry.regex.test(stepText)) {
      verb = entry.verb;
      break;
    }
  }

  const details: string[] = [];
  const tempMatch = stepText.match(/\b(\d{3}\s*°\s*[FC])\b/i);
  if (tempMatch?.[1]) {
    details.push(tempMatch[1].replace(/\s+/g, ""));
  }
  const timeMatch = stepText.match(
    /\b(\d+(?:\s*(?:-|to)\s*\d+)?\s*(?:min(?:ute)?s?|hrs?|hours?|sec(?:ond)?s?))\b/i,
  );
  if (timeMatch?.[1]) {
    details.push(
      timeMatch[1]
        .replace(/minutes?/i, "min")
        .replace(/hours?/i, "hr")
        .replace(/seconds?/i, "sec"),
    );
  }

  return {
    verb,
    detail: details.length > 0 ? details.join("\n") : undefined,
  };
}

function buildFlowTableFromIngredientsAndSteps(
  ingredients: readonly FlowIngredientRow[],
  rawSteps: readonly string[],
): {
  readonly prepBanners: readonly string[];
  readonly actions: readonly FlowActionCell[];
  readonly columnCount: number;
  readonly stepNotes: {
    readonly id: string;
    readonly title: string;
    readonly summary: string;
    readonly tips: readonly string[];
  }[];
} {
  const prepBanners: string[] = [];
  const cookingSteps: string[] = [];

  for (const step of rawSteps) {
    const isPrepOnly =
      step.length < 130 &&
      /\b(preheat\s+oven|grease|butter\s+and\s+flour|line\s+a\s+.*pan|prepare\s+a\s+.*pan)\b/i.test(
        step,
      ) &&
      !/\b(whisk|mix|stir|combine|add\s+the\s+eggs|add\s+flour)\b/i.test(step);
    if (isPrepOnly && prepBanners.length < 2) {
      prepBanners.push(step.replace(/\.$/, ""));
    } else {
      cookingSteps.push(step);
    }
  }

  if (prepBanners.length === 0) {
    for (const step of rawSteps) {
      const preheatMatch = step.match(
        /(preheat\s+oven\s+to\s+\d{3}\s*°?\s*[FC](?:\s*\(\d{3}\s*°?\s*[FC]\))?)/i,
      );
      if (preheatMatch?.[1]) {
        prepBanners.push(
          preheatMatch[1].charAt(0).toUpperCase() + preheatMatch[1].slice(1),
        );
        break;
      }
    }
  }
  if (prepBanners.length === 0) {
    prepBanners.push("Prep ingredients and preheat pan or oven as needed");
  }

  const rowCount = Math.max(1, ingredients.length);
  const effectiveSteps =
    cookingSteps.length > 0
      ? cookingSteps.slice(0, 6)
      : ["Combine wet ingredients", "Fold in dry ingredients", "Cook or bake until done"];

  const colCount = Math.min(6, Math.max(2, effectiveSteps.length));
  const actions: FlowActionCell[] = [];

  // Map each step to the ingredient rows it mentions (or progressive cascade)
  let highestRowReached = 0;
  for (let c = 0; c < colCount; c++) {
    const stepText = effectiveSteps[c] ?? "mix";
    const stepLower = stepText.toLowerCase();
    const { verb, detail } = extractVerbAndDetailFromStep(stepText);

    const matchedRows: number[] = [];
    ingredients.forEach((ing, rIdx) => {
      const words = ing.item
        .toLowerCase()
        .replace(/[^a-z\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 4 && !["fresh", "large", "small", "chopped", "minced", "unsalted", "ground"].includes(w));
      if (words.some((w) => stepLower.includes(w))) {
        matchedRows.push(rIdx);
      }
    });

    let startRow = 0;
    let endRow = rowCount - 1;

    if (c === colCount - 1) {
      // Final column (bake / simmer / serve) spans all rows
      startRow = 0;
      endRow = rowCount - 1;
    } else if (matchedRows.length > 0) {
      const maxMatch = Math.max(...matchedRows);
      highestRowReached = Math.max(highestRowReached, maxMatch);
      startRow = c === 0 ? Math.min(...matchedRows) : 0;
      endRow = Math.max(startRow, highestRowReached);
    } else {
      // Progressive cascade across rows
      const progressiveEnd = Math.min(
        rowCount - 1,
        Math.floor(((c + 1) / colCount) * rowCount),
      );
      highestRowReached = Math.max(highestRowReached, progressiveEnd);
      startRow = 0;
      endRow = highestRowReached;
    }

    actions.push({
      id: `act-${c + 1}`,
      columnIndex: c,
      startRow,
      endRow,
      verb,
      detail,
    });
  }

  const stepNotes = effectiveSteps.map((text, idx) => ({
    id: `step-note-${idx + 1}`,
    title: `Column ${idx + 1}: ${actions[idx]?.verb ?? "Step"}`,
    summary: actions[idx]?.detail?.replace(/\n/g, " · ") || `Rows 1–${(actions[idx]?.endRow ?? 0) + 1}`,
    tips: [text],
  }));

  return {
    prepBanners,
    actions,
    columnCount: colCount,
    stepNotes,
  };
}

function guessCategory(title: string, rawCategory: string): {
  readonly category: RecipeCategory;
  readonly categoryLabel: string;
} {
  const combined = `${title} ${rawCategory}`.toLowerCase();
  if (/\b(soup|stew|chili|broth|chowder)\b/.test(combined)) {
    return { category: "soups", categoryLabel: "Soups & Stews" };
  }
  if (
    /\b(cookie|brownie|cake|pie|tart|galette|bread|muffin|pancake|waffle|scone|biscuit|dessert|sweet|loaf)\b/.test(
      combined,
    )
  ) {
    return { category: "baking", categoryLabel: "Baking & Desserts" };
  }
  if (/\b(salad|side|potato|cornbread|vegetable|slaw|dip)\b/.test(combined)) {
    return { category: "sides", categoryLabel: "Sides & Breads" };
  }
  return { category: "mains", categoryLabel: "Mains & Dinner" };
}

export function extractRecipeFromHtml(html: string, sourceUrl: string): RecipeItem {
  // 1. Search all <script type="application/ld+json"> blocks for a Schema.org Recipe
  let recipeJsonLd: Record<string, unknown> | null = null;
  const ldRegex =
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = ldRegex.exec(html)) !== null) {
    const rawJson = (match[1] ?? "").trim();
    if (!rawJson) continue;
    try {
      const parsed: unknown = JSON.parse(rawJson);
      const found = findRecipeNodeInJsonLd(parsed);
      if (found) {
        recipeJsonLd = found;
        break;
      }
    } catch {
      // Continue checking other script blocks
    }
  }

  const hostLabel = (() => {
    try {
      return new URL(sourceUrl).hostname.replace(/^www\./, "");
    } catch {
      return "Web Kitchen";
    }
  })();

  let title = "Imported Family Recipe";
  let subtitle = `Imported from ${hostLabel} and converted into Mom's step-by-step horizontal flow table.`;
  let heroImageUrl = "/images/recipe-placeholder.jpg";
  let prepMinutes = 15;
  let cookMinutes = 30;
  let servings = "6 servings";
  let cookName = `Imported (${hostLabel})`;
  let rawCategory = "";
  let rawIngredients: string[] = [];
  let rawSteps: string[] = [];

  if (recipeJsonLd) {
    if (typeof recipeJsonLd.name === "string" && recipeJsonLd.name.trim()) {
      title = decodeHtmlEntities(recipeJsonLd.name);
    }
    if (
      typeof recipeJsonLd.description === "string" &&
      recipeJsonLd.description.trim()
    ) {
      subtitle = stripTags(recipeJsonLd.description).slice(0, 320);
    }

    // Image can be string, array of strings, or ImageObject
    const imgField = recipeJsonLd.image;
    if (typeof imgField === "string" && imgField.startsWith("http")) {
      heroImageUrl = imgField;
    } else if (Array.isArray(imgField) && imgField.length > 0) {
      const first = imgField[0];
      if (typeof first === "string" && first.startsWith("http")) {
        heroImageUrl = first;
      } else if (
        first &&
        typeof first === "object" &&
        typeof (first as { url?: unknown }).url === "string"
      ) {
        heroImageUrl = String((first as { url: string }).url);
      }
    } else if (
      imgField &&
      typeof imgField === "object" &&
      typeof (imgField as { url?: unknown }).url === "string"
    ) {
      heroImageUrl = String((imgField as { url: string }).url);
    }

    const pMins = parseIsoDurationToMinutes(recipeJsonLd.prepTime);
    const cMins =
      parseIsoDurationToMinutes(recipeJsonLd.cookTime) ??
      parseIsoDurationToMinutes(recipeJsonLd.totalTime);
    if (pMins !== null) prepMinutes = pMins;
    if (cMins !== null) cookMinutes = cMins;

    if (typeof recipeJsonLd.recipeYield === "string") {
      servings = decodeHtmlEntities(recipeJsonLd.recipeYield);
    } else if (
      Array.isArray(recipeJsonLd.recipeYield) &&
      typeof recipeJsonLd.recipeYield[0] === "string"
    ) {
      servings = decodeHtmlEntities(String(recipeJsonLd.recipeYield[0]));
    }

    const authorField = recipeJsonLd.author;
    if (typeof authorField === "string") {
      cookName = decodeHtmlEntities(authorField);
    } else if (
      authorField &&
      typeof authorField === "object" &&
      !Array.isArray(authorField) &&
      typeof (authorField as { name?: unknown }).name === "string"
    ) {
      cookName = decodeHtmlEntities(String((authorField as { name: string }).name));
    } else if (
      Array.isArray(authorField) &&
      authorField[0] &&
      typeof (authorField[0] as { name?: unknown }).name === "string"
    ) {
      cookName = decodeHtmlEntities(
        String((authorField[0] as { name: string }).name),
      );
    }

    if (typeof recipeJsonLd.recipeCategory === "string") {
      rawCategory = recipeJsonLd.recipeCategory;
    } else if (Array.isArray(recipeJsonLd.recipeCategory)) {
      rawCategory = recipeJsonLd.recipeCategory.join(" ");
    }

    if (Array.isArray(recipeJsonLd.recipeIngredient)) {
      rawIngredients = recipeJsonLd.recipeIngredient
        .map((i) => stripTags(String(i)))
        .filter(Boolean);
    } else if (Array.isArray(recipeJsonLd.ingredients)) {
      rawIngredients = recipeJsonLd.ingredients
        .map((i) => stripTags(String(i)))
        .filter(Boolean);
    }

    rawSteps = extractInstructionsList(recipeJsonLd.recipeInstructions);
  }

  // 2. Fallback HTML meta / list extraction if JSON-LD was missing or incomplete
  if (title === "Imported Family Recipe") {
    const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const extractedTitle = stripTags(h1Match?.[1] ?? titleMatch?.[1] ?? "");
    if (extractedTitle) {
      title = extractedTitle.replace(/\s*[|\-–—].*$/, "").trim();
    }
  }

  const ogImgMatch =
    html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ??
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);
  if (
    heroImageUrl === "/images/recipe-placeholder.jpg" &&
    ogImgMatch?.[1]?.startsWith("http")
  ) {
    heroImageUrl = ogImgMatch[1];
  }

  if (rawIngredients.length === 0) {
    const liMatches = html.matchAll(
      /<li[^>]*class=["'][^"']*(?:ingredient|wprm-recipe-ingredient|tasty-recipes-ingredients)[^"']*["'][^>]*>([\s\S]*?)<\/li>/gi,
    );
    for (const m of liMatches) {
      const text = stripTags(m[1] ?? "");
      if (text.length > 2 && text.length < 180) {
        rawIngredients.push(text);
      }
    }
  }

  if (rawSteps.length === 0) {
    const stepMatches = html.matchAll(
      /<li[^>]*class=["'][^"']*(?:instruction|direction|step|wprm-recipe-instruction)[^"']*["'][^>]*>([\s\S]*?)<\/li>/gi,
    );
    for (const m of stepMatches) {
      const text = stripTags(m[1] ?? "");
      if (text.length > 5) {
        rawSteps.push(text);
      }
    }
  }

  if (rawIngredients.length === 0) {
    rawIngredients = [
      "1 cup (200 g) primary ingredient (edit in studio)",
      "2 large (100 g) secondary ingredient",
      "1/2 tsp. (3 g) seasoning & salt",
    ];
  }

  const parsedIngredients = rawIngredients
    .slice(0, 18)
    .map((line, idx) => parseRawIngredientLine(line, idx));

  const { prepBanners, actions, columnCount, stepNotes } =
    buildFlowTableFromIngredientsAndSteps(parsedIngredients, rawSteps);

  const { category, categoryLabel } = guessCategory(title, rawCategory);
  const slug =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || `imported-recipe-${Date.now()}`;

  const totalMins = prepMinutes + cookMinutes;

  return {
    slug,
    title,
    subtitle,
    category,
    categoryLabel,
    difficulty: totalMins > 75 ? "weekend" : "easy",
    difficultyLabel: `${totalMins > 75 ? "Weekend" : "Easy"} · ${totalMins}m`,
    tone: category === "baking" || category === "sides" ? "peach" : "sage",
    prepMinutes,
    cookMinutes,
    totalTimeLabel: `${totalMins}m total`,
    servings,
    rating: 5.0,
    reviewCount: 1,
    timesCooked: 1,
    cookName: cookName.slice(0, 75),
    cookRole: `Imported from ${hostLabel}`,
    cookAvatarUrl:
      "https://images.pexels.com/photos/1181742/pexels-photo-1181742.jpeg?auto=compress&cs=tinysrgb&w=160&h=160&fit=crop",
    heroImageUrl,
    heroImageAlt: title,
    handwrittenTag: `From ${hostLabel} ↓`,
    highlights: [
      `Imported from ${sourceUrl}`,
      ...rawSteps.slice(0, 4),
    ],
    beforeYouStart:
      prepBanners[0] ??
      "Read across the flow table columns from left to right before starting.",
    flowTable: {
      prepBanners,
      finishBanners: [],
      ingredients: parsedIngredients,
      actions,
      columnCount,
    },
    traditionalRecipe: {
      sourceUrl,
      ingredients: rawIngredients.slice(0, 40),
      instructions: rawSteps.slice(0, 40),
    },
    stepNotes,
    reviews: [],
  };
}

export async function handleImportRecipeFromUrl(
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

  if (request.method !== "POST") {
    return jsonResponse({ ok: false, message: "Method not allowed" }, 405);
  }

  try {
    const body = (await request.json()) as {
      url?: unknown;
      autoSave?: unknown;
    };
    const rawUrl = typeof body.url === "string" ? body.url.trim() : "";
    const autoSave = Boolean(body.autoSave);

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl);
    } catch {
      return jsonResponse(
        { ok: false, message: "Please enter a valid http:// or https:// recipe URL." },
        400,
      );
    }

    if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
      return jsonResponse(
        { ok: false, message: "Only http:// and https:// URLs are supported." },
        400,
      );
    }

    // Prevent SSRF to loopback/private networks
    const host = parsedUrl.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host.startsWith("192.168.") ||
      host.startsWith("10.") ||
      host.endsWith(".local")
    ) {
      return jsonResponse(
        { ok: false, message: "Public website URLs only." },
        400,
      );
    }

    const upstream = await fetch(parsedUrl.toString(), {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
      redirect: "follow",
    });

    if (!upstream.ok) {
      return jsonResponse(
        {
          ok: false,
          message: `The recipe website returned HTTP ${upstream.status}. Try copying the recipe or using another URL.`,
        },
        422,
      );
    }

    const html = await upstream.text();
    const extracted = extractRecipeFromHtml(html, parsedUrl.toString());
    const validated = RecipeItemSchema.safeParse(extracted);
    if (!validated.success) {
      return jsonResponse(
        {
          ok: false,
          message:
            validated.error.issues[0]?.message ??
            "Could not build a valid flow table from that page.",
        },
        422,
      );
    }

    if (autoSave) {
      const existing = await loadCustomRecipesFromKv(env);
      const updated = [
        validated.data,
        ...existing.filter((r) => r.slug !== validated.data.slug),
      ];
      const kv = getTenantsKv(env);
      await putJsonKv(kv, CUSTOM_RECIPES_KV_KEY, updated);
    }

    return jsonResponse({
      ok: true,
      recipe: validated.data,
      saved: autoSave,
      message: autoSave
        ? `Imported & saved "${validated.data.title}" (${validated.data.flowTable.ingredients.length} ingredients → ${validated.data.flowTable.columnCount} flow columns)!`
        : `Extracted "${validated.data.title}" (${validated.data.flowTable.ingredients.length} ingredients → ${validated.data.flowTable.columnCount} flow columns)! Review in the Visual Builder below and click Save.`,
    });
  } catch {
    return jsonResponse(
      {
        ok: false,
        message: "Failed to fetch or parse that recipe URL.",
      },
      500,
    );
  }
}
