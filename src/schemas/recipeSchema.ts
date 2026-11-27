import { z } from "zod";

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
  ingredients: z.array(FlowIngredientRowSchema).min(1),
  actions: z.array(FlowActionCellSchema).min(1),
  columnCount: z.number().int().min(1).max(12),
});

export const RecipeNoteSectionSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  summary: z.string(),
  tips: z.array(z.string().min(1)),
});

export const FamilyReviewSchema = z.object({
  author: z.string().min(1),
  role: z.string(),
  avatarUrl: z.string().optional(),
  stars: z.number().int().min(1).max(5).default(5),
  comment: z.string().min(1),
});

export const RecipeItemSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .regex(/^[a-z0-9-]+$/, "Slug must contain lowercase letters, numbers, and hyphens."),
  title: z.string().trim().min(2).max(160),
  subtitle: z.string().trim().min(4).max(500),
  category: z.enum(["baking", "mains", "soups", "sides"]).default("baking"),
  categoryLabel: z.string().trim().min(2).max(80).default("Baking & Desserts"),
  difficulty: z.enum(["easy", "weekend", "heirloom"]).default("easy"),
  difficultyLabel: z.string().trim().min(2).max(60).default("Easy"),
  tone: z.enum(["peach", "sage"]).default("peach"),
  prepMinutes: z.number().int().min(0).max(1440).default(15),
  cookMinutes: z.number().int().min(0).max(1440).default(30),
  totalTimeLabel: z.string().trim().min(2).max(60).default("45m total"),
  servings: z.string().trim().min(1).max(80).default("8 servings"),
  rating: z.number().min(1).max(5).default(5.0),
  reviewCount: z.number().int().min(0).default(1),
  timesCooked: z.number().int().min(0).default(1),
  cookName: z.string().trim().min(1).max(80).default("Mom (Evelyn)"),
  cookRole: z.string().trim().max(120).default("Chief Baker & Flow-Table Architect"),
  cookAvatarUrl: z
    .string()
    .trim()
    .default(
      "https://images.pexels.com/photos/1181742/pexels-photo-1181742.jpeg?auto=compress&cs=tinysrgb&w=160&h=160&fit=crop",
    ),
  heroImageUrl: z
    .string()
    .trim()
    .default(
      "https://images.pexels.com/photos/45202/brownie-dessert-cake-sweet-45202.jpeg?auto=compress&cs=tinysrgb&w=900&h=640&fit=crop",
    ),
  heroImageAlt: z.string().trim().default("Homemade family dish"),
  handwrittenTag: z.string().trim().default("From Mom's recipe box!"),
  highlights: z.array(z.string().min(1)).default([]),
  beforeYouStart: z.string().trim().default("Read through the flow table from left to right before starting."),
  flowTable: FlowTableMatrixSchema,
  stepNotes: z.array(RecipeNoteSectionSchema).default([]),
  reviews: z.array(FamilyReviewSchema).default([]),
});

export const BulkRecipesImportSchema = z.union([
  RecipeItemSchema,
  z.array(RecipeItemSchema).min(1),
  z.object({
    recipes: z.array(RecipeItemSchema).min(1),
  }),
]);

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
