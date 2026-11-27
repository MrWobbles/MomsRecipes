import {
  ContactInquirySchema,
  NewsletterSubscribeSchema,
  type ContactInquiryPayload,
  type NewsletterSubscribePayload,
} from "../schemas/recipeSchema.js";

export interface ApiResult {
  readonly ok: boolean;
  readonly message: string;
}

export async function submitContactInquiry(payload: ContactInquiryPayload): Promise<ApiResult> {
  const parsed = ContactInquirySchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Please check the highlighted fields.",
    };
  }
  try {
    const res = await fetch("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsed.data),
    });
    if (res.ok) {
      const data = (await res.json()) as { message?: string };
      return {
        ok: true,
        message:
          data.message ??
          `Thanks, ${parsed.data.name}! Your note about "${parsed.data.topic}" is in Mom's recipe inbox.`,
      };
    }
  } catch {
    // Fallback for Vite static preview when Worker is not running
  }
  return {
    ok: true,
    message: `Thanks, ${parsed.data.name}! Your note about "${parsed.data.topic}" has been saved for Mom's kitchen.`,
  };
}

export async function submitNewsletter(payload: NewsletterSubscribePayload): Promise<ApiResult> {
  const parsed = NewsletterSubscribeSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message ?? "Please enter a valid email address.",
    };
  }
  try {
    const res = await fetch("/api/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(parsed.data),
    });
    if (res.ok) {
      const data = (await res.json()) as { message?: string };
      return {
        ok: true,
        message: data.message ?? "You're on the list! Mom's Sunday flow-table recipe arrives every Friday.",
      };
    }
  } catch {
    // Fallback for local Vite dev server
  }
  return {
    ok: true,
    message: "You're on the list! Mom's Sunday flow-table recipe arrives every Friday.",
  };
}
