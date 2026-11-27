import type { Env, KVNamespaceBinding, R2BucketBinding } from "./types.js";

export function getTenantsKv(env: Env): KVNamespaceBinding | null {
  return env.TENANTS_KV ?? null;
}

export function getUsersKv(env: Env): KVNamespaceBinding | null {
  return env.USERS_KV ?? null;
}

export function getMediaR2(env: Env): R2BucketBinding | null {
  return env.MEDIA_R2 ?? null;
}

export function getBackupsR2(env: Env): R2BucketBinding | null {
  return env.BACKUPS_R2 ?? null;
}

export async function putJsonKv(
  kv: KVNamespaceBinding | null,
  key: string,
  payload: unknown,
  expirationTtl?: number,
): Promise<boolean> {
  if (!kv) {
    return false;
  }
  await kv.put(
    key,
    JSON.stringify(payload),
    expirationTtl ? { expirationTtl } : undefined,
  );
  return true;
}
