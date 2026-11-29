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

const AUTO_FOOTER_STORAGE_KEY = "mr-flow-auto-footer";

function formatActionAsFinishBanner(act: FlowActionCell): string {
  const cleanVerb = act.verb.trim();
  const titleVerb = cleanVerb
    ? cleanVerb.charAt(0).toUpperCase() + cleanVerb.slice(1)
    : "Finish";
  const cleanDetail = (act.detail ?? "")
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .join(" · ");
  return cleanDetail ? `${titleVerb} — ${cleanDetail}` : titleVerb;
}

/**
 * Finds trailing full-span columns that appear *after* all ingredient rows have
 * already been combined by earlier columns (e.g. "bake", "cool", "rest").
 */
export function detectTrailingFinishColumnIndices(matrix: FlowTableMatrix): number[] {
  const rowCount = matrix.ingredients.length;
  if (matrix.columnCount <= 1 || rowCount === 0) return [];
  const lastRow = rowCount - 1;

  const trailing: number[] = [];
  for (let c = matrix.columnCount - 1; c >= 1; c--) {
    const colActions = matrix.actions.filter((a) => a.columnIndex === c);
    if (colActions.length !== 1) break;
    const onlyAct = colActions[0]!;
    if (onlyAct.startRow !== 0 || onlyAct.endRow < lastRow) break;

    const priorCovered = new Set<number>();
    for (const a of matrix.actions) {
      if (a.columnIndex < c) {
        for (let r = a.startRow; r <= a.endRow; r++) {
          priorCovered.add(r);
        }
      }
    }
    if (priorCovered.size < rowCount) break;
    trailing.unshift(c);
  }
  return trailing;
}

function buildEffectiveFlowMatrix(
  matrix: FlowTableMatrix,
  autoMoveTrailingToFooter: boolean,
): FlowTableMatrix {
  const explicitFinish = (matrix.finishBanners ?? []).filter((b) => b.trim().length > 0);
  if (!autoMoveTrailingToFooter) {
    return explicitFinish.length === (matrix.finishBanners?.length ?? 0)
      ? matrix
      : { ...matrix, finishBanners: explicitFinish };
  }

  const trailingCols = detectTrailingFinishColumnIndices(matrix);
  if (trailingCols.length === 0) {
    return matrix;
  }

  const trailingSet = new Set(trailingCols);
  const autoBanners = trailingCols
    .map((c) => matrix.actions.find((a) => a.columnIndex === c))
    .filter((a): a is FlowActionCell => Boolean(a))
    .map(formatActionAsFinishBanner);

  const remainingActions = matrix.actions.filter((a) => !trailingSet.has(a.columnIndex));
  const nextColumnCount = Math.max(1, matrix.columnCount - trailingCols.length);

  return {
    ...matrix,
    columnCount: nextColumnCount,
    actions: remainingActions,
    finishBanners: [...autoBanners, ...explicitFinish],
  };
}

function loadAutoFooterPreference(): boolean {
  try {
    return window.localStorage.getItem(AUTO_FOOTER_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function saveAutoFooterPreference(enabled: boolean): void {
  try {
    window.localStorage.setItem(AUTO_FOOTER_STORAGE_KEY, String(enabled));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Computes the exact HTML `<table>` with `rowspan` and `colspan` cells matching
 * the Cooking For Engineers horizontal recipe notation:
 * - Full-width preparation banners across the top (`colspan = 1 + columnCount`)
 * - Left column holds each ingredient row
 * - Right columns (`0 .. columnCount - 1`) render `rowspan` action cells for
 *   each step, plus empty spacer blocks where rows are not part of that step.
 * - Optional full-width finishing banners across the bottom (`<tfoot>`)
 */
export function renderFlowTableGridHtml(matrix: FlowTableMatrix, scale = 1): string {
  const totalCols = 1 + matrix.columnCount;
  const rowCount = matrix.ingredients.length;

  const colgroupHtml = [
    `<col class="mr-flow-table__col-ing" data-flow-colgroup="ing" />`,
    ...Array.from(
      { length: matrix.columnCount },
      (_, colIndex) =>
        `<col class="mr-flow-table__col-step" data-flow-colgroup="${colIndex}" />`,
    ),
  ].join("");

  const prepRowsHtml = matrix.prepBanners
    .map(
      (banner) => `
      <tr>
        <th class="mr-flow-table__prep" colspan="${totalCols}" scope="colgroup">${esc(banner)}</th>
      </tr>`,
    )
    .join("");

  const colHeadRowHtml =
    matrix.columnCount > 0
      ? `
      <tr class="mr-flow-table__colhead-row">
        <th class="mr-flow-table__colhead mr-flow-table__colhead--ing" scope="col">Ingredients</th>
        ${Array.from({ length: matrix.columnCount }, (_, colIndex) => {
          const stepNum = colIndex + 1;
          return `
            <th class="mr-flow-table__colhead mr-flow-table__colhead--step" scope="col" data-flow-col="${colIndex}">
              <button
                type="button"
                class="mr-flow-table__colbtn"
                data-flow-col-toggle="${colIndex}"
                aria-expanded="true"
                aria-label="Collapse and mark Step ${stepNum} as done"
                title="Collapse Step ${stepNum} when done"
              >
                <span class="mr-flow-table__colbtn-label">Step ${stepNum}</span>
                <span class="mr-flow-table__colbtn-num" aria-hidden="true">${stepNum}</span>
                <span class="mr-flow-table__colbtn-icon" aria-hidden="true">✓</span>
              </button>
            </th>`;
        }).join("")}
      </tr>`
      : "";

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
            `<td class="mr-flow-table__action"${rowspanAttr} tabindex="0" role="button" aria-pressed="false" data-flow-col="${colIndex}" data-flow-action="${esc(
              act.id,
            )}" data-start-row="${act.startRow}" data-end-row="${act.endRow}"><div class="mr-flow-table__action-inner"><strong>${esc(
              act.verb,
            )}</strong>${detailHtml}</div></td>`,
          );
        } else {
          const spacerSpan = spacerSpanMap.get(key) ?? 1;
          const rowspanAttr = spacerSpan > 1 ? ` rowspan="${spacerSpan}"` : "";
          actionCellsHtml.push(
            `<td class="mr-flow-table__spacer"${rowspanAttr} data-flow-col="${colIndex}" aria-hidden="true"></td>`,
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

  const finishBanners = (matrix.finishBanners ?? []).filter((b) => b.trim().length > 0);
  const finishRowsHtml =
    finishBanners.length > 0
      ? `<tfoot>${finishBanners
          .map(
            (banner, idx) => `
          <tr>
            <td class="mr-flow-table__finish" colspan="${totalCols}" tabindex="0" role="button" aria-pressed="false" data-flow-finish="${idx}" title="Tap to check off finishing step">
              <div class="mr-flow-table__finish-inner">
                <span class="mr-flow-table__finish-badge" aria-hidden="true">Finish${finishBanners.length > 1 ? ` ${idx + 1}` : ""}</span>
                <span class="mr-flow-table__finish-text">${esc(banner)}</span>
                <span class="mr-flow-table__finish-check" aria-hidden="true">✓</span>
              </div>
            </td>
          </tr>`,
          )
          .join("")}</tfoot>`
      : "";

  return `
    <table class="mr-flow-table" aria-label="Step-by-step ingredient flow table">
      <colgroup>${colgroupHtml}</colgroup>
      <thead>${prepRowsHtml}${colHeadRowHtml}</thead>
      <tbody>${bodyRowsHtml}</tbody>
      ${finishRowsHtml}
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
      <div class="mr-flow-card__colbar" data-flow-colbar hidden>
        <span class="mr-flow-card__colstatus" data-flow-colstatus aria-live="polite"></span>
        <div class="mr-flow-card__colbar-actions">
          <button
            class="mr-flow-card__coltoggle"
            type="button"
            aria-pressed="false"
            data-flow-auto-footer
            hidden
            title="Automatically move post-combination finishing steps into the bottom footer"
          >Finish in Footer</button>
          <button class="mr-flow-card__colreset" type="button" data-flow-colreset hidden>Reset Steps</button>
        </div>
      </div>
      <div class="mr-flow-wrap mr-flow-wrap--responsive" data-flow-table-mount>
        ${renderFlowTableGridHtml(matrix, 1)}
      </div>
      <div class="mr-flow-card__hint">
        <span><strong>How to read:</strong> Ingredients on the left flow directly into the vertical step columns on the right.</span>
        <span>Tip: Tap any step header to collapse/open it as you cook, or tap a step cell to highlight it.</span>
      </div>
    </div>
  `;
}

interface ColumnLayoutMetrics {
  readonly maxOpen: number;
  readonly collapsedW: number;
  readonly minIngW: number;
  readonly minOpenW: number;
}

function computeColumnMetrics(
  containerWidth: number,
  totalCols: number,
): ColumnLayoutMetrics {
  if (totalCols <= 0 || containerWidth <= 0) {
    return { maxOpen: totalCols, collapsedW: 36, minIngW: 220, minOpenW: 110 };
  }

  const isNarrow = containerWidth < 480;
  const isMedium = containerWidth >= 480 && containerWidth < 720;

  const minIngW = isNarrow ? 148 : isMedium ? 190 : 230;
  const minOpenW = isNarrow ? 92 : isMedium ? 104 : 112;
  const baseCollapsedW = isNarrow ? 28 : isMedium ? 32 : 36;

  let maxOpen = 1;
  for (let k = totalCols; k >= 1; k--) {
    const collapsedCount = totalCols - k;
    const cW =
      collapsedCount > 0
        ? Math.max(
            20,
            Math.min(
              baseCollapsedW,
              Math.floor((containerWidth * 0.4) / collapsedCount),
            ),
          )
        : baseCollapsedW;
    if (minIngW + k * minOpenW + collapsedCount * cW <= containerWidth) {
      maxOpen = k;
      break;
    }
  }

  return { maxOpen, collapsedW: baseCollapsedW, minIngW, minOpenW };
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
  const colBar = root.querySelector<HTMLElement>("[data-flow-colbar]");
  const colStatus = root.querySelector<HTMLElement>("[data-flow-colstatus]");
  const colResetBtn = root.querySelector<HTMLButtonElement>("[data-flow-colreset]");
  const autoFooterBtn = root.querySelector<HTMLButtonElement>("[data-flow-auto-footer]");

  let currentScale = 1;
  const trailingFinishCols = detectTrailingFinishColumnIndices(matrix);
  const hasTrailingFinishCols = trailingFinishCols.length > 0;
  let autoFooterEnabled = hasTrailingFinishCols && loadAutoFooterPreference();
  let activeMatrix = buildEffectiveFlowMatrix(matrix, autoFooterEnabled);
  let colCount = Math.max(0, activeMatrix.columnCount);

  const openCols = new Set<number>();
  const completedCols = new Set<number>();
  const checkedRows = new Set<number>();
  const highlightedActions = new Set<string>();
  const checkedFinishRows = new Set<number>();
  let maxOpenCols = colCount;
  let lastOpenedCol: number | null = null;
  let hasInitializedLayout = false;

  const getWrapWidth = (): number => {
    const rectWidth = tableMount?.getBoundingClientRect().width ?? 0;
    return rectWidth > 0 ? rectWidth : window.innerWidth;
  };

  const syncColumnDom = (containerWidth: number): void => {
    if (!tableMount || colCount <= 0) return;

    const metrics = computeColumnMetrics(containerWidth, colCount);
    const openCount = openCols.size;
    const collapsedCount = colCount - openCount;

    const cW =
      collapsedCount > 0
        ? Math.max(
            20,
            Math.min(
              metrics.collapsedW,
              Math.floor((containerWidth * 0.4) / collapsedCount),
            ),
          )
        : metrics.collapsedW;

    const rem = Math.max(120, containerWidth - collapsedCount * cW);
    let ingW: number;
    let openW = 0;

    if (openCount === 0) {
      ingW = rem;
    } else {
      const targetIngShare =
        openCount === 1
          ? 0.56
          : openCount === 2
            ? 0.46
            : openCount === 3
              ? 0.42
              : 0.4;
      ingW = Math.round(rem * targetIngShare);
      const minIng = Math.min(metrics.minIngW, rem * 0.56);
      const maxIng = Math.max(
        minIng,
        rem - openCount * Math.min(metrics.minOpenW, (rem * 0.5) / openCount),
      );
      ingW = Math.max(minIng, Math.min(maxIng, ingW));
      openW = (rem - ingW) / openCount;
    }

    const totalW = Math.max(1, containerWidth);
    const ingCol = tableMount.querySelector<HTMLElement>('[data-flow-colgroup="ing"]');
    if (ingCol) {
      ingCol.style.width = `${((ingW / totalW) * 100).toFixed(3)}%`;
    }

    for (let c = 0; c < colCount; c++) {
      const isOpen = openCols.has(c);
      const isCompleted = completedCols.has(c);
      const stepNum = c + 1;

      const colEl = tableMount.querySelector<HTMLElement>(`[data-flow-colgroup="${c}"]`);
      if (colEl) {
        const w = isOpen ? openW : cW;
        colEl.style.width = `${((w / totalW) * 100).toFixed(3)}%`;
      }

      const th = tableMount.querySelector<HTMLElement>(`th[data-flow-col="${c}"]`);
      if (th) {
        th.classList.toggle("is-collapsed", !isOpen);
        th.classList.toggle("is-completed", !isOpen && isCompleted);
      }

      const btn = tableMount.querySelector<HTMLButtonElement>(`[data-flow-col-toggle="${c}"]`);
      if (btn) {
        btn.setAttribute("aria-expanded", String(isOpen));
        btn.setAttribute(
          "aria-label",
          isOpen
            ? `Collapse and mark Step ${stepNum} as done`
            : isCompleted
              ? `Step ${stepNum} completed. Expand column`
              : `Expand Step ${stepNum} column`,
        );
        btn.title = isOpen
          ? `Collapse Step ${stepNum} when done`
          : isCompleted
            ? `Step ${stepNum} completed — tap to reopen`
            : `Tap to open Step ${stepNum}`;
        const iconEl = btn.querySelector<HTMLElement>(".mr-flow-table__colbtn-icon");
        if (iconEl) {
          iconEl.textContent = isOpen ? "✓" : isCompleted ? "✓" : "▸";
        }
      }

      const cells = tableMount.querySelectorAll<HTMLElement>(`td[data-flow-col="${c}"]`);
      cells.forEach((cell) => {
        cell.classList.toggle("is-collapsed", !isOpen);
        cell.classList.toggle("is-completed", !isOpen && isCompleted);
        if (!isOpen) {
          cell.title = isCompleted
            ? `Step ${stepNum} completed — tap to reopen`
            : `Tap to open Step ${stepNum}`;
        } else {
          cell.removeAttribute("title");
        }
      });
    }

    if (colBar && colStatus && colResetBtn) {
      const needsReset = openCount < colCount || completedCols.size > 0;
      const showBar = needsReset || hasTrailingFinishCols;
      colBar.hidden = !showBar;
      colResetBtn.hidden = !needsReset;

      if (autoFooterBtn) {
        autoFooterBtn.hidden = !hasTrailingFinishCols;
        autoFooterBtn.setAttribute("aria-pressed", String(autoFooterEnabled));
        autoFooterBtn.textContent = autoFooterEnabled
          ? "Finish in Footer: On"
          : "Finish in Footer: Off";
      }

      if (showBar) {
        if (completedCols.size === colCount && colCount > 0) {
          colStatus.textContent = `All ${colCount} steps completed`;
        } else if (completedCols.size > 0) {
          colStatus.textContent = `Showing ${openCount} of ${colCount} steps · ${completedCols.size} done`;
        } else if (openCount < colCount) {
          colStatus.textContent = `Showing ${openCount} of ${colCount} steps · Tap a step header to open or collapse`;
        } else {
          colStatus.textContent = `All ${colCount} step columns open`;
        }
        colResetBtn.textContent = maxOpenCols >= colCount ? "Expand All" : "Reset Steps";
      }
    }
  };

  const openColumn = (colIdx: number): void => {
    if (colIdx < 0 || colIdx >= colCount) return;
    completedCols.delete(colIdx);
    if (openCols.has(colIdx)) {
      syncColumnDom(getWrapWidth());
      return;
    }

    let openedLater = true;
    if (openCols.size > 0) {
      const existing = Array.from(openCols).sort((a, b) => a - b);
      const minOpen = existing[0]!;
      const maxOpen = existing[existing.length - 1]!;
      if (colIdx > maxOpen) {
        openedLater = true;
      } else if (colIdx < minOpen) {
        openedLater = false;
      } else {
        openedLater = lastOpenedCol !== null ? colIdx > lastOpenedCol : true;
      }
    }

    openCols.add(colIdx);

    while (openCols.size > maxOpenCols) {
      const candidates = Array.from(openCols)
        .filter((c) => c !== colIdx)
        .sort((a, b) => a - b);
      if (candidates.length === 0) break;
      const victim = openedLater ? candidates[0]! : candidates[candidates.length - 1]!;
      openCols.delete(victim);
    }

    lastOpenedCol = colIdx;
    syncColumnDom(getWrapWidth());
  };

  const collapseColumn = (colIdx: number): void => {
    if (colIdx < 0 || colIdx >= colCount) return;
    openCols.delete(colIdx);
    completedCols.add(colIdx);

    // Keep the most possible open columns active when a step is completed on constrained screens
    if (openCols.size < maxOpenCols) {
      for (let c = colIdx + 1; c < colCount && openCols.size < maxOpenCols; c++) {
        if (!openCols.has(c) && !completedCols.has(c)) {
          openCols.add(c);
          lastOpenedCol = c;
        }
      }
      for (let c = colIdx - 1; c >= 0 && openCols.size < maxOpenCols; c--) {
        if (!openCols.has(c) && !completedCols.has(c)) {
          openCols.add(c);
          lastOpenedCol = c;
        }
      }
    }

    syncColumnDom(getWrapWidth());
  };

  const resetColumns = (): void => {
    completedCols.clear();
    openCols.clear();
    const initialCount = Math.min(colCount, maxOpenCols);
    for (let c = 0; c < initialCount; c++) {
      openCols.add(c);
    }
    lastOpenedCol = initialCount > 0 ? initialCount - 1 : null;
    syncColumnDom(getWrapWidth());
  };

  const applyBudgetOnResize = (containerWidth: number): void => {
    if (colCount <= 0 || containerWidth <= 0) return;
    const { maxOpen } = computeColumnMetrics(containerWidth, colCount);
    const prevMax = maxOpenCols;
    maxOpenCols = maxOpen;

    if (!hasInitializedLayout) {
      hasInitializedLayout = true;
      openCols.clear();
      const initialCount = Math.min(colCount, maxOpenCols);
      for (let c = 0; c < initialCount; c++) {
        openCols.add(c);
      }
      lastOpenedCol = initialCount > 0 ? initialCount - 1 : null;
    } else if (openCols.size > maxOpenCols) {
      const anchor = lastOpenedCol ?? 0;
      const keep = Array.from(openCols)
        .sort((a, b) => {
          const distDiff = Math.abs(a - anchor) - Math.abs(b - anchor);
          if (distDiff !== 0) return distDiff;
          return anchor === 0 ? a - b : b - a;
        })
        .slice(0, maxOpenCols);
      openCols.clear();
      keep.forEach((c) => openCols.add(c));
    } else if (maxOpenCols > prevMax && openCols.size < maxOpenCols) {
      const existing = Array.from(openCols).sort((a, b) => a - b);
      const startAfter = existing.length > 0 ? existing[existing.length - 1]! + 1 : 0;
      for (let c = startAfter; c < colCount && openCols.size < maxOpenCols; c++) {
        if (!openCols.has(c) && !completedCols.has(c)) {
          openCols.add(c);
        }
      }
      for (let c = 0; c < startAfter && openCols.size < maxOpenCols; c++) {
        if (!openCols.has(c) && !completedCols.has(c)) {
          openCols.add(c);
        }
      }
    }

    syncColumnDom(containerWidth);
  };

  const bindInteractiveCells = (): void => {
    if (!tableMount) return;

    const checks = tableMount.querySelectorAll<HTMLInputElement>("[data-flow-check]");
    checks.forEach((chk) => {
      const rowIdx = Number(chk.dataset.flowCheck ?? "-1");
      if (checkedRows.has(rowIdx)) {
        chk.checked = true;
        chk.closest<HTMLElement>("[data-flow-ing-cell]")?.classList.add("mr-flow-table__ing--checked");
      }
      chk.addEventListener("change", () => {
        if (chk.checked) checkedRows.add(rowIdx);
        else checkedRows.delete(rowIdx);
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

    const colToggleBtns = tableMount.querySelectorAll<HTMLButtonElement>("[data-flow-col-toggle]");
    colToggleBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const colIdx = Number(btn.dataset.flowColToggle ?? "-1");
        if (openCols.has(colIdx)) {
          collapseColumn(colIdx);
        } else {
          openColumn(colIdx);
        }
      });
    });

    const actions = tableMount.querySelectorAll<HTMLElement>("[data-flow-action]");
    const handleActionInteract = (cell: HTMLElement): void => {
      const colIdx = Number(cell.dataset.flowCol ?? "-1");
      if (!openCols.has(colIdx)) {
        openColumn(colIdx);
        return;
      }
      const actId = cell.dataset.flowAction ?? "";
      const nextState = cell.getAttribute("aria-pressed") !== "true";
      cell.setAttribute("aria-pressed", String(nextState));
      cell.classList.toggle("mr-flow-table__action--highlight", nextState);
      if (nextState) highlightedActions.add(actId);
      else highlightedActions.delete(actId);
    };
    actions.forEach((cell) => {
      const actId = cell.dataset.flowAction ?? "";
      if (highlightedActions.has(actId)) {
        cell.setAttribute("aria-pressed", "true");
        cell.classList.add("mr-flow-table__action--highlight");
      }
      cell.addEventListener("click", () => handleActionInteract(cell));
      cell.addEventListener("keydown", (e: KeyboardEvent) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleActionInteract(cell);
        }
      });
    });

    const spacers = tableMount.querySelectorAll<HTMLElement>(".mr-flow-table__spacer[data-flow-col]");
    spacers.forEach((cell) => {
      cell.addEventListener("click", () => {
        const colIdx = Number(cell.dataset.flowCol ?? "-1");
        if (!openCols.has(colIdx)) {
          openColumn(colIdx);
        }
      });
    });

    const finishCells = tableMount.querySelectorAll<HTMLElement>("[data-flow-finish]");
    const toggleFinishCell = (cell: HTMLElement): void => {
      const idx = Number(cell.dataset.flowFinish ?? "-1");
      const next = cell.getAttribute("aria-pressed") !== "true";
      cell.setAttribute("aria-pressed", String(next));
      cell.classList.toggle("is-done", next);
      if (next) checkedFinishRows.add(idx);
      else checkedFinishRows.delete(idx);
    };
    finishCells.forEach((cell) => {
      const idx = Number(cell.dataset.flowFinish ?? "-1");
      if (checkedFinishRows.has(idx)) {
        cell.setAttribute("aria-pressed", "true");
        cell.classList.add("is-done");
      }
      cell.addEventListener("click", () => toggleFinishCell(cell));
      cell.addEventListener("keydown", (e: KeyboardEvent) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggleFinishCell(cell);
        }
      });
    });
  };

  const rebuildTable = (): void => {
    if (!tableMount) return;
    tableMount.innerHTML = renderFlowTableGridHtml(activeMatrix, currentScale);
    bindInteractiveCells();
    applyBudgetOnResize(getWrapWidth());
  };

  autoFooterBtn?.addEventListener("click", () => {
    autoFooterEnabled = !autoFooterEnabled;
    saveAutoFooterPreference(autoFooterEnabled);
    activeMatrix = buildEffectiveFlowMatrix(matrix, autoFooterEnabled);
    colCount = Math.max(0, activeMatrix.columnCount);
    checkedFinishRows.clear();
    // Prune any out-of-range column indices and re-initialize layout cleanly
    Array.from(openCols).forEach((c) => {
      if (c >= colCount) openCols.delete(c);
    });
    Array.from(completedCols).forEach((c) => {
      if (c >= colCount) completedCols.delete(c);
    });
    hasInitializedLayout = false;
    rebuildTable();
    showToast(
      autoFooterEnabled
        ? "Moved trailing finishing steps into the bottom footer."
        : "Restored trailing finishing steps as table columns.",
    );
  });

  colResetBtn?.addEventListener("click", () => {
    resetColumns();
  });

  if (autoFooterEnabled) {
    rebuildTable();
  } else {
    bindInteractiveCells();
    applyBudgetOnResize(getWrapWidth());
  }

  if (tableMount && typeof ResizeObserver !== "undefined") {
    let lastMeasuredWidth = Math.round(getWrapWidth());
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const nextWidth = Math.round(entry.contentRect.width);
      if (nextWidth > 0 && Math.abs(nextWidth - lastMeasuredWidth) >= 2) {
        lastMeasuredWidth = nextWidth;
        applyBudgetOnResize(nextWidth);
      }
    });
    ro.observe(tableMount);
  }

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
      tableMount.innerHTML = renderFlowTableGridHtml(activeMatrix, clamped);
      bindInteractiveCells();
      syncColumnDom(getWrapWidth());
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
