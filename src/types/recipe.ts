export type RecipeCategory = "baking" | "mains" | "soups" | "sides";

export type RecipeDifficulty = "easy" | "weekend" | "heirloom";

export type CardTone = "peach" | "sage";

export interface FlowIngredientRow {
  readonly id: string;
  readonly amountText: string;
  readonly baseAmount?: number;
  readonly unit?: string;
  readonly metricText?: string;
  readonly baseMetric?: number;
  readonly metricUnit?: string;
  readonly item: string;
}

export interface FlowActionCell {
  readonly id: string;
  readonly columnIndex: number;
  readonly startRow: number;
  readonly endRow: number;
  readonly verb: string;
  readonly detail?: string;
}

export interface FlowTableMatrix {
  readonly prepBanners: readonly string[];
  readonly finishBanners?: readonly string[];
  readonly ingredients: readonly FlowIngredientRow[];
  readonly actions: readonly FlowActionCell[];
  readonly columnCount: number;
}

export interface RecipeNoteSection {
  readonly id: string;
  readonly title: string;
  readonly summary: string;
  readonly tips: readonly string[];
}

export interface FamilyReview {
  readonly author: string;
  readonly role: string;
  readonly avatarUrl?: string;
  readonly stars: number;
  readonly comment: string;
}

export interface TraditionalRecipe {
  readonly sourceUrl?: string;
  readonly ingredients: readonly string[];
  readonly instructions: readonly string[];
}

export interface RecipeItem {
  readonly slug: string;
  readonly title: string;
  readonly subtitle: string;
  readonly category: RecipeCategory;
  readonly categoryLabel: string;
  readonly difficulty: RecipeDifficulty;
  readonly difficultyLabel: string;
  readonly tone: CardTone;
  readonly prepMinutes: number;
  readonly cookMinutes: number;
  readonly totalTimeLabel: string;
  readonly servings: string;
  readonly rating: number;
  readonly reviewCount: number;
  readonly timesCooked: number;
  readonly cookName: string;
  readonly cookRole: string;
  readonly cookAvatarUrl: string;
  readonly heroImageUrl: string;
  readonly heroImageAlt: string;
  readonly handwrittenTag: string;
  readonly highlights: readonly string[];
  readonly beforeYouStart: string;
  readonly flowTable: FlowTableMatrix;
  readonly traditionalRecipe?: TraditionalRecipe;
  readonly stepNotes: readonly RecipeNoteSection[];
  readonly reviews: readonly FamilyReview[];
}

export interface FamilyCook {
  readonly id: string;
  readonly name: string;
  readonly role: string;
  readonly specialtyTag: string;
  readonly tone: CardTone;
  readonly photoUrl: string;
  readonly photoAlt: string;
  readonly bio: string;
  readonly recipeCount: number;
  readonly yearsCooking: number;
}

export interface NavLinkItem {
  readonly label: string;
  readonly href: string;
  readonly routeId: string;
}

export interface FaqItem {
  readonly id: string;
  readonly question: string;
  readonly answer: string;
}

export interface SiteConfig {
  readonly siteName: string;
  readonly domain: string;
  readonly tagline: string;
  readonly navLinks: readonly NavLinkItem[];
  readonly cooks: readonly FamilyCook[];
  readonly recipes: readonly RecipeItem[];
  readonly faqs: readonly FaqItem[];
}
