import type { RecipeItem } from "../types/recipe.js";

export interface CartItemSource {
  readonly recipeSlug: string;
  readonly recipeTitle: string;
  readonly amountLabel: string;
}

export interface StoredCartItem {
  id: string;
  query: string;
  displayName: string;
  sources: CartItemSource[];
  quantity: number;
  removed: boolean;
  addedInWalmart: boolean;
}

const STORAGE_KEY = "mr_walmart_cart_v2";

export function cleanIngredientForWalmart(rawItem: string): string {
  const primary = rawItem.split(/\s*(?:\+|;)\s*/)[0] ?? rawItem;
  return primary
    .replace(/\([^)]*\)/g, " ")
    .replace(
      /\b(?:softened|melted|room temperature|chopped|finely|coarsely|diced|minced|sliced|grated|shredded|crushed|freshly|packed|sifted|divided|optional|to taste|peeled|cored|seeded|drained|rinsed|beaten|lightly|whisked|thawed|cooked|uncooked|cubed|halved|quartered|trimmed|torn|crumbled|toasted|roasted|warm|cold|chilled|hot|boiling|lukewarm)\b/gi,
      " ",
    )
    .replace(/,.*$/, "")
    .replace(/[^a-zA-Z0-9\s'-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function formatScaleLabel(scale: number): string {
  if (Math.abs(scale - 0.5) < 0.01) return "½×";
  return `${Math.round(scale * 100) / 100}×`;
}

export function loadCartItems(): StoredCartItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is StoredCartItem =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as { id?: unknown }).id === "string" &&
        typeof (item as { query?: unknown }).query === "string",
    );
  } catch {
    return [];
  }
}

export function saveCartItems(items: readonly StoredCartItem[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
  const activeCount = items.filter((i) => !i.removed).length;
  window.dispatchEvent(new CustomEvent("mr:cart-change", { detail: { count: activeCount } }));
}

export function loadCartCount(): number {
  return loadCartItems().filter((i) => !i.removed).length;
}

export function isIngredientInCart(rawItem: string): boolean {
  const cleaned = cleanIngredientForWalmart(rawItem).toLowerCase();
  if (!cleaned) return false;
  return loadCartItems().some(
    (item) => !item.removed && item.query.toLowerCase() === cleaned,
  );
}

export function addIngredientToCart(params: {
  recipeSlug: string;
  recipeTitle: string;
  amountText: string;
  metricText?: string;
  item: string;
  scale?: number;
}): StoredCartItem | null {
  const cleaned = cleanIngredientForWalmart(params.item || params.amountText);
  if (!cleaned) return null;

  const scale = params.scale && params.scale > 0 ? params.scale : 1;
  const scalePrefix = Math.abs(scale - 1) > 0.01 ? `${formatScaleLabel(scale)} of ` : "";
  const amountLabel =
    `${scalePrefix}${params.amountText}${params.metricText ? ` (${params.metricText})` : ""}`.trim() ||
    "1 item";

  const items = loadCartItems();
  const key = cleaned.toLowerCase();
  const existing = items.find((i) => i.query.toLowerCase() === key);

  if (existing) {
    existing.removed = false;
    const alreadyHasSource = existing.sources.some(
      (s) => s.recipeSlug === params.recipeSlug && s.amountLabel === amountLabel,
    );
    if (!alreadyHasSource) {
      existing.sources.push({
        recipeSlug: params.recipeSlug,
        recipeTitle: params.recipeTitle,
        amountLabel,
      });
    }
    saveCartItems(items);
    return existing;
  }

  const created: StoredCartItem = {
    id: `ci-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    query: cleaned,
    displayName: cleaned,
    sources: [
      {
        recipeSlug: params.recipeSlug,
        recipeTitle: params.recipeTitle,
        amountLabel,
      },
    ],
    quantity: 1,
    removed: false,
    addedInWalmart: false,
  };
  items.push(created);
  saveCartItems(items);
  return created;
}

export function addRecipeIngredientsToCart(recipe: RecipeItem, scale = 1): number {
  let added = 0;
  for (const ing of recipe.flowTable.ingredients) {
    const res = addIngredientToCart({
      recipeSlug: recipe.slug,
      recipeTitle: recipe.title,
      amountText: ing.amountText,
      metricText: ing.metricText,
      item: ing.item,
      scale,
    });
    if (res) added += 1;
  }
  return added;
}

export function clearCartItems(): void {
  saveCartItems([]);
}
