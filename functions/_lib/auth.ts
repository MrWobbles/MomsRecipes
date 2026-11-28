import { AdminLoginSchema } from "../../src/schemas/recipeSchema.js";
import { signHs256Jwt, verifyHs256Jwt, type JwtPayload } from "./jwt.js";
import { getUsersKv } from "./storage.js";
import type { Env } from "./types.js";

const DEFAULT_FALLBACK_JWT_SECRET =
  "moms-recipes-edge-signing-key-9f3c7e1a4b8d2f6a0c5e9b3d7f1a5c8e";
const DEFAULT_ADMIN_PASSWORD = "moms-kitchen-2026";
const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 90; // 90 days
const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_TTL_SECONDS = 60 * 15; // 15 minutes

function getJwtSecret(env: Env): string {
  return env.JWT_SECRET && env.JWT_SECRET.length >= 16
    ? env.JWT_SECRET
    : DEFAULT_FALLBACK_JWT_SECRET;
}

function getExpectedPassword(env: Env): string {
  return env.SIGNUP_INVITE_CODE && env.SIGNUP_INVITE_CODE.length >= 4
    ? env.SIGNUP_INVITE_CODE
    : DEFAULT_ADMIN_PASSWORD;
}

function isAllowedAdminEmail(email: string, env: Env): boolean {
  if (!env.SUPERADMIN_EMAILS) {
    return true;
  }
  const allowlist = env.SUPERADMIN_EMAILS.split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allowlist.length === 0 || allowlist.includes(email.toLowerCase());
}

function extractToken(request: Request): string | null {
  const authHeader = request.headers.get("Authorization");
  if (authHeader?.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  const cookieHeader = request.headers.get("Cookie");
  if (!cookieHeader) return null;
  const match = cookieHeader
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith("mr_session="));
  return match ? match.slice("mr_session=".length) : null;
}

export async function requireAdminSession(
  request: Request,
  env: Env,
): Promise<JwtPayload | null> {
  const token = extractToken(request);
  if (!token) return null;
  const payload = await verifyHs256Jwt(token, getJwtSecret(env));
  if (!payload) return null;
  if (payload.role !== "admin" && payload.role !== "editor") {
    return null;
  }
  return payload;
}

export async function handleAdminLogin(
  request: Request,
  env: Env,
): Promise<Response> {
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ ok: false, message: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  const clientIp =
    request.headers.get("CF-Connecting-IP") ??
    request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ??
    "local";
  const rateKey = `ratelimit:login:${clientIp}`;
  const usersKv = getUsersKv(env);

  if (usersKv) {
    try {
      const currentAttempts = Number((await usersKv.get(rateKey)) ?? "0");
      if (currentAttempts >= MAX_LOGIN_ATTEMPTS) {
        return new Response(
          JSON.stringify({
            ok: false,
            message:
              "Too many failed sign-in attempts. Please wait 15 minutes and try again.",
          }),
          {
            status: 429,
            headers: { "Content-Type": "application/json; charset=utf-8" },
          },
        );
      }
    } catch {
      // Proceed if KV read fails
    }
  }

  try {
    const raw: unknown = await request.json();
    const parsed = AdminLoginSchema.safeParse(raw);
    if (!parsed.success) {
      return new Response(
        JSON.stringify({
          ok: false,
          message: parsed.error.issues[0]?.message ?? "Invalid login credentials.",
        }),
        {
          status: 400,
          headers: { "Content-Type": "application/json; charset=utf-8" },
        },
      );
    }

    const expectedPass = getExpectedPassword(env);
    if (
      parsed.data.password !== expectedPass ||
      !isAllowedAdminEmail(parsed.data.email, env)
    ) {
      if (usersKv) {
        try {
          const prev = Number((await usersKv.get(rateKey)) ?? "0");
          await usersKv.put(rateKey, String(prev + 1), {
            expirationTtl: LOCKOUT_TTL_SECONDS,
          });
        } catch {
          // Ignore KV write error
        }
      }
      return new Response(
        JSON.stringify({
          ok: false,
          message: "Incorrect Kitchen Access Code or unauthorized email.",
        }),
        {
          status: 401,
          headers: { "Content-Type": "application/json; charset=utf-8" },
        },
      );
    }

    // Clear rate limit counter on success
    if (usersKv) {
      try {
        await usersKv.delete(rateKey);
      } catch {
        // Ignore
      }
    }

    const exp = Math.floor(Date.now() / 1000) + SESSION_DURATION_SECONDS;
    const token = await signHs256Jwt(
      { sub: parsed.data.email.toLowerCase(), role: "admin", exp },
      getJwtSecret(env),
    );

    const isSecure = new URL(request.url).protocol === "https:";
    const cookieFlags = `Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DURATION_SECONDS}${
      isSecure ? "; Secure" : ""
    }`;

    return new Response(
      JSON.stringify({
        ok: true,
        email: parsed.data.email.toLowerCase(),
        role: "admin",
        message: "Signed in to Mom's Recipe Studio (saved for 90 days).",
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Set-Cookie": `mr_session=${token}; ${cookieFlags}`,
          "Cache-Control": "no-store",
        },
      },
    );
  } catch {
    return new Response(
      JSON.stringify({ ok: false, message: "Invalid login payload." }),
      {
        status: 400,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      },
    );
  }
}

export function handleAdminLogout(request: Request): Response {
  const isSecure = new URL(request.url).protocol === "https:";
  const cookieFlags = `Path=/; HttpOnly; SameSite=Lax; Max-Age=0${
    isSecure ? "; Secure" : ""
  }`;
  return new Response(JSON.stringify({ ok: true, message: "Signed out." }), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Set-Cookie": `mr_session=; ${cookieFlags}`,
      "Cache-Control": "no-store",
    },
  });
}

export async function handleAdminSessionCheck(
  request: Request,
  env: Env,
): Promise<Response> {
  const session = await requireAdminSession(request, env);
  if (!session) {
    return new Response(JSON.stringify({ ok: false, authenticated: false }), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }
  return new Response(
    JSON.stringify({
      ok: true,
      authenticated: true,
      email: session.sub,
      role: session.role,
    }),
    {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      },
    },
  );
}
