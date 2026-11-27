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
  columnCount: z.number().int().min(1).max(10),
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
