import type { MealPlanEntry } from "../types/cart.js";

const STORAGE_KEY = "mr_meal_plan_v1";

export function loadMealPlan(): MealPlanEntry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is { slug: string; scale?: number } =>
          typeof item === "object" &&
          item !== null &&
          typeof (item as { slug?: unknown }).slug === "string",
      )
      .map((item) => ({
        slug: item.slug,
        scale:
          typeof item.scale === "number" && Number.isFinite(item.scale) && item.scale > 0
            ? item.scale
            : 1,
      }));
  } catch {
    return [];
  }
}

export function saveMealPlan(entries: readonly MealPlanEntry[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota errors
  }
  window.dispatchEvent(new CustomEvent("mr:plan-change", { detail: { count: entries.length } }));
}

export function isInMealPlan(slug: string): boolean {
  return loadMealPlan().some((e) => e.slug === slug);
}

export function toggleMealPlanRecipe(slug: string, scale = 1): boolean {
  const current = loadMealPlan();
  const exists = current.some((e) => e.slug === slug);
  if (exists) {
    saveMealPlan(current.filter((e) => e.slug !== slug));
    return false;
  }
  saveMealPlan([...current, { slug, scale }]);
  return true;
}

export function setMealPlanScale(slug: string, scale: number): void {
  const safeScale = Number.isFinite(scale) && scale > 0 ? Math.min(100, Math.max(0.1, scale)) : 1;
  const current = loadMealPlan();
  const exists = current.some((e) => e.slug === slug);
  if (exists) {
    saveMealPlan(current.map((e) => (e.slug === slug ? { ...e, scale: safeScale } : e)));
  } else {
    saveMealPlan([...current, { slug, scale: safeScale }]);
  }
}
