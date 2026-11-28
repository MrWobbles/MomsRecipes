export interface WalmartProductOption {
  readonly itemId: string;
  readonly name: string;
  readonly salePrice: number | null;
  readonly thumbnailUrl: string;
  readonly productUrl: string;
  readonly addToCartUrl: string;
  readonly brandName?: string;
  readonly availableOnline: boolean;
}

export interface WalmartIngredientSearchResult {
  readonly query: string;
  readonly searchUrl: string;
  readonly options: readonly WalmartProductOption[];
}

export interface WalmartSearchResponse {
  readonly ok: boolean;
  readonly configured: boolean;
  readonly mode: "walmart-api" | "fallback";
  readonly message?: string;
  readonly results: readonly WalmartIngredientSearchResult[];
}

export interface MealPlanEntry {
  readonly slug: string;
  readonly scale: number;
}
