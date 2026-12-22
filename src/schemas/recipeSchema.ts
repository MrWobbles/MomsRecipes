import { z } from "zod";
import type {
  FlowActionCell,
  FlowIngredientRow,
  RecipeCategory,
  RecipeDifficulty,
  RecipeItem,
} from "../types/recipe.js";

export const FlowIngredientRowSchema = z.object({
  id: z.string().min(1),
  amountText: z.string(),
  baseAmount: z.number().positive().optional(),
  unit: z.string().optional(),
  metricText: z.string().optional(),
  baseMetric: z.number().positive().optional(),
  metricUnit: z.string().optional(),
  item: z.string().min(1),
});

export const FlowActionCellSchema = z.object({
  id: z.string().min(1),
  columnIndex: z.number().int().min(0),
  startRow: z.number().int().min(0),
  endRow: z.number().int().min(0),
  verb: z.string().min(1),
  detail: z.string().optional(),
});

export const FlowTableMatrixSchema = z.object({
  prepBanners: z.array(z.string().min(1)),
  finishBanners: z.array(z.string().min(1)).optional().default([]),
  ingredients: z.array(FlowIngredientRowSchema).min(1),
  actions: z.array(FlowActionCellSchema).min(1),
  columnCount: z.number().int().min(1).max(16),
});

export const RecipeNoteSectionSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  summary: z.string(),
  tips: z.array(z.string().min(1)),
});

export const TraditionalRecipeSchema = z.object({
  sourceUrl: z.string().trim().optional(),
  ingredients: z.array(z.string().trim().min(1)).default([]),
  instructions: z.array(z.string().trim().min(1)).default([]),
});

export const FamilyReviewSchema = z.object({
  author: z.string().min(1),
  role: z.string(),
  avatarUrl: z.string().optional(),
  stars: z.number().int().min(1).max(5).default(5),
  comment: z.string().min(1),
});

export const RecipeItemSchema = z.object({
  slug: z.string().trim().min(1).max(140),
  title: z.string().trim().min(1).max(200),
  subtitle: z.string().trim().min(1).max(1000),
  category: z.enum(["baking", "mains", "soups", "sides"]).default("baking"),
  categoryLabel: z.string().trim().min(1).max(80).default("Baking & Desserts"),
  difficulty: z.enum(["easy", "weekend", "heirloom"]).default("easy"),
  difficultyLabel: z.string().trim().min(1).max(80).default("Easy"),
  tone: z.enum(["peach", "sage"]).default("peach"),
  prepMinutes: z.coerce.number().int().min(0).max(2880).default(15),
  cookMinutes: z.coerce.number().int().min(0).max(2880).default(30),
  totalTimeLabel: z.string().trim().min(1).max(80).default("45m total"),
  servings: z.string().trim().min(1).max(120).default("8 servings"),
  rating: z.coerce.number().min(1).max(5).default(5.0),
  reviewCount: z.coerce.number().int().min(0).default(1),
  timesCooked: z.coerce.number().int().min(0).default(1),
  cookName: z.string().trim().min(1).max(120).default("Mom (Marion)"),
  cookRole: z.string().trim().max(160).default("Chief Baker & Flow-Table Architect"),
  cookAvatarUrl: z
    .string()
    .trim()
    .default(
      "https://images.pexels.com/photos/1181742/pexels-photo-1181742.jpeg?auto=compress&cs=tinysrgb&w=160&h=160&fit=crop",
    ),
  heroImageUrl: z
    .string()
    .trim()
    .default("/images/recipe-placeholder.jpg"),
  heroImageAlt: z.string().trim().default("Homemade family dish"),
  handwrittenTag: z.string().trim().default("From Mom's recipe box!"),
  highlights: z.array(z.string()).default([]),
  beforeYouStart: z
    .string()
    .trim()
    .default("Read through the flow table from left to right before starting."),
  flowTable: FlowTableMatrixSchema,
  traditionalRecipe: TraditionalRecipeSchema.optional(),
  stepNotes: z.array(RecipeNoteSectionSchema).default([]),
  reviews: z.array(FamilyReviewSchema).default([]),
});

function toSlug(input: string, fallbackIndex: number): string {
  const cleaned = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);
  return cleaned || `family-recipe-${Date.now()}-${fallbackIndex + 1}`;
}

function normalizeCategory(raw: unknown, title: string): {
  readonly category: RecipeCategory;
  readonly categoryLabel: string;
} {
  const str = `${typeof raw === "string" ? raw : ""} ${title}`.toLowerCase();
  if (str.includes("soup") || str.includes("stew") || str.includes("chili")) {
    return { category: "soups", categoryLabel: "Soups & Stews" };
  }
  if (str.includes("side") || str.includes("salad") || str.includes("potato") || str.includes("cornbread")) {
    return { category: "sides", categoryLabel: "Sides & Breads" };
  }
  if (
    str.includes("main") ||
    str.includes("dinner") ||
    str.includes("pasta") ||
    str.includes("chicken") ||
    str.includes("beef") ||
    str.includes("pork") ||
    str.includes("lasagna") ||
    str.includes("gravy") ||
    str.includes("sauce")
  ) {
    return { category: "mains", categoryLabel: "Mains & Dinner" };
  }
  return { category: "baking", categoryLabel: "Baking & Desserts" };
}

function normalizeDifficulty(raw: unknown): RecipeDifficulty {
  const str = typeof raw === "string" ? raw.toLowerCase() : "";
  if (str.includes("weekend") || str.includes("medium") || str.includes("intermediate")) {
    return "weekend";
  }
  if (str.includes("heirloom") || str.includes("hard") || str.includes("advanced")) {
    return "heirloom";
  }
  return "easy";
}

function normalizeSingleRecipeCandidate(
  candidate: unknown,
  idx: number,
): { readonly ok: true; readonly recipe: RecipeItem } | { readonly ok: false; readonly error: string } {
  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
    return {
      ok: false,
      error: `Recipe #${idx + 1}: Expected a JSON object { ... }.`,
    };
  }

  const obj = candidate as Record<string, unknown>;
  const rawTitle =
    typeof obj.title === "string"
      ? obj.title.trim()
      : typeof obj.name === "string"
        ? obj.name.trim()
        : "";

  if (!rawTitle) {
    return {
      ok: false,
      error: `Recipe #${idx + 1}: Missing required "title" (or "name") field.`,
    };
  }

  const slug =
    typeof obj.slug === "string" && obj.slug.trim()
      ? toSlug(obj.slug.trim(), idx)
      : toSlug(rawTitle, idx);

  const subtitle =
    typeof obj.subtitle === "string" && obj.subtitle.trim()
      ? obj.subtitle.trim()
      : typeof obj.description === "string" && obj.description.trim()
        ? obj.description.trim()
        : `${rawTitle} — formatted in Mom's step-by-step horizontal flow table.`;

  const { category, categoryLabel } = normalizeCategory(obj.category, rawTitle);
  const difficulty = normalizeDifficulty(obj.difficulty);
  const prepMinutes = Math.max(0, Number(obj.prepMinutes ?? obj.prepTime ?? 15) || 15);
  const cookMinutes = Math.max(0, Number(obj.cookMinutes ?? obj.cookTime ?? 30) || 30);
  const totalMins = prepMinutes + cookMinutes;

  // Normalize flowTable (or build one from top-level ingredients/actions/steps if provided flat)
  const rawFt =
    obj.flowTable && typeof obj.flowTable === "object" && !Array.isArray(obj.flowTable)
      ? (obj.flowTable as Record<string, unknown>)
      : obj;

  const rawBanners = Array.isArray(rawFt.prepBanners)
    ? rawFt.prepBanners
    : Array.isArray(obj.prepBanners)
      ? obj.prepBanners
      : typeof rawFt.prepBanner === "string"
        ? [rawFt.prepBanner]
        : [];
  const prepBanners =
    rawBanners.map((b) => String(b).trim()).filter(Boolean).length > 0
      ? rawBanners.map((b) => String(b).trim()).filter(Boolean)
      : ["Prep ingredients and preheat pan or oven as needed"];

  const rawFinishBanners = Array.isArray(rawFt.finishBanners)
    ? rawFt.finishBanners
    : Array.isArray(obj.finishBanners)
      ? obj.finishBanners
      : typeof rawFt.finishBanner === "string"
        ? [rawFt.finishBanner]
        : [];
  const finishBanners = rawFinishBanners.map((b) => String(b).trim()).filter(Boolean);

  const rawIngs = Array.isArray(rawFt.ingredients)
    ? rawFt.ingredients
    : Array.isArray(obj.ingredients)
      ? obj.ingredients
      : Array.isArray(obj.recipeIngredient)
        ? obj.recipeIngredient
        : [];

  if (rawIngs.length === 0) {
    return {
      ok: false,
      error: `Recipe #${idx + 1} ("${rawTitle}"): Missing "flowTable.ingredients" array.`,
    };
  }

  const ingredients: FlowIngredientRow[] = rawIngs.map((ing, rIdx) => {
    if (typeof ing === "string") {
      return {
        id: `ing-${rIdx + 1}`,
        amountText: "",
        item: ing.trim() || `Ingredient ${rIdx + 1}`,
      };
    }
    const ingObj = (ing && typeof ing === "object" ? ing : {}) as Record<string, unknown>;
    const amountText = String(
      ingObj.amountText ?? ingObj.amount ?? ingObj.qty ?? ingObj.quantity ?? "",
    ).trim();
    const metricText =
      typeof ingObj.metricText === "string"
        ? ingObj.metricText.trim()
        : typeof ingObj.metric === "string"
          ? ingObj.metric.trim()
          : undefined;
    const item = String(
      ingObj.item ?? ingObj.name ?? ingObj.ingredient ?? `Ingredient ${rIdx + 1}`,
    ).trim();

    const baseAmount =
      typeof ingObj.baseAmount === "number" && ingObj.baseAmount > 0
        ? ingObj.baseAmount
        : undefined;
    const baseMetric =
      typeof ingObj.baseMetric === "number" && ingObj.baseMetric > 0
        ? ingObj.baseMetric
        : undefined;

    return {
      id: typeof ingObj.id === "string" && ingObj.id.trim() ? ingObj.id.trim() : `ing-${rIdx + 1}`,
      amountText,
      baseAmount,
      unit: typeof ingObj.unit === "string" ? ingObj.unit : undefined,
      metricText: metricText || undefined,
      baseMetric,
      metricUnit: typeof ingObj.metricUnit === "string" ? ingObj.metricUnit : undefined,
      item: item || `Ingredient ${rIdx + 1}`,
    };
  });

  const maxRowIdx = Math.max(0, ingredients.length - 1);
  const rawActs = Array.isArray(rawFt.actions)
    ? rawFt.actions
    : Array.isArray(obj.actions)
      ? obj.actions
      : Array.isArray(rawFt.steps)
        ? rawFt.steps
        : Array.isArray(obj.steps)
          ? obj.steps
          : [];

  let actions: FlowActionCell[];
  if (rawActs.length === 0) {
    actions = [
      {
        id: "act-1",
        columnIndex: 0,
        startRow: 0,
        endRow: maxRowIdx,
        verb: "combine & cook",
      },
    ];
  } else {
    // Detect if the user wrote 1-based row/column numbers instead of 0-based
    const allStartRows = rawActs
      .filter((a) => a && typeof a === "object")
      .map((a) => Number((a as Record<string, unknown>).startRow ?? 0));
    const allCols = rawActs
      .filter((a) => a && typeof a === "object")
      .map((a) => Number((a as Record<string, unknown>).columnIndex ?? (a as Record<string, unknown>).column ?? 0));
    const usesOneBasedRows =
      allStartRows.length > 0 &&
      !allStartRows.includes(0) &&
      Math.max(...allStartRows) >= ingredients.length;
    const usesOneBasedCols =
      allCols.length > 0 && !allCols.includes(0) && Math.min(...allCols) >= 1;

    actions = rawActs.map((act, aIdx) => {
      if (typeof act === "string") {
        return {
          id: `act-${aIdx + 1}`,
          columnIndex: aIdx,
          startRow: 0,
          endRow: maxRowIdx,
          verb: act.slice(0, 40),
        };
      }
      const actObj = (act && typeof act === "object" ? act : {}) as Record<string, unknown>;
      const rawCol = Number(actObj.columnIndex ?? actObj.column ?? actObj.col ?? aIdx) || 0;
      const colIdx = Math.max(0, usesOneBasedCols ? rawCol - 1 : rawCol);

      const rawStart = Number(actObj.startRow ?? actObj.fromRow ?? 0) || 0;
      const rawEnd = Number(actObj.endRow ?? actObj.toRow ?? rawStart) || rawStart;

      const startRow = Math.min(
        maxRowIdx,
        Math.max(0, usesOneBasedRows ? rawStart - 1 : rawStart),
      );
      const endRow = Math.min(
        maxRowIdx,
        Math.max(startRow, usesOneBasedRows ? rawEnd - 1 : rawEnd),
      );

      const verb = String(actObj.verb ?? actObj.action ?? actObj.label ?? "mix").trim() || "mix";
      const detail =
        typeof actObj.detail === "string" && actObj.detail.trim()
          ? actObj.detail.trim()
          : typeof actObj.note === "string" && actObj.note.trim()
            ? actObj.note.trim()
            : undefined;

      return {
        id:
          typeof actObj.id === "string" && actObj.id.trim()
            ? actObj.id.trim()
            : `act-${aIdx + 1}`,
        columnIndex: colIdx,
        startRow,
        endRow,
        verb,
        detail,
      };
    });
  }

  const maxActionCol = Math.max(0, ...actions.map((a) => a.columnIndex)) + 1;
  const declaredCols = Number(rawFt.columnCount ?? 0) || maxActionCol;
  const columnCount = Math.min(16, Math.max(maxActionCol, declaredCols, 1));

  const normalizedCandidate: RecipeItem = {
    slug,
    title: rawTitle,
    subtitle,
    category,
    categoryLabel:
      typeof obj.categoryLabel === "string" && obj.categoryLabel.trim()
        ? obj.categoryLabel.trim()
        : categoryLabel,
    difficulty,
    difficultyLabel:
      typeof obj.difficultyLabel === "string" && obj.difficultyLabel.trim()
        ? obj.difficultyLabel.trim()
        : `${difficulty.charAt(0).toUpperCase() + difficulty.slice(1)} · ${totalMins}m`,
    tone: obj.tone === "sage" || obj.tone === "peach" ? obj.tone : category === "baking" ? "peach" : "sage",
    prepMinutes,
    cookMinutes,
    totalTimeLabel:
      typeof obj.totalTimeLabel === "string" && obj.totalTimeLabel.trim()
        ? obj.totalTimeLabel.trim()
        : `${totalMins}m total`,
    servings:
      typeof obj.servings === "string" && obj.servings.trim()
        ? obj.servings.trim()
        : typeof obj.yield === "string" && obj.yield.trim()
          ? obj.yield.trim()
          : "8 servings",
    rating: Math.min(5, Math.max(1, Number(obj.rating ?? 5) || 5)),
    reviewCount: Math.max(0, Number(obj.reviewCount ?? 1) || 1),
    timesCooked: Math.max(0, Number(obj.timesCooked ?? 1) || 1),
    cookName:
      typeof obj.cookName === "string" && obj.cookName.trim()
        ? obj.cookName.trim()
        : typeof obj.author === "string" && obj.author.trim()
          ? obj.author.trim()
          : "Mom (Marion)",
    cookRole:
      typeof obj.cookRole === "string" && obj.cookRole.trim()
        ? obj.cookRole.trim()
        : "Family Kitchen Contributor",
    cookAvatarUrl:
      typeof obj.cookAvatarUrl === "string" && obj.cookAvatarUrl.trim()
        ? obj.cookAvatarUrl.trim()
        : "https://images.pexels.com/photos/1181742/pexels-photo-1181742.jpeg?auto=compress&cs=tinysrgb&w=160&h=160&fit=crop",
    heroImageUrl:
      typeof obj.heroImageUrl === "string" &&
      obj.heroImageUrl.trim() &&
      !obj.heroImageUrl.includes("pexels.com/photos/45202/brownie")
        ? obj.heroImageUrl.trim()
        : typeof obj.image === "string" &&
            obj.image.trim() &&
            !obj.image.includes("pexels.com/photos/45202/brownie")
          ? obj.image.trim()
          : "/images/recipe-placeholder.jpg",
    heroImageAlt:
      typeof obj.heroImageAlt === "string" && obj.heroImageAlt.trim()
        ? obj.heroImageAlt.trim()
        : rawTitle,
    handwrittenTag:
      typeof obj.handwrittenTag === "string" && obj.handwrittenTag.trim()
        ? obj.handwrittenTag.trim()
        : "From Mom's recipe box!",
    highlights: Array.isArray(obj.highlights)
      ? obj.highlights.map((h) => String(h).trim()).filter(Boolean)
      : [],
    beforeYouStart:
      typeof obj.beforeYouStart === "string" && obj.beforeYouStart.trim()
        ? obj.beforeYouStart.trim()
        : "Read across the flow table columns from left to right before starting.",
    flowTable: {
      prepBanners,
      finishBanners,
      ingredients,
      actions,
      columnCount,
    },
    traditionalRecipe: (() => {
      const parsedTrad = TraditionalRecipeSchema.safeParse(obj.traditionalRecipe);
      if (
        parsedTrad.success &&
        (parsedTrad.data.ingredients.length > 0 || parsedTrad.data.instructions.length > 0)
      ) {
        return parsedTrad.data;
      }
      return undefined;
    })(),
    stepNotes: Array.isArray(obj.stepNotes)
      ? obj.stepNotes
          .map((s) => RecipeNoteSectionSchema.safeParse(s))
          .filter((r) => r.success)
          .map((r) => r.data)
      : [],
    reviews: Array.isArray(obj.reviews)
      ? obj.reviews
          .map((rev) => FamilyReviewSchema.safeParse(rev))
          .filter((r) => r.success)
          .map((r) => r.data)
      : [],
  };

  const finalCheck = RecipeItemSchema.safeParse(normalizedCandidate);
  if (!finalCheck.success) {
    const issue = finalCheck.error.issues[0];
    return {
      ok: false,
      error: `Recipe #${idx + 1} ("${rawTitle}") — ${issue?.path.join(".") || "field"}: ${
        issue?.message ?? "Invalid value"
      }`,
    };
  }

  return { ok: true, recipe: finalCheck.data };
}

/**
 * Normalizes and validates any bulk JSON input:
 * - A single recipe object `{ ... }`
 * - An array of recipe objects `[ { ... }, ... ]`
 * - A wrapper object `{ "recipes": [ ... ] }` or `{ "data": [ ... ] }`
 * - An object map keyed by slug `{ "my-slug": { ... } }`
 */
export function parseAndNormalizeBulkRecipes(rawPayload: unknown):
  | { readonly ok: true; readonly recipes: readonly RecipeItem[] }
  | { readonly ok: false; readonly error: string } {
  if (!rawPayload || typeof rawPayload !== "object") {
    return {
      ok: false,
      error: "JSON must be a recipe object { ... } or an array of recipes [ { ... } ].",
    };
  }

  let candidateArray: unknown[];
  if (Array.isArray(rawPayload)) {
    candidateArray = rawPayload;
  } else {
    const obj = rawPayload as Record<string, unknown>;
    if (Array.isArray(obj.recipes)) {
      candidateArray = obj.recipes;
    } else if (Array.isArray(obj.data)) {
      candidateArray = obj.data;
    } else if (Array.isArray(obj.items)) {
      candidateArray = obj.items;
    } else if (
      "title" in obj ||
      "name" in obj ||
      "flowTable" in obj ||
      "ingredients" in obj
    ) {
      candidateArray = [obj];
    } else {
      // Check if it's a dictionary of recipes keyed by slug
      const values = Object.values(obj).filter(
        (v) => v && typeof v === "object" && !Array.isArray(v),
      );
      if (values.length > 0) {
        candidateArray = values;
      } else {
        return {
          ok: false,
          error:
            'Could not find any recipes in JSON. Provide a recipe with "title" and "flowTable" (or an array of recipes).',
        };
      }
    }
  }

  if (candidateArray.length === 0) {
    return { ok: false, error: "The recipe array is empty." };
  }

  const validRecipes: RecipeItem[] = [];
  for (let i = 0; i < candidateArray.length; i++) {
    const res = normalizeSingleRecipeCandidate(candidateArray[i], i);
    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    validRecipes.push(res.recipe);
  }

  return { ok: true, recipes: validRecipes };
}

export const AdminLoginSchema = z.object({
  email: z.string().trim().email("Please enter a valid admin email."),
  password: z.string().min(6, "Password / access code must be at least 6 characters."),
});

export const ContactInquirySchema = z.object({
  name: z.string().trim().min(2, "Please tell us your name (2+ characters).").max(100),
  email: z.string().trim().email("Please enter a valid email address."),
  topic: z.string().trim().min(2).max(80),
  message: z.string().trim().min(10, "Please share a little more detail (10+ characters).").max(4000),
});

export const NewsletterSubscribeSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
});

export type ContactInquiryPayload = z.infer<typeof ContactInquirySchema>;
export type NewsletterSubscribePayload = z.infer<typeof NewsletterSubscribeSchema>;
export type AdminLoginPayload = z.infer<typeof AdminLoginSchema>;
