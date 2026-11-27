import type { FlowActionCell, FlowIngredientRow, FlowTableMatrix } from "../types/recipe.js";
import { esc } from "../utils/sanitize.js";
import { showToast } from "../utils/seoMeta.js";

function formatScaledValue(val: number): string {
  const rounded = Math.round(val * 100) / 100;
  if (Math.abs(rounded - 0.25) < 0.02) return "1/4";
  if (Math.abs(rounded - 0.33) < 0.03) return "1/3";
  if (Math.abs(rounded - 0.5) < 0.02) return "1/2";
  if (Math.abs(rounded - 0.67) < 0.03) return "2/3";
  if (Math.abs(rounded - 0.75) < 0.02) return "3/4";
  return String(rounded);
}

function renderIngredientText(ing: FlowIngredientRow, scale: number): string {
  const usText =
    ing.baseAmount !== undefined && ing.unit
      ? `${formatScaledValue(ing.baseAmount * scale)} ${ing.unit}`
      : ing.amountText;

  let metricPart = "";
  if (ing.baseMetric !== undefined && ing.metricUnit) {
    const scaledMetric = formatScaledValue(ing.baseMetric * scale);
    if (ing.metricText && ing.metricText.includes(";")) {
      metricPart = ` (${scaledMetric} ${ing.metricUnit})`;
    } else {
      metricPart = ` (${scaledMetric} ${ing.metricUnit})`;
    }
    if (scale === 1 && ing.metricText) {
      metricPart = ` (${ing.metricText})`;
    }
  } else if (ing.metricText) {
    metricPart = ` (${ing.metricText})`;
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
      return `
      <tr data-flow-row="${rowIndex}">
        <td class="mr-flow-table__ing" data-flow-ing-cell>
          <label class="mr-flow-table__ing-inner" for="${checkboxId}">
            <input class="mr-flow-table__check" id="${checkboxId}" type="checkbox" data-flow-check="${rowIndex}" />
            <span>${renderIngredientText(ing, scale)}</span>
          </label>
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
): void {
  const root = document.getElementById(containerId);
  if (!root) return;

  const tableMount = root.querySelector<HTMLElement>("[data-flow-table-mount]");
  const scaleBtns = root.querySelectorAll<HTMLButtonElement>("[data-flow-scale]");
  const printBtn = root.querySelector<HTMLButtonElement>("[data-flow-print]");

  const bindInteractiveCells = (): void => {
    if (!tableMount) return;
    const checks = tableMount.querySelectorAll<HTMLInputElement>("[data-flow-check]");
    checks.forEach((chk) => {
      chk.addEventListener("change", () => {
        const cell = chk.closest<HTMLElement>("[data-flow-ing-cell]");
        cell?.classList.toggle("mr-flow-table__ing--checked", chk.checked);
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

  scaleBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const scale = Number(btn.dataset.flowScale ?? "1");
      scaleBtns.forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      if (tableMount) {
        tableMount.innerHTML = renderFlowTableGridHtml(matrix, scale);
        bindInteractiveCells();
      }
      showToast(`Scaled recipe quantities to ${scale === 0.5 ? "½×" : `${scale}×`} batch.`);
    });
  });

  printBtn?.addEventListener("click", () => {
    window.print();
  });
}
