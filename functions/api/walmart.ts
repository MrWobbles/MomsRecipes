import type {
  WalmartIngredientSearchResult,
  WalmartProductOption,
} from "../../src/types/cart.js";
import type { Env } from "../_lib/types.js";

interface WalmartSearchRequestBody {
  readonly queries?: string[];
}

interface RawWalmartItem {
  readonly itemId?: number | string;
  readonly name?: string;
  readonly salePrice?: number;
  readonly msrp?: number;
  readonly thumbnailImage?: string;
  readonly mediumImage?: string;
  readonly productUrl?: string;
  readonly addToCartUrl?: string;
  readonly brandName?: string;
  readonly availableOnline?: boolean;
}

interface RawWalmartApiResponse {
  readonly items?: RawWalmartItem[];
}

const WALMART_SEARCH_ENDPOINT =
  "https://developer.api.walmart.com/api-proxy/service/affil/product/v2/search";
const WALMART_CACHE_TTL = 60 * 60 * 12; // 12 hours

function buildWalmartWebSearchUrl(query: string): string {
  return `https://www.walmart.com/search?q=${encodeURIComponent(query)}`;
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const b64 = pem
    .replace(/-----BEGIN [A-Z0-9\s]+-----/g, "")
    .replace(/-----END [A-Z0-9\s]+-----/g, "")
    .replace(/\s+/g, "");
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes.buffer;
}

async function generateWalmartSignature(
  consumerId: string,
  timestamp: string,
  keyVersion: string,
  privateKeyPem: string,
): Promise<string> {
  const canonical = `${consumerId}\n${timestamp}\n${keyVersion}\n`;
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(privateKeyPem),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sigBuf = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(canonical),
  );
  const bytes = new Uint8Array(sigBuf);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

async function searchWalmartAffiliate(
  query: string,
  env: Env,
): Promise<WalmartIngredientSearchResult> {
  const cleanQuery = query.trim().slice(0, 80);
  const searchUrl = buildWalmartWebSearchUrl(cleanQuery);
  if (!cleanQuery) {
    return { query: cleanQuery, searchUrl, options: [] };
  }

  const cacheKey = `wm_search_v1:${cleanQuery.toLowerCase()}`;
  if (env.TENANTS_KV) {
    try {
      const cached = await env.TENANTS_KV.get(cacheKey);
      if (cached) {
        return JSON.parse(cached) as WalmartIngredientSearchResult;
      }
    } catch {
      // Ignore KV cache read error
    }
  }

  const consumerId = (env.WALMART_CONSUMER_ID ?? "").trim();
  const privateKey = (env.WALMART_PRIVATE_KEY ?? "").trim();
  const keyVersion = (env.WALMART_KEY_VERSION ?? "1").trim() || "1";
  const publisherId = (env.WALMART_PUBLISHER_ID ?? "").trim();

  const timestamp = String(Date.now());
  const signature = await generateWalmartSignature(
    consumerId,
    timestamp,
    keyVersion,
    privateKey,
  );

  const params = new URLSearchParams({
    query: cleanQuery,
    numItems: "5",
    categoryId: "976759", // Walmart Food / Grocery top-level category
  });
  if (publisherId) {
    params.set("publisherId", publisherId);
  }

  const headers: Record<string, string> = {
    "WM_CONSUMER.ID": consumerId,
    "WM_CONSUMER.INTIMESTAMP": timestamp,
    "WM_SEC.KEY_VERSION": keyVersion,
    "WM_SEC.AUTH_SIGNATURE": signature,
    Accept: "application/json",
  };

  let res = await fetch(`${WALMART_SEARCH_ENDPOINT}?${params.toString()}`, { headers });
  // If Food category returned empty, retry across all departments
  let data: RawWalmartApiResponse = res.ok ? ((await res.json()) as RawWalmartApiResponse) : {};
  if (!data.items || data.items.length === 0) {
    params.delete("categoryId");
    res = await fetch(`${WALMART_SEARCH_ENDPOINT}?${params.toString()}`, { headers });
    if (res.ok) {
      data = (await res.json()) as RawWalmartApiResponse;
    }
  }

  const options: WalmartProductOption[] = (data.items ?? [])
    .filter((item) => item.itemId !== undefined && Boolean(item.name))
    .slice(0, 5)
    .map((item) => {
      const id = String(item.itemId);
      const price =
        typeof item.salePrice === "number"
          ? item.salePrice
          : typeof item.msrp === "number"
            ? item.msrp
            : null;
      return {
        itemId: id,
        name: String(item.name),
        salePrice: price,
        thumbnailUrl: item.thumbnailImage || item.mediumImage || "/images/recipe-placeholder.jpg",
        productUrl: item.productUrl || `https://www.walmart.com/ip/${encodeURIComponent(id)}`,
        addToCartUrl:
          item.addToCartUrl ||
          `https://affil.walmart.com/cart/addToCart?items=${encodeURIComponent(id)}`,
        brandName: item.brandName,
        availableOnline: item.availableOnline !== false,
      };
    });

  const result: WalmartIngredientSearchResult = {
    query: cleanQuery,
    searchUrl,
    options,
  };

  if (env.TENANTS_KV && options.length > 0) {
    try {
      await env.TENANTS_KV.put(cacheKey, JSON.stringify(result), {
        expirationTtl: WALMART_CACHE_TTL,
      });
    } catch {
      // Ignore KV cache write error
    }
  }

  return result;
}

export async function handleWalmartSearch(
  request: Request,
  env: Env,
): Promise<Response> {
  if (request.method !== "POST") {
    return Response.json({ ok: false, message: "Method not allowed." }, { status: 405 });
  }

  let body: WalmartSearchRequestBody;
  try {
    body = (await request.json()) as WalmartSearchRequestBody;
  } catch {
    return Response.json({ ok: false, message: "Invalid JSON body." }, { status: 400 });
  }

  const queries = Array.isArray(body.queries)
    ? body.queries
        .map((q) => String(q ?? "").trim())
        .filter(Boolean)
        .slice(0, 40)
    : [];

  if (queries.length === 0) {
    return Response.json({ ok: false, message: "No ingredient queries provided." }, { status: 400 });
  }

  const hasCredentials = Boolean(
    (env.WALMART_CONSUMER_ID ?? "").trim() && (env.WALMART_PRIVATE_KEY ?? "").trim(),
  );

  if (!hasCredentials) {
    const fallbackResults: WalmartIngredientSearchResult[] = queries.map((q) => ({
      query: q,
      searchUrl: buildWalmartWebSearchUrl(q),
      options: [],
    }));
    return Response.json({
      ok: true,
      configured: false,
      mode: "fallback",
      message:
        "Walmart.io Affiliate API keys are not configured yet — showing 1-tap Walmart app/website links. Add WALMART_CONSUMER_ID and WALMART_PRIVATE_KEY Worker secrets to enable live prices & product matching.",
      results: fallbackResults,
    });
  }

  try {
    const results = await Promise.all(
      queries.map(async (q) => {
        try {
          return await searchWalmartAffiliate(q, env);
        } catch {
          return {
            query: q,
            searchUrl: buildWalmartWebSearchUrl(q),
            options: [],
          };
        }
      }),
    );

    return Response.json({
      ok: true,
      configured: true,
      mode: "walmart-api",
      results,
    });
  } catch {
    const fallbackResults: WalmartIngredientSearchResult[] = queries.map((q) => ({
      query: q,
      searchUrl: buildWalmartWebSearchUrl(q),
      options: [],
    }));
    return Response.json({
      ok: true,
      configured: true,
      mode: "fallback",
      message: "Could not reach Walmart API right now — using direct Walmart links.",
      results: fallbackResults,
    });
  }
}
