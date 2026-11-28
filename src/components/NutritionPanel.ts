import { fetchRecipeNutrition } from "../services/apiClient.js";
import type { NutrientTotals, RecipeNutritionReport } from "../types/nutrition.js";
import type { RecipeItem } from "../types/recipe.js";
import { esc } from "../utils/sanitize.js";

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function scaleTotals(t: NutrientTotals, factor: number): NutrientTotals {
  return {
    calories: Math.round(t.calories * factor),
    protein: round1(t.protein * factor),
    carbs: round1(t.carbs * factor),
    fat: round1(t.fat * factor),
    saturatedFat: round1(t.saturatedFat * factor),
    fiber: round1(t.fiber * factor),
    sugars: round1(t.sugars * factor),
    sodium: Math.round(t.sodium * factor),
    cholesterol: Math.round(t.cholesterol * factor),
  };
}

function netCarbs(t: NutrientTotals): number {
  return Math.max(0, round1(t.carbs - t.fiber));
}

export function renderNutritionShell(containerId = "recipe-nutrition-root"): string {
  return `
    <section class="mr-nutri" id="${esc(containerId)}" aria-label="Nutrition and Macro Breakdown">
      <div class="mr-nutri__loading">
        <p class="mr-note" style="font-size: 1.2rem;">USDA FoodData Central</p>
        <p style="font-size: var(--text-sm); color: var(--color-text-secondary);">
          Calculating calories, macros &amp; ingredient nutrition breakdown…
        </p>
      </div>
    </section>
  `;
}

export interface NutritionController {
  readonly setBatchScale: (scale: number) => void;
}

export function mountNutritionPanel(
  recipe: RecipeItem,
  containerId = "recipe-nutrition-root",
): NutritionController {
  const root = document.getElementById(containerId);
  let currentReport: RecipeNutritionReport | null = null;
  let currentServings = 1;
  let batchScale = 1;

  const paint = (): void => {
    if (!root || !currentReport) return;

    const entire = scaleTotals(currentReport.entireRecipe, batchScale);
    const effectiveServings = Math.max(1, Math.round(currentServings * batchScale * 10) / 10);
    const single = scaleTotals(currentReport.entireRecipe, 1 / Math.max(1, currentServings));

    const carbCal = single.carbs * 4;
    const proteinCal = single.protein * 4;
    const fatCal = single.fat * 9;
    const macroCalSum = carbCal + proteinCal + fatCal;
    const carbPct = macroCalSum > 0 ? Math.round((carbCal / macroCalSum) * 100) : 0;
    const proteinPct = macroCalSum > 0 ? Math.round((proteinCal / macroCalSum) * 100) : 0;
    const fatPct = macroCalSum > 0 ? Math.max(0, 100 - carbPct - proteinPct) : 0;

    const scaleBadge =
      Math.abs(batchScale - 1) > 0.001
        ? ` (${batchScale === 0.5 ? "½×" : `${Math.round(batchScale * 100) / 100}×`} batch)`
        : "";

    const rows: Array<{ label: string; unit: string; singleVal: number; entireVal: number; indent?: boolean; bold?: boolean }> = [
      { label: "Calories", unit: "kcal", singleVal: single.calories, entireVal: entire.calories, bold: true },
      { label: "Total Fat", unit: "g", singleVal: single.fat, entireVal: entire.fat, bold: true },
      { label: "Saturated Fat", unit: "g", singleVal: single.saturatedFat, entireVal: entire.saturatedFat, indent: true },
      { label: "Cholesterol", unit: "mg", singleVal: single.cholesterol, entireVal: entire.cholesterol },
      { label: "Sodium", unit: "mg", singleVal: single.sodium, entireVal: entire.sodium },
      { label: "Total Carbohydrate", unit: "g", singleVal: single.carbs, entireVal: entire.carbs, bold: true },
      { label: "Dietary Fiber", unit: "g", singleVal: single.fiber, entireVal: entire.fiber, indent: true },
      { label: "Total Sugars", unit: "g", singleVal: single.sugars, entireVal: entire.sugars, indent: true },
      { label: "Net Carbs", unit: "g", singleVal: netCarbs(single), entireVal: netCarbs(entire), indent: true },
      { label: "Protein", unit: "g", singleVal: single.protein, entireVal: entire.protein, bold: true },
    ];

    const ingRowsHtml = currentReport.ingredients
      .map((ing) => {
        const scaledIng = scaleTotals(ing.nutrients, batchScale);
        const grams = Math.round(ing.estimatedGrams * batchScale);
        const matchHtml =
          ing.matched && ing.matchedName && ing.fdcId
            ? `<a href="https://fdc.nal.usda.gov/food-details/${ing.fdcId}/nutrients" target="_blank" rel="noopener noreferrer">${esc(ing.matchedName)}</a>`
            : `<span class="mr-nutri__unmatched">No direct USDA match</span>`;
        return `
          <tr>
            <td>
              <strong>${esc(ing.rawLine)}</strong>
              <div class="mr-nutri__ing-sub">≈ ${grams} g · ${matchHtml}</div>
            </td>
            <td class="mr-nutri__num">${scaledIng.calories}</td>
            <td class="mr-nutri__num">${scaledIng.carbs}g</td>
            <td class="mr-nutri__num">${scaledIng.protein}g</td>
            <td class="mr-nutri__num">${scaledIng.fat}g</td>
          </tr>
        `;
      })
      .join("");

    root.innerHTML = `
      <div class="mr-nutri__head">
        <div>
          <p class="mr-note" style="font-size: 1.2rem;">Nutrition &amp; Macros</p>
          <h2>Calories &amp; Macro Breakdown${esc(scaleBadge)}</h2>
          <p class="mr-nutri__meta">
            Matched ${currentReport.matchedCount} of ${currentReport.totalCount} ingredients via
            <a href="https://fdc.nal.usda.gov/" target="_blank" rel="noopener noreferrer">USDA FoodData Central</a>
          </p>
        </div>
        <label class="mr-nutri__servings-box">
          <span>Servings (1×):</span>
          <input
            class="mr-input mr-nutri__servings-input"
            type="number"
            min="1"
            max="200"
            step="1"
            value="${currentServings}"
            aria-label="Number of servings in base recipe"
            data-nutri-servings
          />
        </label>
      </div>

      <div class="mr-nutri__macros">
        <div class="mr-nutri__macro mr-nutri__macro--cal">
          <span class="mr-nutri__macro-label">Calories</span>
          <strong class="mr-nutri__macro-val">${single.calories} <small>kcal</small></strong>
          <span class="mr-nutri__macro-sub">Entire recipe: <strong>${entire.calories} kcal</strong></span>
        </div>
        <div class="mr-nutri__macro mr-nutri__macro--carbs">
          <span class="mr-nutri__macro-label">Carbs (${carbPct}%)</span>
          <strong class="mr-nutri__macro-val">${single.carbs}<small>g</small></strong>
          <span class="mr-nutri__macro-sub">Net ${netCarbs(single)}g · Entire: <strong>${entire.carbs}g</strong></span>
        </div>
        <div class="mr-nutri__macro mr-nutri__macro--protein">
          <span class="mr-nutri__macro-label">Protein (${proteinPct}%)</span>
          <strong class="mr-nutri__macro-val">${single.protein}<small>g</small></strong>
          <span class="mr-nutri__macro-sub">Entire recipe: <strong>${entire.protein}g</strong></span>
        </div>
        <div class="mr-nutri__macro mr-nutri__macro--fat">
          <span class="mr-nutri__macro-label">Total Fat (${fatPct}%)</span>
          <strong class="mr-nutri__macro-val">${single.fat}<small>g</small></strong>
          <span class="mr-nutri__macro-sub">Entire recipe: <strong>${entire.fat}g</strong></span>
        </div>
      </div>

      ${
        macroCalSum > 0
          ? `
        <div class="mr-nutri__bar-wrap" aria-label="Calorie split: ${carbPct}% carbs, ${proteinPct}% protein, ${fatPct}% fat">
          <div class="mr-nutri__bar">
            <span class="mr-nutri__bar-seg mr-nutri__bar-seg--carbs" style="width: ${carbPct}%"></span>
            <span class="mr-nutri__bar-seg mr-nutri__bar-seg--protein" style="width: ${proteinPct}%"></span>
            <span class="mr-nutri__bar-seg mr-nutri__bar-seg--fat" style="width: ${fatPct}%"></span>
          </div>
          <div class="mr-nutri__bar-legend">
            <span><i class="mr-nutri__dot mr-nutri__dot--carbs"></i>Carbs ${carbPct}%</span>
            <span><i class="mr-nutri__dot mr-nutri__dot--protein"></i>Protein ${proteinPct}%</span>
            <span><i class="mr-nutri__dot mr-nutri__dot--fat"></i>Fat ${fatPct}%</span>
          </div>
        </div>`
          : ""
      }

      <div class="mr-nutri__table-wrap">
        <table class="mr-nutri__table" aria-label="Full nutrition facts per serving and entire recipe">
          <thead>
            <tr>
              <th scope="col">Nutrient</th>
              <th scope="col" class="mr-nutri__num">Single Serving</th>
              <th scope="col" class="mr-nutri__num">Entire Recipe (${effectiveServings} srv)</th>
            </tr>
          </thead>
          <tbody>
            ${rows
              .map(
                (r) => `
              <tr class="${r.bold ? "mr-nutri__row--bold" : ""}">
                <td class="${r.indent ? "mr-nutri__indent" : ""}">${esc(r.label)}</td>
                <td class="mr-nutri__num">${r.singleVal} ${r.unit}</td>
                <td class="mr-nutri__num">${r.entireVal} ${r.unit}</td>
              </tr>`,
              )
              .join("")}
          </tbody>
        </table>
      </div>

      <details class="mr-nutri__details">
        <summary>Ingredient-by-Ingredient Breakdown (${currentReport.ingredients.length} rows${esc(scaleBadge)})</summary>
        <div class="mr-nutri__table-wrap" style="margin-top: 0.75rem;">
          <table class="mr-nutri__table mr-nutri__table--ing">
            <thead>
              <tr>
                <th scope="col">Ingredient &amp; USDA Match</th>
                <th scope="col" class="mr-nutri__num">Cal</th>
                <th scope="col" class="mr-nutri__num">Carbs</th>
                <th scope="col" class="mr-nutri__num">Protein</th>
                <th scope="col" class="mr-nutri__num">Fat</th>
              </tr>
            </thead>
            <tbody>${ingRowsHtml}</tbody>
          </table>
        </div>
      </details>

      <p class="mr-nutri__disclaimer">
        Estimated from USDA FoodData Central per-100g values using listed weights/volumes. Actual values vary by brand and preparation.
      </p>
    `;

    const servInput = root.querySelector<HTMLInputElement>("[data-nutri-servings]");
    servInput?.addEventListener("change", () => {
      const next = Math.round(Number(servInput.value));
      if (Number.isFinite(next) && next >= 1 && next <= 200) {
        currentServings = next;
        paint();
      } else {
        servInput.value = String(currentServings);
      }
    });
  };

  void fetchRecipeNutrition(recipe).then((res) => {
    if (!root) return;
    if (!res.ok || !res.report) {
      root.innerHTML = `
        <div class="mr-nutri__loading">
          <p style="font-size: var(--text-sm); color: var(--color-text-secondary);">
            ${esc(res.message ?? "Nutrition breakdown is temporarily unavailable for this recipe.")}
          </p>
        </div>
      `;
      return;
    }
    currentReport = res.report;
    currentServings = res.report.servings;
    paint();
  });

  return {
    setBatchScale(scale: number): void {
      if (Number.isFinite(scale) && scale > 0) {
        batchScale = scale;
        paint();
      }
    },
  };
}
