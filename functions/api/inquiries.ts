import {
  ContactInquirySchema,
  NewsletterSubscribeSchema,
} from "../../src/schemas/recipeSchema.js";
import { getTenantsKv, putJsonKv } from "../_lib/storage.js";
import type { Env } from "../_lib/types.js";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export async function handleContactSubmission(
  request: Request,
  env: Env,
): Promise<Response> {
  if (request.method !== "POST") {
    return jsonResponse({ ok: false, message: "Method not allowed" }, 405);
  }
  try {
    const raw: unknown = await request.json();
    const parsed = ContactInquirySchema.safeParse(raw);
    if (!parsed.success) {
      return jsonResponse(
        {
          ok: false,
          message: parsed.error.issues[0]?.message ?? "Invalid inquiry payload.",
        },
        400,
      );
    }

    const kv = getTenantsKv(env);
    const id = `inquiry:${Date.now()}:${crypto.randomUUID().slice(0, 8)}`;
    await putJsonKv(kv, id, {
      ...parsed.data,
      createdAt: new Date().toISOString(),
    });

    return jsonResponse({
      ok: true,
      message: `Thanks, ${parsed.data.name}! Your note about "${parsed.data.topic}" has been saved for Mom's kitchen.`,
    });
  } catch {
    return jsonResponse({ ok: false, message: "Unable to parse request JSON." }, 400);
  }
}

export async function handleNewsletterSubscription(
  request: Request,
  env: Env,
): Promise<Response> {
  if (request.method !== "POST") {
    return jsonResponse({ ok: false, message: "Method not allowed" }, 405);
  }
  try {
    const raw: unknown = await request.json();
    const parsed = NewsletterSubscribeSchema.safeParse(raw);
    if (!parsed.success) {
      return jsonResponse(
        {
          ok: false,
          message: parsed.error.issues[0]?.message ?? "Please enter a valid email.",
        },
        400,
      );
    }

    const kv = getTenantsKv(env);
    const key = `subscriber:${parsed.data.email.toLowerCase()}`;
    await putJsonKv(kv, key, {
      email: parsed.data.email.toLowerCase(),
      subscribedAt: new Date().toISOString(),
    });

    return jsonResponse({
      ok: true,
      message: "You're on the list! Mom's Sunday flow-table recipe arrives every Friday.",
    });
  } catch {
    return jsonResponse({ ok: false, message: "Invalid JSON payload." }, 400);
  }
}
