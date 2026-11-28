import type {
  IngredientNutritionMatch,
  NutrientTotals,
  RecipeNutritionReport,
} from "../../src/types/nutrition.js";
import type { Env } from "../_lib/types.js";

interface IncomingIngredient {
  readonly amountText?: string;
  readonly metricText?: string;
  readonly item?: string;
}

interface NutritionRequestBody {
  readonly slug?: string;
  readonly servingsText?: string;
  readonly ingredients?: IncomingIngredient[];
}

interface FdcFoodNutrient {
  readonly nutrientId?: number;
  readonly nutrientNumber?: string;
  readonly nutrientName?: string;
  readonly unitName?: string;
  readonly value?: number;
}

interface FdcFoodItem {
  readonly fdcId: number;
  readonly description: string;
  readonly dataType?: string;
  readonly foodNutrients?: FdcFoodNutrient[];
}

interface FdcSearchResponse {
  readonly foods?: FdcFoodItem[];
}

interface CachedFoodPer100g {
  readonly fdcId: number;
  readonly description: string;
  readonly per100g: NutrientTotals;
}

const FDC_API_URL = "https://api.nal.usda.gov/fdc/v1/foods/search";
const FOOD_CACHE_TTL = 60 * 60 * 24 * 30; // 30 days
const RECIPE_CACHE_TTL = 60 * 60 * 24 * 7; // 7 days

function emptyNutrients(): NutrientTotals {
  return {
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    saturatedFat: 0,
    fiber: 0,
    sugars: 0,
    sodium: 0,
    cholesterol: 0,
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function scaleNutrients(n: NutrientTotals, factor: number): NutrientTotals {
  return {
    calories: Math.round(n.calories * factor),
    protein: round1(n.protein * factor),
    carbs: round1(n.carbs * factor),
    fat: round1(n.fat * factor),
    saturatedFat: round1(n.saturatedFat * factor),
    fiber: round1(n.fiber * factor),
    sugars: round1(n.sugars * factor),
    sodium: Math.round(n.sodium * factor),
    cholesterol: Math.round(n.cholesterol * factor),
  };
}

function addNutrients(a: NutrientTotals, b: NutrientTotals): NutrientTotals {
  return {
    calories: a.calories + b.calories,
    protein: round1(a.protein + b.protein),
    carbs: round1(a.carbs + b.carbs),
    fat: round1(a.fat + b.fat),
    saturatedFat: round1(a.saturatedFat + b.saturatedFat),
    fiber: round1(a.fiber + b.fiber),
    sugars: round1(a.sugars + b.sugars),
    sodium: a.sodium + b.sodium,
    cholesterol: a.cholesterol + b.cholesterol,
  };
}

function parseLeadingNumber(text: string): { qty: number; rest: string } | null {
  const s = text
    .trim()
    .replace(/½/g, "1/2")
    .replace(/¼/g, "1/4")
    .replace(/¾/g, "3/4")
    .replace(/⅓/g, "1/3")
    .replace(/⅔/g, "2/3")
    .replace(/⅛/g, "1/8");

  const mixed = /^(\d+)\s+(\d+)\/(\d+)(.*)$/.exec(s);
  if (mixed) {
    const den = Number(mixed[3]);
    if (den > 0) {
      return { qty: Number(mixed[1]) + Number(mixed[2]) / den, rest: mixed[4] ?? "" };
    }
  }
  const frac = /^(\d+)\/(\d+)(.*)$/.exec(s);
  if (frac) {
    const den = Number(frac[2]);
    if (den > 0) {
      return { qty: Number(frac[1]) / den, rest: frac[3] ?? "" };
    }
  }
  const dec = /^(\d+(?:\.\d+)?)(.*)$/.exec(s);
  if (dec) {
    const val = Number(dec[1]);
    if (Number.isFinite(val)) {
      return { qty: val, rest: dec[2] ?? "" };
    }
  }
  return null;
}

function parseServingsCount(servingsText: string): number {
  const m = /(\d+(?:\.\d+)?)/.exec(servingsText);
  if (!m) return 1;
  const val = Math.round(Number(m[1]));
  return val >= 1 && val <= 200 ? val : 1;
}

function extractMetricGrams(text: string): number | null {
  if (!text) return null;
  const gMatch = /(\d+(?:\.\d+)?)\s*(?:g|grams?)\b/i.exec(text);
  if (gMatch) return Number(gMatch[1]);
  const kgMatch = /(\d+(?:\.\d+)?)\s*(?:kg|kilograms?)\b/i.exec(text);
  if (kgMatch) return Number(kgMatch[1]) * 1000;
  const mlMatch = /(\d+(?:\.\d+)?)\s*(?:ml|milliliters?)\b/i.exec(text);
  if (mlMatch) return Number(mlMatch[1]);
  const lMatch = /(\d+(?:\.\d+)?)\s*(?:l|liters?)\b/i.exec(text);
  if (lMatch) return Number(lMatch[1]) * 1000;
  const ozMatch = /(\d+(?:\.\d+)?)\s*(?:oz|ounces?)\b/i.exec(text);
  if (ozMatch) return Number(ozMatch[1]) * 28.35;
  return null;
}

function estimateCupGrams(itemLower: string): number {
  if (/\bflour\b/.test(itemLower)) return 125;
  if (/\bcocoa\b/.test(itemLower)) return 85;
  if (/\bpowdered sugar|confectioners/.test(itemLower)) return 120;
  if (/\bbrown sugar\b/.test(itemLower)) return 213;
  if (/\bsugar\b/.test(itemLower)) return 200;
  if (/\bbutter\b/.test(itemLower)) return 227;
  if (/\boil\b/.test(itemLower)) return 218;
  if (/\bhoney|maple syrup|molasses|corn syrup\b/.test(itemLower)) return 320;
  if (/\bmilk|water|cream|broth|stock|yogurt|buttermilk|juice\b/.test(itemLower)) return 240;
  if (/\boats|oatmeal\b/.test(itemLower)) return 90;
  if (/\brice\b/.test(itemLower)) return 185;
  if (/\bchocolate chip|walnut|pecan|almond|nut\b/.test(itemLower)) return 150;
  if (/\bcheese\b/.test(itemLower)) return 113;
  if (/\bberr(?:y|ies)|blueberr|strawberr|raspberr\b/.test(itemLower)) return 148;
  if (/\bspinach|lettuce|kale|arugula|herb|parsley|cilantro\b/.test(itemLower)) return 30;
  return 160;
}

function estimateGramsFromAmount(
  amountText: string,
  metricText: string,
  item: string,
): number {
  const fromMetric = extractMetricGrams(metricText) ?? extractMetricGrams(amountText);
  if (fromMetric !== null && fromMetric > 0) {
    return Math.round(fromMetric * 10) / 10;
  }

  const parsed = parseLeadingNumber(amountText);
  const qty = parsed ? parsed.qty : 1;
  const unitStr = (parsed ? parsed.rest : amountText).trim().toLowerCase();
  const itemLower = item.toLowerCase();

  if (/^cups?\b/.test(unitStr)) return round1(qty * estimateCupGrams(itemLower));
  if (/^(?:tbsp|tbs|tablespoons?)\b/.test(unitStr)) {
    return round1(qty * (estimateCupGrams(itemLower) / 16));
  }
  if (/^(?:tsp|teaspoons?)\b/.test(unitStr)) {
    return round1(qty * (estimateCupGrams(itemLower) / 48));
  }
  if (/^(?:oz|ounces?)\b/.test(unitStr)) return round1(qty * 28.35);
  if (/^(?:lb|lbs|pounds?)\b/.test(unitStr)) return round1(qty * 453.6);
  if (/^(?:sticks?)\b/.test(unitStr)) return round1(qty * 113.4);
  if (/^(?:pinch|dash)\b/.test(unitStr)) return round1(qty * 0.5);
  if (/^(?:cloves?)\b/.test(unitStr)) return round1(qty * 4);
  if (/^(?:slices?)\b/.test(unitStr)) return round1(qty * 28);
  if (/^(?:cans?)\b/.test(unitStr)) return round1(qty * 400);
  if (/^(?:packages?|pkgs?)\b/.test(unitStr)) return round1(qty * 225);

  // Unitless counts (e.g. "2 large eggs", "1 banana", "3 carrots")
  if (/\begg\b|\beggs\b/.test(itemLower)) return round1(qty * 50);
  if (/\bbanana/.test(itemLower)) return round1(qty * 118);
  if (/\bapple/.test(itemLower)) return round1(qty * 182);
  if (/\blemon|lime\b/.test(itemLower)) return round1(qty * 58);
  if (/\bonion/.test(itemLower)) return round1(qty * 110);
  if (/\bgarlic/.test(itemLower)) return round1(qty * 4);
  if (/\bpotato/.test(itemLower)) return round1(qty * 170);
  if (/\bcarrot/.test(itemLower)) return round1(qty * 61);
  if (/\btomato/.test(itemLower)) return round1(qty * 123);
  if (/\bchicken breast/.test(itemLower)) return round1(qty * 174);

  return round1(Math.max(10, qty * 60));
}

function cleanFoodQuery(rawItem: string): string {
  // Take primary ingredient before "+" or "&" if combined on one row, strip prep adjectives
  const primary = rawItem.split(/\s*(?:\+|&|;)\s*/)[0] ?? rawItem;
  return primary
    .replace(/\([^)]*\)/g, " ")
    .replace(
      /\b(?:softened|melted|room temperature|chopped|finely|coarsely|diced|minced|sliced|grated|shredded|crushed|freshly|fresh|packed|sifted|divided|optional|to taste|peeled|cored|seeded|drained|rinsed|beaten|lightly|whisked|thawed|cooked|uncooked|cubed|halved|quartered|trimmed|torn|crumbled|toasted|roasted|warm|cold|chilled|hot|boiling|lukewarm|unsalted|salted|large|medium|small|extra)\b/gi,
      " ",
    )
    .replace(/,.*$/, "")
    .replace(/[^a-zA-Z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 70);
}

function extractPer100gNutrients(food: FdcFoodItem): NutrientTotals {
  const list = food.foodNutrients ?? [];
  const getByNumbers = (nums: readonly string[], unitFilter?: string): number => {
    for (const num of nums) {
      const hit = list.find((n) => {
        const numMatch =
          String(n.nutrientNumber ?? "") === num || String(n.nutrientId ?? "") === num;
        if (!numMatch) return false;
        if (unitFilter && n.unitName && n.unitName.toUpperCase() !== unitFilter) {
          return false;
        }
        return typeof n.value === "number" && Number.isFinite(n.value);
      });
      if (hit && typeof hit.value === "number") return hit.value;
    }
    return 0;
  };

  return {
    calories: getByNumbers(["208", "1008"], "KCAL") || getByNumbers(["208", "1008"]),
    protein: getByNumbers(["203", "1003"]),
    carbs: getByNumbers(["205", "1005"]),
    fat: getByNumbers(["204", "1004"]),
    saturatedFat: getByNumbers(["606", "1258"]),
    fiber: getByNumbers(["291", "1079"]),
    sugars: getByNumbers(["269", "2000", "1235"]),
    sodium: getByNumbers(["307", "1093"]),
    cholesterol: getByNumbers(["601", "1253"]),
  };
}

async function lookupFoodInUsdaFdc(
  query: string,
  apiKey: string,
  env: Env,
): Promise<CachedFoodPer100g | null> {
  if (!query) return null;
  const cacheKey = `fdc_food_v1:${query.toLowerCase()}`;

  if (env.TENANTS_KV) {
    try {
      const cached = await env.TENANTS_KV.get(cacheKey);
      if (cached) {
        return JSON.parse(cached) as CachedFoodPer100g;
      }
    } catch {
      // Ignore cache read error
    }
  }

  const doSearch = async (dataTypes?: readonly string[]): Promise<FdcFoodItem | null> => {
    const params = new URLSearchParams({
      api_key: apiKey,
      query,
      pageSize: "3",
    });
    if (dataTypes && dataTypes.length > 0) {
      params.set("dataType", dataTypes.join(","));
    }
    const res = await fetch(`${FDC_API_URL}?${params.toString()}`, {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as FdcSearchResponse;
    const foods = data.foods ?? [];
    if (foods.length === 0) return null;
    // Prefer Foundation or SR Legacy over Survey/Branded when available
    return (
      foods.find((f) => f.dataType === "Foundation") ??
      foods.find((f) => f.dataType === "SR Legacy") ??
      foods[0] ??
      null
    );
  };

  let food = await doSearch(["Foundation", "SR Legacy", "Survey (FNDDS)"]);
  if (!food) {
    food = await doSearch();
  }
  if (!food) return null;

  const entry: CachedFoodPer100g = {
    fdcId: food.fdcId,
    description: food.description,
    per100g: extractPer100gNutrients(food),
  };

  if (env.TENANTS_KV) {
    try {
      await env.TENANTS_KV.put(cacheKey, JSON.stringify(entry), {
        expirationTtl: FOOD_CACHE_TTL,
      });
    } catch {
      // Ignore cache write error
    }
  }

  return entry;
}

async function hashPayload(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .slice(0, 12)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function handleRecipeNutrition(
  request: Request,
  env: Env,
): Promise<Response> {
  if (request.method !== "POST") {
    return Response.json({ ok: false, message: "Method not allowed." }, { status: 405 });
  }

  let body: NutritionRequestBody;
  try {
    body = (await request.json()) as NutritionRequestBody;
  } catch {
    return Response.json({ ok: false, message: "Invalid JSON body." }, { status: 400 });
  }

  const rawIngredients = Array.isArray(body.ingredients) ? body.ingredients.slice(0, 40) : [];
  if (rawIngredients.length === 0) {
    return Response.json(
      { ok: false, message: "At least one ingredient is required." },
      { status: 400 },
    );
  }

  const servingsLabel = (body.servingsText ?? "1 serving").trim() || "1 serving";
  const servings = parseServingsCount(servingsLabel);
  const apiKey = (env.USDA_FDC_API_KEY ?? "").trim() || "DEMO_KEY";
  const usingDemoKey = apiKey === "DEMO_KEY";

  const signature = await hashPayload(
    JSON.stringify({ servingsLabel, ingredients: rawIngredients }),
  );
  const recipeCacheKey = `fdc_recipe_v1:${signature}`;

  if (env.TENANTS_KV) {
    try {
      const cachedReport = await env.TENANTS_KV.get(recipeCacheKey);
      if (cachedReport) {
        const parsed = JSON.parse(cachedReport) as RecipeNutritionReport;
        return Response.json({
          ok: true,
          report: { ...parsed, cached: true },
        });
      }
    } catch {
      // Ignore cache error
    }
  }

  // Look up ingredients in parallel (capped cleanly)
  const matches: IngredientNutritionMatch[] = await Promise.all(
    rawIngredients.map(async (ing) => {
      const amountText = (ing.amountText ?? "").trim();
      const metricText = (ing.metricText ?? "").trim();
      const item = (ing.item ?? "").trim();
      const rawLine = [amountText, metricText ? `(${metricText})` : "", item]
        .filter(Boolean)
        .join(" ");
      const query = cleanFoodQuery(item || amountText);
      const estimatedGrams = estimateGramsFromAmount(amountText, metricText, item);

      try {
        const found = await lookupFoodInUsdaFdc(query, apiKey, env);
        if (found) {
          const scaled = scaleNutrients(found.per100g, estimatedGrams / 100);
          return {
            rawLine,
            query,
            matchedName: found.description,
            fdcId: found.fdcId,
            estimatedGrams,
            nutrients: scaled,
            matched: true,
          };
        }
      } catch {
        // Fallback to unmatched row
      }

      return {
        rawLine,
        query,
        matchedName: null,
        fdcId: null,
        estimatedGrams,
        nutrients: emptyNutrients(),
        matched: false,
      };
    }),
  );

  const entireRecipe = matches.reduce(
    (acc, m) => addNutrients(acc, m.nutrients),
    emptyNutrients(),
  );
  const perServing = scaleNutrients(entireRecipe, 1 / servings);
  const matchedCount = matches.filter((m) => m.matched).length;

  const report: RecipeNutritionReport = {
    servings,
    servingsLabel,
    entireRecipe,
    perServing,
    ingredients: matches,
    matchedCount,
    totalCount: matches.length,
    source: "usda-fdc",
    usingDemoKey,
    cached: false,
  };

  if (env.TENANTS_KV && matchedCount > 0) {
    try {
      await env.TENANTS_KV.put(recipeCacheKey, JSON.stringify(report), {
        expirationTtl: RECIPE_CACHE_TTL,
      });
    } catch {
      // Ignore cache write error
    }
  }

  return Response.json({ ok: true, report });
}
