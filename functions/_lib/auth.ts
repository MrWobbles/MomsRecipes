import { verifyHs256Jwt, type JwtPayload } from "./jwt.js";
import type { Env } from "./types.js";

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
  if (!env.JWT_SECRET) return null;
  const token = extractToken(request);
  if (!token) return null;
  const payload = await verifyHs256Jwt(token, env.JWT_SECRET);
  if (!payload) return null;
  if (payload.role !== "admin" && payload.role !== "editor") {
    return null;
  }
  return payload;
}
