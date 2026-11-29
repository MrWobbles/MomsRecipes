import type { FlowActionCell, FlowIngredientRow, FlowTableMatrix } from "../types/recipe.js";
import { addIngredientToCart, isIngredientInCart } from "../utils/mealPlanStore.js";
import { esc } from "../utils/sanitize.js";
import { showToast } from "../utils/seoMeta.js";

function formatScaledValue(val: number, useFractions = true): string {
  const rounded = Math.round(val * 100) / 100;
  if (useFractions) {
    const whole = Math.floor(rounded);
    const frac = rounded - whole;
    let fracStr = "";
    if (Math.abs(frac - 0.125) < 0.02) fracStr = "1/8";
    else if (Math.abs(frac - 0.25) < 0.02) fracStr = "1/4";
    else if (Math.abs(frac - 0.33) < 0.03) fracStr = "1/3";
    else if (Math.abs(frac - 0.5) < 0.02) fracStr = "1/2";
    else if (Math.abs(frac - 0.67) < 0.03) fracStr = "2/3";
    else if (Math.abs(frac - 0.75) < 0.02) fracStr = "3/4";
    if (fracStr) {
      return whole > 0 ? `${whole} ${fracStr}` : fracStr;
    }
  }
  return String(rounded);
}

function parseLeadingQuantity(text: string): { qty: number; rest: string } | null {
  const trimmed = text.trim();
  const mixed = /^(\d+)\s+(\d+)\/(\d+)(.*)$/.exec(trimmed);
  if (mixed) {
    const whole = Number(mixed[1]);
    const num = Number(mixed[2]);
    const den = Number(mixed[3]);
    if (den > 0) return { qty: whole + num / den, rest: mixed[4] ?? "" };
  }
  const frac = /^(\d+)\/(\d+)(.*)$/.exec(trimmed);
  if (frac) {
    const num = Number(frac[1]);
    const den = Number(frac[2]);
    if (den > 0) return { qty: num / den, rest: frac[3] ?? "" };
  }
  const dec = /^(\d+(?:\.\d+)?)(.*)$/.exec(trimmed);
  if (dec) {
    const num = Number(dec[1]);
    if (Number.isFinite(num)) return { qty: num, rest: dec[2] ?? "" };
  }
  return null;
}

function scaleAmountString(rawText: string, scale: number, useFractions: boolean): string {
  if (scale === 1) return rawText;
  const parsed = parseLeadingQuantity(rawText);
  if (!parsed) return rawText;
  return `${formatScaledValue(parsed.qty * scale, useFractions)}${parsed.rest}`;
}

function renderIngredientText(ing: FlowIngredientRow, scale: number): string {
  let usText: string;
  if (scale === 1) {
    usText = ing.amountText;
  } else if (ing.baseAmount !== undefined && ing.unit) {
    usText = `${formatScaledValue(ing.baseAmount * scale, true)} ${ing.unit}`;
  } else {
    usText = scaleAmountString(ing.amountText, scale, true);
  }

  let metricPart = "";
  if (ing.baseMetric !== undefined && ing.metricUnit) {
    if (scale === 1 && ing.metricText) {
      metricPart = ` (${ing.metricText})`;
    } else {
      const scaledMetric = formatScaledValue(ing.baseMetric * scale, false);
      metricPart = ` (${scaledMetric} ${ing.metricUnit})`;
    }
  } else if (ing.metricText) {
    metricPart = ` (${scaleAmountString(ing.metricText, scale, false)})`;
  }

  return `<span class="mr-flow-table__qty">${esc(usText)}</span><span class="mr-flow-table__metric">${esc(
    metricPart,
  )}</span> ${esc(ing.item)}`;
}

/**
 * Computes the exact HTML `<table>` with `rowspan` and `colspan` cells matching
 * the Cooking For Engineers horizontal recipe notation:
 * - Full-width preparation banners across the top (`colspan = 1 + columnCount`)
 * - Left column (`44%`) holds each ingredient row
 * - Right columns (`0 .. columnCount - 1`) render `rowspan` action cells for
 *   each step, plus empty spacer blocks where rows are not part of that step.
 */
export function renderFlowTableGridHtml(matrix: FlowTableMatrix, scale = 1): string {
  const totalCols = 1 + matrix.columnCount;
  const rowCount = matrix.ingredients.length;

  const prepRowsHtml = matrix.prepBanners
    .map(
      (banner) => `
      <tr>
        <th class="mr-flow-table__prep" colspan="${totalCols}" scope="colgroup">${esc(banner)}</th>
      </tr>`,
    )
    .join("");

  // Track which (row, col) coordinates are already covered by a rowspan
  const covered: boolean[][] = Array.from({ length: rowCount }, () =>
    Array.from({ length: matrix.columnCount }, () => false),
  );

  // Map actions by their starting (row, col)
  const actionMap = new Map<string, FlowActionCell>();
  for (const act of matrix.actions) {
    actionMap.set(`${act.startRow}:${act.columnIndex}`, act);
    for (let r = act.startRow; r <= act.endRow && r < rowCount; r++) {
      if (r > act.startRow) {
        covered[r][act.columnIndex] = true;
      }
    }
  }

  // Group contiguous uncovered empty cells in the same column into clean vertical spacers
  const spacerSpanMap = new Map<string, number>();
  for (let c = 0; c < matrix.columnCount; c++) {
    let r = 0;
    while (r < rowCount) {
      const hasAction = actionMap.has(`${r}:${c}`);
      const isCovered = covered[r][c];
      if (!hasAction && !isCovered) {
        const startR = r;
        let span = 0;
        while (
          r < rowCount &&
          !actionMap.has(`${r}:${c}`) &&
          !covered[r][c]
        ) {
          if (r > startR) {
            covered[r][c] = true;
          }
          span++;
          r++;
        }
        spacerSpanMap.set(`${startR}:${c}`, span);
      } else {
        r++;
      }
    }
  }

  const bodyRowsHtml = matrix.ingredients
    .map((ing, rowIndex) => {
      const actionCellsHtml: string[] = [];

      for (let colIndex = 0; colIndex < matrix.columnCount; colIndex++) {
        if (covered[rowIndex][colIndex]) {
          continue;
        }
        const key = `${rowIndex}:${colIndex}`;
        const act = actionMap.get(key);
        if (act) {
          const span = Math.max(1, act.endRow - act.startRow + 1);
          const rowspanAttr = span > 1 ? ` rowspan="${span}"` : "";
          const detailHtml = act.detail
            ? `<small>${esc(act.detail)}</small>`
            : "";
          actionCellsHtml.push(
            `<td class="mr-flow-table__action"${rowspanAttr} tabindex="0" role="button" aria-pressed="false" data-flow-action="${esc(
              act.id,
            )}" data-start-row="${act.startRow}" data-end-row="${act.endRow}"><strong>${esc(
              act.verb,
            )}</strong>${detailHtml}</td>`,
          );
        } else {
          const spacerSpan = spacerSpanMap.get(key) ?? 1;
          const rowspanAttr = spacerSpan > 1 ? ` rowspan="${spacerSpan}"` : "";
          actionCellsHtml.push(
            `<td class="mr-flow-table__spacer"${rowspanAttr} aria-hidden="true"></td>`,
          );
        }
      }

      const checkboxId = `flow-chk-${esc(ing.id)}`;
      const inCart = isIngredientInCart(ing.item || ing.amountText);
      return `
      <tr data-flow-row="${rowIndex}">
        <td class="mr-flow-table__ing" data-flow-ing-cell>
          <div class="mr-flow-table__ing-row">
            <label class="mr-flow-table__ing-inner" for="${checkboxId}">
              <input class="mr-flow-table__check" id="${checkboxId}" type="checkbox" data-flow-check="${rowIndex}" />
              <span>${renderIngredientText(ing, scale)}</span>
            </label>
            <button
              type="button"
              class="mr-flow-table__cart-btn ${inCart ? "is-added" : ""}"
              data-flow-add-ing="${rowIndex}"
              title="${inCart ? "In Walmart Cart (click to add again)" : "Add this ingredient to Walmart Cart"}"
              aria-label="Add ${esc(ing.item)} to Walmart Cart"
            >${inCart ? "✓" : "+🛒"}</button>
          </div>
        </td>
        ${actionCellsHtml.join("")}
      </tr>`;
    })
    .join("");

  return `
    <table class="mr-flow-table" aria-label="Step-by-step ingredient flow table">
      <thead>${prepRowsHtml}</thead>
      <tbody>${bodyRowsHtml}</tbody>
    </table>
  `;
}

export function renderRecipeFlowCard(
  matrix: FlowTableMatrix,
  recipeTitle: string,
  containerId = "recipe-flow-root",
): string {
  return `
    <div class="mr-flow-card" id="${esc(containerId)}" data-flow-card>
      <div class="mr-flow-card__toolbar">
        <p class="mr-flow-card__title">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M12 9v12"/></svg>
          <span>${esc(recipeTitle)} — Step-by-Step Flow Table</span>
        </p>
        <div class="mr-flow-card__controls">
          <div class="mr-flow-card__scale-group" role="group" aria-label="Scale recipe batch">
            <button class="mr-flow-card__scale-btn" type="button" aria-pressed="false" data-flow-scale="0.5">½×</button>
            <button class="mr-flow-card__scale-btn" type="button" aria-pressed="true" data-flow-scale="1">1×</button>
            <button class="mr-flow-card__scale-btn" type="button" aria-pressed="false" data-flow-scale="2">2×</button>
            <label class="mr-flow-card__scale-custom" title="Enter any custom multiplier (e.g. 1.5, 3, 0.75)">
              <span class="mr-sr-only">Custom multiplier</span>
              <input
                class="mr-flow-card__scale-input"
                type="number"
                inputmode="decimal"
                min="0.1"
                max="100"
                step="any"
                value="1"
                aria-label="Custom batch multiplier"
                data-flow-scale-input
              />
              <span class="mr-flow-card__scale-x" aria-hidden="true">×</span>
            </label>
          </div>
          <button class="mr-btn mr-btn--soft mr-btn--sm" type="button" data-flow-print>Print Table</button>
        </div>
      </div>
      <div class="mr-flow-wrap" data-flow-table-mount>
        ${renderFlowTableGridHtml(matrix, 1)}
      </div>
      <div class="mr-flow-card__hint">
        <span><strong>How to read:</strong> Ingredients on the left flow directly into the vertical action columns on the right.</span>
        <span>Tip: Click any ingredient to check it off, or click a step cell to highlight its rows.</span>
      </div>
    </div>
  `;
}

export function mountRecipeFlowCard(
  matrix: FlowTableMatrix,
  containerId = "recipe-flow-root",
  onScaleChange?: (scale: number) => void,
  recipeMeta?: { readonly slug: string; readonly title: string },
): void {
  const root = document.getElementById(containerId);
  if (!root) return;

  const tableMount = root.querySelector<HTMLElement>("[data-flow-table-mount]");
  const scaleBtns = root.querySelectorAll<HTMLButtonElement>("[data-flow-scale]");
  const scaleInput = root.querySelector<HTMLInputElement>("[data-flow-scale-input]");
  const scaleCustomWrap = scaleInput?.closest<HTMLElement>(".mr-flow-card__scale-custom");
  const printBtn = root.querySelector<HTMLButtonElement>("[data-flow-print]");
  let currentScale = 1;

  const bindInteractiveCells = (): void => {
    if (!tableMount) return;
    const checks = tableMount.querySelectorAll<HTMLInputElement>("[data-flow-check]");
    checks.forEach((chk) => {
      chk.addEventListener("change", () => {
        const cell = chk.closest<HTMLElement>("[data-flow-ing-cell]");
        cell?.classList.toggle("mr-flow-table__ing--checked", chk.checked);
      });
    });

    const addIngBtns = tableMount.querySelectorAll<HTMLButtonElement>("[data-flow-add-ing]");
    addIngBtns.forEach((btn) => {
      btn.addEventListener("click", (e: MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        const rowIdx = Number(btn.dataset.flowAddIng ?? "-1");
        const ing = matrix.ingredients[rowIdx];
        if (!ing) return;
        const added = addIngredientToCart({
          recipeSlug: recipeMeta?.slug ?? "recipe",
          recipeTitle: recipeMeta?.title ?? "Recipe",
          amountText: ing.amountText,
          metricText: ing.metricText,
          item: ing.item,
          scale: currentScale,
        });
        if (added) {
          btn.classList.add("is-added");
          btn.textContent = "✓";
          btn.title = "In Walmart Cart (click to add again)";
          showToast(`Added "${added.displayName}" to your Walmart Cart.`);
        }
      });
    });

    const actions = tableMount.querySelectorAll<HTMLElement>("[data-flow-action]");
    const toggleAction = (cell: HTMLElement): void => {
      const nextState = cell.getAttribute("aria-pressed") !== "true";
      cell.setAttribute("aria-pressed", String(nextState));
      cell.classList.toggle("mr-flow-table__action--highlight", nextState);
    };
    actions.forEach((cell) => {
      cell.addEventListener("click", () => toggleAction(cell));
      cell.addEventListener("keydown", (e: KeyboardEvent) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggleAction(cell);
        }
      });
    });
  };

  bindInteractiveCells();

  const applyScale = (rawScale: number, notify: boolean, syncInputValue: boolean): void => {
    if (!Number.isFinite(rawScale) || rawScale <= 0) return;
    const clamped = Math.min(100, Math.max(0.05, rawScale));
    currentScale = clamped;
    let matchedPreset = false;
    scaleBtns.forEach((b) => {
      const presetVal = Number(b.dataset.flowScale ?? "1");
      const isMatch = Math.abs(presetVal - clamped) < 0.001;
      b.setAttribute("aria-pressed", String(isMatch));
      if (isMatch) matchedPreset = true;
    });
    scaleCustomWrap?.classList.toggle("mr-flow-card__scale-custom--active", !matchedPreset);
    if (syncInputValue && scaleInput) {
      scaleInput.value = String(clamped);
    }
    if (tableMount) {
      tableMount.innerHTML = renderFlowTableGridHtml(matrix, clamped);
      bindInteractiveCells();
    }
    onScaleChange?.(clamped);
    if (notify) {
      const label = clamped === 0.5 ? "½×" : `${Math.round(clamped * 100) / 100}×`;
      showToast(`Scaled recipe quantities to ${label} batch.`);
    }
  };

  scaleBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const scale = Number(btn.dataset.flowScale ?? "1");
      applyScale(scale, true, true);
    });
  });

  scaleInput?.addEventListener("input", () => {
    const val = Number(scaleInput.value);
    if (Number.isFinite(val) && val > 0) {
      applyScale(val, false, false);
    }
  });

  scaleInput?.addEventListener("change", () => {
    const val = Number(scaleInput.value);
    if (Number.isFinite(val) && val > 0) {
      applyScale(val, true, true);
    } else {
      applyScale(1, false, true);
    }
  });

  printBtn?.addEventListener("click", () => {
    window.print();
  });
}
