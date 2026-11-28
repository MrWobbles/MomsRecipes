export interface NutrientTotals {
  readonly calories: number;
  readonly protein: number;
  readonly carbs: number;
  readonly fat: number;
  readonly saturatedFat: number;
  readonly fiber: number;
  readonly sugars: number;
  readonly sodium: number;
  readonly cholesterol: number;
}

export interface IngredientNutritionMatch {
  readonly rawLine: string;
  readonly query: string;
  readonly matchedName: string | null;
  readonly fdcId: number | null;
  readonly estimatedGrams: number;
  readonly nutrients: NutrientTotals;
  readonly matched: boolean;
}

export interface RecipeNutritionReport {
  readonly servings: number;
  readonly servingsLabel: string;
  readonly entireRecipe: NutrientTotals;
  readonly perServing: NutrientTotals;
  readonly ingredients: readonly IngredientNutritionMatch[];
  readonly matchedCount: number;
  readonly totalCount: number;
  readonly source: "usda-fdc";
  readonly usingDemoKey: boolean;
  readonly cached: boolean;
}
