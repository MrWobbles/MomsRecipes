import { esc } from "../utils/sanitize.js";

export interface BuilderIngredientDraft {
  amountText: string;
  metricText: string;
  item: string;
}

export interface BuilderActionDraft {
  columnIndex: number; // 1-based
  startRow: number; // 1-based
  endRow: number; // 1-based
  verb: string;
  detail: string;
}

export interface VisualCanvasCallbacks {
  readonly getBanners: () => string[];
  readonly setBanners: (banners: string[]) => void;
  readonly getFinishBanners: () => string[];
  readonly setFinishBanners: (banners: string[]) => void;
  readonly getIngredients: () => BuilderIngredientDraft[];
  readonly getActions: () => BuilderActionDraft[];
  readonly onMoveIngredientRow: (fromIdx: number, toIdx: number) => void;
  readonly onSyncAll: () => void;
  readonly onNotify: (msg: string) => void;
}

function getOrCreateModalRoot(): HTMLElement {
  let root = document.getElementById("mr-vcanvas-modal-root");
  if (!root) {
    root = document.createElement("div");
    root.id = "mr-vcanvas-modal-root";
    document.body.appendChild(root);
  }
  return root;
}

function closeModal(): void {
  const root = document.getElementById("mr-vcanvas-modal-root");
  if (root) {
    root.innerHTML = "";
  }
}

function openModalDialog(
  title: string,
  bodyHtml: string,
  onSave: (form: HTMLFormElement) => void,
  onDelete?: () => void,
): void {
  const root = getOrCreateModalRoot();
  const deleteBtnHtml = onDelete
    ? `<button class="mr-btn mr-btn--outline mr-btn--sm" type="button" id="mr-modal-delete" style="color: var(--color-error-text); border-color: var(--color-error-text);">Delete</button>`
    : `<span></span>`;

  root.innerHTML = `
    <div class="mr-modal-backdrop" id="mr-modal-backdrop">
      <form class="mr-modal" id="mr-modal-form" role="dialog" aria-modal="true" aria-labelledby="mr-modal-title" novalidate>
        <div class="mr-modal__head">
          <h3 id="mr-modal-title">${esc(title)}</h3>
          <button class="mr-builder-row__icon-btn" type="button" id="mr-modal-close" aria-label="Close modal">✕</button>
        </div>
        ${bodyHtml}
        <div class="mr-modal__foot">
          ${deleteBtnHtml}
          <div style="display: flex; gap: 0.5rem;">
            <button class="mr-btn mr-btn--soft mr-btn--sm" type="button" id="mr-modal-cancel">Cancel</button>
            <button class="mr-btn mr-btn--primary mr-btn--sm" type="submit">Apply Changes</button>
          </div>
        </div>
      </form>
    </div>
  `;

  const backdrop = document.getElementById("mr-modal-backdrop");
  const form = document.getElementById("mr-modal-form") as HTMLFormElement | null;
  const closeBtn = document.getElementById("mr-modal-close");
  const cancelBtn = document.getElementById("mr-modal-cancel");
  const deleteBtn = document.getElementById("mr-modal-delete");

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === "Escape") {
      document.removeEventListener("keydown", onKeyDown);
      closeModal();
    }
  };
  document.addEventListener("keydown", onKeyDown);

  const dismiss = (): void => {
    document.removeEventListener("keydown", onKeyDown);
    closeModal();
  };

  closeBtn?.addEventListener("click", dismiss);
  cancelBtn?.addEventListener("click", dismiss);
  backdrop?.addEventListener("click", (e: MouseEvent) => {
    if (e.target === backdrop) dismiss();
  });

  deleteBtn?.addEventListener("click", () => {
    onDelete?.();
    dismiss();
  });

  form?.addEventListener("submit", (e: SubmitEvent) => {
    e.preventDefault();
    onSave(form);
    dismiss();
  });

  const firstInput = form?.querySelector<HTMLElement>("input, textarea");
  firstInput?.focus();
}

export function renderInteractiveFlowCanvas(
  mountEl: HTMLElement,
  callbacks: VisualCanvasCallbacks,
): void {
  const banners = callbacks.getBanners();
  const finishBanners = callbacks.getFinishBanners();
  const ingredients = callbacks.getIngredients();
  const actions = callbacks.getActions();

  const rowCount = Math.max(1, ingredients.length);
  const maxActionCol = Math.max(1, ...actions.map((a) => Math.max(1, a.columnIndex)));
  // Include 1 extra empty "+ Col" column on the right so users can drag or click to expand columns
  const colCount = Math.min(12, maxActionCol);
  const totalCols = 1 + colCount;

  // Detect trailing full-span columns that occur after all ingredients are already covered
  const trailingFinishCols: number[] = [];
  if (colCount > 1 && rowCount > 0) {
    for (let c = colCount; c >= 2; c--) {
      const colActs = actions.filter((a) => a.columnIndex === c);
      if (colActs.length !== 1) break;
      const onlyAct = colActs[0]!;
      if (onlyAct.startRow > 1 || onlyAct.endRow < rowCount) break;
      const priorCovered = new Set<number>();
      for (const a of actions) {
        if (a.columnIndex < c) {
          for (let r = a.startRow; r <= a.endRow; r++) priorCovered.add(r);
        }
      }
      if (priorCovered.size < rowCount) break;
      trailingFinishCols.unshift(c);
    }
  }

  const prepHtml = (banners.length > 0 ? banners : ["Click to edit prep banner (e.g. Preheat oven to 350°F)"])
    .map(
      (b, idx) => `
      <tr>
        <th class="mr-vtable__prep" colspan="${totalCols}" data-v-prep="${idx}" tabindex="0" role="button" title="Click to edit preparation banners">
          ${esc(b)} <span class="mr-vtable__prep-hint">✎</span>
        </th>
      </tr>`,
    )
    .join("");

  const colHeadsHtml = Array.from({ length: colCount }, (_, cIdx) => {
    const colNum = cIdx + 1;
    return `
      <th class="mr-vtable__colhead" data-v-col-head="${cIdx}">
        <div class="mr-vtable__colhead-bar">
          <span>Col ${colNum}</span>
          <div class="mr-vtable__colhead-btns">
            <button type="button" class="mr-vtable__col-btn" data-v-insert-col="${colNum}" title="Insert column after Col ${colNum}" aria-label="Insert column after Column ${colNum}" ${
              colCount >= 12 ? "disabled" : ""
            }>+</button>
            <button type="button" class="mr-vtable__col-btn mr-vtable__col-btn--danger" data-v-del-col="${colNum}" title="Delete Column ${colNum}" aria-label="Delete Column ${colNum}" ${
              colCount <= 1 ? "disabled" : ""
            }>✕</button>
          </div>
        </div>
      </th>
    `;
  }).join("");

  const colHeaderRowHtml = `
    <tr>
      <th class="mr-vtable__colhead mr-vtable__colhead--ing">Ingredients (${ingredients.length} rows)</th>
      ${colHeadsHtml}
    </tr>
  `;

  // Build coordinate coverage map (0-based row, 0-based col)
  const covered: boolean[][] = Array.from({ length: rowCount }, () =>
    Array.from({ length: colCount }, () => false),
  );
  const actionByCoord = new Map<string, { act: BuilderActionDraft; idx: number }>();

  actions.forEach((act, idx) => {
    const c = Math.min(colCount - 1, Math.max(0, act.columnIndex - 1));
    const sR = Math.min(rowCount - 1, Math.max(0, act.startRow - 1));
    const eR = Math.min(rowCount - 1, Math.max(sR, act.endRow - 1));
    if (!actionByCoord.has(`${sR}:${c}`) && !covered[sR]?.[c]) {
      actionByCoord.set(`${sR}:${c}`, { act, idx });
      for (let r = sR + 1; r <= eR; r++) {
        if (covered[r]) covered[r][c] = true;
      }
    }
  });

  const rowsHtml = ingredients
    .map((ing, rIdx) => {
      const cellsHtml: string[] = [];
      for (let cIdx = 0; cIdx < colCount; cIdx++) {
        if (covered[rIdx]?.[cIdx]) continue;
        const found = actionByCoord.get(`${rIdx}:${cIdx}`);
        if (found) {
          const { act, idx } = found;
          const sR = Math.min(rowCount - 1, Math.max(0, act.startRow - 1));
          const eR = Math.min(rowCount - 1, Math.max(sR, act.endRow - 1));
          const span = Math.max(1, eR - sR + 1);
          const rowspanAttr = span > 1 ? ` rowspan="${span}"` : "";
          const detailHtml = act.detail.trim()
            ? `<small>${esc(act.detail)}</small>`
            : "";

          cellsHtml.push(`
            <td class="mr-vtable__action"${rowspanAttr} data-v-act-cell="${idx}" data-v-col="${cIdx}" data-v-row="${rIdx}">
              <div class="mr-vtable__action-inner">
                <span class="mr-vtable__resize-bar" data-v-resize="top" data-v-act-idx="${idx}" title="Drag up/down to resize top row span"></span>
                <div class="mr-vtable__action-body" data-v-edit-act="${idx}" tabindex="0" role="button" title="Click to edit step, or drag grip to move column">
                  <span class="mr-vtable__grip" style="width: 1.55rem; height: 1.55rem; font-size: 0.85rem; margin-inline: auto; margin-bottom: 0.2rem;" data-v-drag-act="${idx}" title="Drag to move step to another column or row">⋮⋮</span>
                  <strong>${esc(act.verb || "mix")}</strong>
                  ${detailHtml}
                </div>
                <span class="mr-vtable__resize-bar" data-v-resize="bottom" data-v-act-idx="${idx}" title="Drag up/down to resize bottom row span"></span>
              </div>
            </td>
          `);
        } else {
          cellsHtml.push(`
            <td class="mr-vtable__empty" data-v-empty-row="${rIdx}" data-v-empty-col="${cIdx}" data-v-row="${rIdx}" data-v-col="${cIdx}" tabindex="0" role="button" title="Click to add a step here, or drop a step here">
              <span class="mr-vtable__empty-plus">+ step</span>
            </td>
          `);
        }
      }

      const metricPart = ing.metricText.trim()
        ? ` <span style="color: var(--color-text-secondary); font-weight: 500;">(${esc(ing.metricText.trim())})</span>`
        : "";

      return `
        <tr data-v-row-tr="${rIdx}">
          <td class="mr-vtable__ing" data-v-ing-cell="${rIdx}" data-v-row="${rIdx}">
            <div class="mr-vtable__ing-box">
              <span class="mr-vtable__grip" data-v-drag-ing="${rIdx}" title="Drag up/down to reorder ingredient row">⋮⋮</span>
              <div class="mr-vtable__ing-text" data-v-edit-ing="${rIdx}" tabindex="0" role="button" title="Click to edit ingredient">
                <span style="font-family: var(--font-heading); font-weight: 700;">${esc(ing.amountText)}</span>${metricPart} ${esc(ing.item)}
              </div>
            </div>
          </td>
          ${cellsHtml.join("")}
        </tr>
      `;
    })
    .join("");

  const finishFooterHtml =
    finishBanners.length > 0
      ? `<tfoot>${finishBanners
          .map(
            (b, idx) => `
          <tr>
            <th class="mr-vtable__prep" colspan="${totalCols}" data-v-finish="${idx}" tabindex="0" role="button" title="Click to edit finishing banners">
              <span style="font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--color-text-sage); margin-right: 0.45rem;">Finish${finishBanners.length > 1 ? ` ${idx + 1}` : ""}:</span>${esc(b)} <span class="mr-vtable__prep-hint">✎</span>
            </th>
          </tr>`,
          )
          .join("")}</tfoot>`
      : `<tfoot>
          <tr>
            <th class="mr-vtable__prep" colspan="${totalCols}" data-v-finish="0" tabindex="0" role="button" style="opacity: 0.75; font-size: 0.8rem;" title="Click to add optional bottom finishing banners">
              + Add Finish Banners (optional — bake, cool, rest, serve) <span class="mr-vtable__prep-hint">✎</span>
            </th>
          </tr>
        </tfoot>`;

  const moveFinishBtnHtml =
    trailingFinishCols.length > 0
      ? `<button class="mr-btn mr-btn--outline mr-btn--sm" type="button" id="vcanvas-move-finish" title="Move trailing post-combination column(s) into bottom Finish Banners">↓ Move Finish Steps to Footer (${trailingFinishCols.length})</button>`
      : "";

  mountEl.innerHTML = `
    <div class="mr-vcanvas">
      <div class="mr-vcanvas__toolbar">
        <div>
          <strong style="font-family: var(--font-heading); color: var(--color-text-sage);">Interactive Flow-Table Card Editor</strong>
          <p style="font-size: var(--text-xs); color: var(--color-text-secondary);">Tap any cell to edit in a popup · Drag <strong>⋮⋮</strong> to reorder rows or move steps · Drag <strong>══</strong> bars to resize step spans.</p>
        </div>
        <div class="mr-vcanvas__btns">
          <button class="mr-btn mr-btn--soft mr-btn--sm" type="button" id="vcanvas-add-ing">+ Add Ingredient Row</button>
          <button class="mr-btn mr-btn--soft mr-btn--sm" type="button" id="vcanvas-add-col">+ Add Step Column</button>
          <button class="mr-btn mr-btn--soft mr-btn--sm" type="button" id="vcanvas-edit-banners">✎ Prep Banners</button>
          <button class="mr-btn mr-btn--soft mr-btn--sm" type="button" id="vcanvas-edit-finish">✎ Finish Banners</button>
          ${moveFinishBtnHtml}
        </div>
      </div>
      <div class="mr-flow-wrap">
        <table class="mr-vtable" aria-label="Interactive flow-table editor">
          <thead>${prepHtml}${colHeaderRowHtml}</thead>
          <tbody>${rowsHtml}</tbody>
          ${finishFooterHtml}
        </table>
      </div>
      <div class="mr-vcanvas__legend">
        <span><strong>Tap text:</strong> Edit ingredient, step, prep banner, or finish banner</span>
        <span><strong>Drag ⋮⋮:</strong> Reorder ingredient rows or move a step to another column</span>
        <span><strong>Drag ══:</strong> Stretch or shrink how many rows a step covers</span>
      </div>
    </div>
  `;

  // 1. Toolbar buttons
  mountEl.querySelector("#vcanvas-add-ing")?.addEventListener("click", () => {
    ingredients.push({
      amountText: "1/2 cup",
      metricText: "",
      item: "new ingredient",
    });
    const newRow = ingredients.length;
    callbacks.onSyncAll();
    openIngredientModal(newRow - 1, ingredients, actions, callbacks);
  });

  mountEl.querySelector("#vcanvas-add-col")?.addEventListener("click", () => {
    const nextCol = Math.max(0, ...actions.map((a) => a.columnIndex)) + 1;
    if (nextCol > 12) {
      callbacks.onNotify("Maximum of 12 step columns reached.");
      return;
    }
    actions.push({
      columnIndex: nextCol,
      startRow: 1,
      endRow: ingredients.length,
      verb: "mix",
      detail: "",
    });
    const newActIdx = actions.length - 1;
    callbacks.onSyncAll();
    openActionModal(newActIdx, ingredients.length, actions, callbacks);
  });

  const openBannersModal = (): void => {
    const currentText = callbacks.getBanners().join("\n");
    openModalDialog(
      "Edit Top Preparation Banners",
      `
        <div class="mr-field">
          <label class="mr-field__label" for="m-banners">One banner per line (e.g. pan size &amp; oven temperature)</label>
          <textarea class="mr-textarea" id="m-banners" name="banners" rows="3" style="min-height: 5.5rem;">${esc(currentText)}</textarea>
        </div>
      `,
      (form) => {
        const val = (form.elements.namedItem("banners") as HTMLTextAreaElement)?.value ?? "";
        const lines = val
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean);
        callbacks.setBanners(lines.length > 0 ? lines : ["Prep workspace"]);
        callbacks.onSyncAll();
      },
    );
  };

  mountEl.querySelector("#vcanvas-edit-banners")?.addEventListener("click", openBannersModal);
  mountEl.querySelectorAll<HTMLElement>("[data-v-prep]").forEach((th) => {
    th.addEventListener("click", openBannersModal);
  });

  const openFinishBannersModal = (): void => {
    const currentText = callbacks.getFinishBanners().join("\n");
    openModalDialog(
      "Edit Bottom Finish Banners",
      `
        <div class="mr-field">
          <label class="mr-field__label" for="m-finish-banners">One finishing step per line (optional — bake, cool, rest, serve after all ingredients are combined)</label>
          <textarea class="mr-textarea" id="m-finish-banners" name="finishBanners" rows="3" style="min-height: 5.5rem;" placeholder="Bake at 350°F (175°C) for 30–35 min&#10;Cool in pan 15 min before slicing">${esc(currentText)}</textarea>
        </div>
      `,
      (form) => {
        const val = (form.elements.namedItem("finishBanners") as HTMLTextAreaElement)?.value ?? "";
        const lines = val
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean);
        callbacks.setFinishBanners(lines);
        callbacks.onSyncAll();
      },
    );
  };

  mountEl.querySelector("#vcanvas-edit-finish")?.addEventListener("click", openFinishBannersModal);
  mountEl.querySelectorAll<HTMLElement>("[data-v-finish]").forEach((th) => {
    th.addEventListener("click", openFinishBannersModal);
  });

  mountEl.querySelector("#vcanvas-move-finish")?.addEventListener("click", () => {
    if (trailingFinishCols.length === 0) return;
    const trailingSet = new Set(trailingFinishCols);
    const movedLines: string[] = [];
    for (const c of trailingFinishCols) {
      const act = actions.find((a) => a.columnIndex === c);
      if (!act) continue;
      const cleanVerb = act.verb.trim();
      const titleVerb = cleanVerb
        ? cleanVerb.charAt(0).toUpperCase() + cleanVerb.slice(1)
        : "Finish";
      const cleanDetail = act.detail
        .split(/\n+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .join(" · ");
      movedLines.push(cleanDetail ? `${titleVerb} — ${cleanDetail}` : titleVerb);
    }
    for (let i = actions.length - 1; i >= 0; i--) {
      const a = actions[i];
      if (a && trailingSet.has(a.columnIndex)) {
        actions.splice(i, 1);
      }
    }
    const existingFinish = callbacks.getFinishBanners();
    callbacks.setFinishBanners([...movedLines, ...existingFinish]);
    callbacks.onSyncAll();
    callbacks.onNotify(
      `Moved ${movedLines.length} finishing step${movedLines.length === 1 ? "" : "s"} to Finish Banners.`,
    );
  });

  // 1b. Inline Column Header buttons (+ insert column, ✕ delete column)
  mountEl.querySelectorAll<HTMLButtonElement>("[data-v-insert-col]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const afterCol = Number(btn.dataset.vInsertCol ?? "1");
      if (colCount >= 12) {
        callbacks.onNotify("Maximum of 12 step columns reached.");
        return;
      }
      if (afterCol < colCount) {
        // Shift columns to the right by +1, creating a clean empty column in between
        actions.forEach((a) => {
          if (a.columnIndex > afterCol) {
            a.columnIndex += 1;
          }
        });
        callbacks.onSyncAll();
        callbacks.onNotify(`Inserted Column ${afterCol + 1} — tap any "+ step" cell to add a step.`);
      } else {
        // Appending a new column at the right end
        const newCol = colCount + 1;
        actions.push({
          columnIndex: newCol,
          startRow: 1,
          endRow: ingredients.length,
          verb: "mix",
          detail: "",
        });
        const newIdx = actions.length - 1;
        callbacks.onSyncAll();
        openActionModal(newIdx, ingredients.length, actions, callbacks);
      }
    });
  });

  mountEl.querySelectorAll<HTMLButtonElement>("[data-v-del-col]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (colCount <= 1) return;
      const targetCol = Number(btn.dataset.vDelCol ?? "1");
      // Remove all actions in targetCol, and shift higher columns left by 1
      for (let i = actions.length - 1; i >= 0; i--) {
        const a = actions[i];
        if (!a) continue;
        if (a.columnIndex === targetCol) {
          actions.splice(i, 1);
        } else if (a.columnIndex > targetCol) {
          a.columnIndex -= 1;
        }
      }
      // Keep at least one default action if the entire table would otherwise have 0 actions
      if (actions.length === 0) {
        actions.push({
          columnIndex: 1,
          startRow: 1,
          endRow: ingredients.length,
          verb: "mix",
          detail: "",
        });
      }
      callbacks.onSyncAll();
      callbacks.onNotify(`Deleted Column ${targetCol}.`);
    });
  });

  // 2. Click-to-edit Ingredient cells
  mountEl.querySelectorAll<HTMLElement>("[data-v-edit-ing]").forEach((el) => {
    el.addEventListener("click", () => {
      const idx = Number(el.dataset.vEditIng ?? "0");
      openIngredientModal(idx, ingredients, actions, callbacks);
    });
  });

  // 3. Click-to-edit Action cells
  mountEl.querySelectorAll<HTMLElement>("[data-v-edit-act]").forEach((el) => {
    el.addEventListener("click", (e: MouseEvent) => {
      if ((e.target as HTMLElement)?.closest("[data-v-drag-act]")) return;
      const idx = Number(el.dataset.vEditAct ?? "0");
      openActionModal(idx, ingredients.length, actions, callbacks);
    });
  });

  // 4. Click empty cell to create a step right there
  mountEl.querySelectorAll<HTMLElement>("[data-v-empty-row]").forEach((td) => {
    td.addEventListener("click", () => {
      const r = Number(td.dataset.vEmptyRow ?? "0") + 1;
      const c = Number(td.dataset.vEmptyCol ?? "0") + 1;
      actions.push({
        columnIndex: c,
        startRow: r,
        endRow: r,
        verb: "mix",
        detail: "",
      });
      const newIdx = actions.length - 1;
      callbacks.onSyncAll();
      openActionModal(newIdx, ingredients.length, actions, callbacks);
    });
  });

  // 5. Pointer Drag: Reorder Ingredient Rows (Touch + Mouse)
  mountEl.querySelectorAll<HTMLElement>("[data-v-drag-ing]").forEach((grip) => {
    grip.addEventListener("pointerdown", (downEv: PointerEvent) => {
      if (downEv.pointerType === "mouse" && downEv.button !== 0) return;
      downEv.preventDefault();
      const fromIdx = Number(grip.dataset.vDragIng ?? "0");
      let targetIdx = fromIdx;

      const clearOver = (): void => {
        mountEl
          .querySelectorAll(".mr-vtable__ing--dragover")
          .forEach((el) => el.classList.remove("mr-vtable__ing--dragover"));
      };

      try {
        grip.setPointerCapture(downEv.pointerId);
      } catch {
        // Ignore
      }

      const onMove = (ev: PointerEvent): void => {
        ev.preventDefault();
        const hit = document.elementFromPoint(ev.clientX, ev.clientY);
        const overTr = hit?.closest<HTMLElement>("[data-v-row-tr]");
        clearOver();
        if (overTr && mountEl.contains(overTr)) {
          const r = Number(overTr.dataset.vRowTr ?? String(fromIdx));
          targetIdx = r;
          overTr.querySelector(".mr-vtable__ing")?.classList.add("mr-vtable__ing--dragover");
        }
      };

      const onEnd = (ev: PointerEvent): void => {
        grip.removeEventListener("pointermove", onMove);
        grip.removeEventListener("pointerup", onEnd);
        grip.removeEventListener("pointercancel", onEnd);
        try {
          grip.releasePointerCapture(ev.pointerId);
        } catch {
          // Ignore
        }
        clearOver();
        if (targetIdx !== fromIdx) {
          callbacks.onMoveIngredientRow(fromIdx, targetIdx);
        }
      };

      grip.addEventListener("pointermove", onMove);
      grip.addEventListener("pointerup", onEnd);
      grip.addEventListener("pointercancel", onEnd);
    });
  });

  // 6. Pointer Drag: Resize Action Step Row-Span (Top & Bottom ══ bars)
  mountEl.querySelectorAll<HTMLElement>("[data-v-resize]").forEach((bar) => {
    bar.addEventListener("pointerdown", (downEv: PointerEvent) => {
      if (downEv.pointerType === "mouse" && downEv.button !== 0) return;
      downEv.preventDefault();
      downEv.stopPropagation();

      const edge = bar.dataset.vResize as "top" | "bottom";
      const actIdx = Number(bar.dataset.vActIdx ?? "0");
      const act = actions[actIdx];
      if (!act) return;

      const cellEl = bar.closest<HTMLElement>("[data-v-act-cell]");
      cellEl?.classList.add("mr-vtable__action--active");

      try {
        bar.setPointerCapture(downEv.pointerId);
      } catch {
        // Ignore
      }

      const rowTrs = Array.from(mountEl.querySelectorAll<HTMLElement>("[data-v-row-tr]"));
      const rowRects = rowTrs.map((tr, i) => ({
        row1Based: i + 1,
        tr,
        rect: tr.getBoundingClientRect(),
      }));

      const cellRect = cellEl?.getBoundingClientRect();

      // Create floating resize indicator box so the user sees exactly where the span will stop
      const ghostEl = document.createElement("div");
      ghostEl.className = `mr-vtable-resize-ghost mr-vtable-resize-ghost--${edge}`;
      const badgeEl = document.createElement("span");
      badgeEl.className = "mr-vtable-resize-ghost__badge";
      ghostEl.appendChild(badgeEl);
      document.body.appendChild(ghostEl);

      const getRowAtY = (clientY: number): number => {
        for (const entry of rowRects) {
          if (clientY >= entry.rect.top && clientY <= entry.rect.bottom) {
            return entry.row1Based;
          }
        }
        if (rowRects.length > 0 && clientY < rowRects[0]!.rect.top) return 1;
        return rowRects.length || 1;
      };

      let nextStart = act.startRow;
      let nextEnd = act.endRow;

      const updateResizeVisuals = (): void => {
        rowRects.forEach((entry) => {
          const inSpan = entry.row1Based >= nextStart && entry.row1Based <= nextEnd;
          entry.tr.classList.toggle("mr-vtable__row--resize-target", inSpan);
          entry.tr.classList.toggle(
            "mr-vtable__row--resize-edge-top",
            edge === "top" && entry.row1Based === nextStart,
          );
          entry.tr.classList.toggle(
            "mr-vtable__row--resize-edge-bottom",
            edge === "bottom" && entry.row1Based === nextEnd,
          );
        });

        const startEntry = rowRects[nextStart - 1];
        const endEntry = rowRects[nextEnd - 1];
        if (cellRect && startEntry && endEntry) {
          const topPx = startEntry.rect.top;
          const heightPx = Math.max(24, endEntry.rect.bottom - startEntry.rect.top);
          ghostEl.style.left = `${cellRect.left}px`;
          ghostEl.style.width = `${cellRect.width}px`;
          ghostEl.style.top = `${topPx}px`;
          ghostEl.style.height = `${heightPx}px`;
        }

        const spanCount = nextEnd - nextStart + 1;
        badgeEl.textContent =
          nextStart === nextEnd
            ? `Row ${nextStart} (1 row)`
            : `Rows ${nextStart}–${nextEnd} (${spanCount} rows)`;
      };

      updateResizeVisuals();

      const onMove = (ev: PointerEvent): void => {
        ev.preventDefault();
        const hoveredRow = getRowAtY(ev.clientY);
        if (edge === "top") {
          nextStart = Math.min(act.endRow, Math.max(1, hoveredRow));
        } else {
          nextEnd = Math.max(act.startRow, Math.min(ingredients.length, hoveredRow));
        }
        updateResizeVisuals();
      };

      const onEnd = (ev: PointerEvent): void => {
        bar.removeEventListener("pointermove", onMove);
        bar.removeEventListener("pointerup", onEnd);
        bar.removeEventListener("pointercancel", onEnd);
        try {
          bar.releasePointerCapture(ev.pointerId);
        } catch {
          // Ignore
        }
        cellEl?.classList.remove("mr-vtable__action--active");
        ghostEl.remove();
        rowRects.forEach((entry) => {
          entry.tr.classList.remove(
            "mr-vtable__row--resize-target",
            "mr-vtable__row--resize-edge-top",
            "mr-vtable__row--resize-edge-bottom",
          );
        });
        if (nextStart !== act.startRow || nextEnd !== act.endRow) {
          act.startRow = nextStart;
          act.endRow = nextEnd;
          callbacks.onSyncAll();
          callbacks.onNotify(`Resized "${act.verb}" to span Rows ${act.startRow}–${act.endRow}.`);
        }
      };

      bar.addEventListener("pointermove", onMove);
      bar.addEventListener("pointerup", onEnd);
      bar.addEventListener("pointercancel", onEnd);
    });
  });

  // 7. Pointer Drag: Move Action Step across Columns or Rows
  mountEl.querySelectorAll<HTMLElement>("[data-v-drag-act]").forEach((grip) => {
    grip.addEventListener("pointerdown", (downEv: PointerEvent) => {
      if (downEv.pointerType === "mouse" && downEv.button !== 0) return;
      downEv.preventDefault();
      downEv.stopPropagation();

      const actIdx = Number(grip.dataset.vDragAct ?? "0");
      const act = actions[actIdx];
      if (!act) return;

      const sourceCell = grip.closest<HTMLElement>("[data-v-act-cell]");
      sourceCell?.classList.add("mr-vtable__action--active");

      try {
        grip.setPointerCapture(downEv.pointerId);
      } catch {
        // Ignore
      }

      let targetCol = act.columnIndex;
      let targetRow = act.startRow;
      let targetSwapIdx: number | null = null;

      const clearOver = (): void => {
        mountEl
          .querySelectorAll(".mr-vtable__empty--dragover")
          .forEach((el) => el.classList.remove("mr-vtable__empty--dragover"));
      };

      const onMove = (ev: PointerEvent): void => {
        ev.preventDefault();
        const hit = document.elementFromPoint(ev.clientX, ev.clientY);
        const overTd = hit?.closest<HTMLElement>("td[data-v-col]");
        clearOver();
        if (overTd && mountEl.contains(overTd)) {
          const c = Number(overTd.dataset.vCol ?? "0") + 1;
          const r = Number(overTd.dataset.vRow ?? "0") + 1;
          targetCol = c;
          targetRow = r;
          targetSwapIdx = overTd.dataset.vActCell
            ? Number(overTd.dataset.vActCell)
            : null;
          overTd.classList.add("mr-vtable__empty--dragover");
        }
      };

      const onEnd = (ev: PointerEvent): void => {
        grip.removeEventListener("pointermove", onMove);
        grip.removeEventListener("pointerup", onEnd);
        grip.removeEventListener("pointercancel", onEnd);
        try {
          grip.releasePointerCapture(ev.pointerId);
        } catch {
          // Ignore
        }
        sourceCell?.classList.remove("mr-vtable__action--active");
        clearOver();

        if (targetSwapIdx !== null && targetSwapIdx !== actIdx && actions[targetSwapIdx]) {
          // Swap columns with the target action step!
          const other = actions[targetSwapIdx]!;
          const tmpCol = act.columnIndex;
          act.columnIndex = other.columnIndex;
          other.columnIndex = tmpCol;
          callbacks.onSyncAll();
          callbacks.onNotify(`Swapped "${act.verb}" and "${other.verb}" columns.`);
        } else if (targetCol !== act.columnIndex || targetRow !== act.startRow) {
          const spanLen = act.endRow - act.startRow;
          act.columnIndex = targetCol;
          act.startRow = Math.min(ingredients.length, Math.max(1, targetRow));
          act.endRow = Math.min(ingredients.length, act.startRow + spanLen);
          callbacks.onSyncAll();
          callbacks.onNotify(`Moved "${act.verb}" to Column ${act.columnIndex}.`);
        }
      };

      grip.addEventListener("pointermove", onMove);
      grip.addEventListener("pointerup", onEnd);
      grip.addEventListener("pointercancel", onEnd);
    });
  });
}

function openIngredientModal(
  idx: number,
  ingredients: BuilderIngredientDraft[],
  actions: BuilderActionDraft[],
  callbacks: VisualCanvasCallbacks,
): void {
  const ing = ingredients[idx];
  if (!ing) return;

  openModalDialog(
    `Edit Ingredient (Row ${idx + 1})`,
    `
      <div class="mr-admin-grid mr-admin-grid--2">
        <div class="mr-field">
          <label class="mr-field__label" for="m-ing-us">US Amount</label>
          <input class="mr-input" id="m-ing-us" name="amountText" value="${esc(ing.amountText)}" placeholder="e.g. 1 cup" />
        </div>
        <div class="mr-field">
          <label class="mr-field__label" for="m-ing-metric">Metric Weight (optional)</label>
          <input class="mr-input" id="m-ing-metric" name="metricText" value="${esc(ing.metricText)}" placeholder="e.g. 200 g" />
        </div>
      </div>
      <div class="mr-field">
        <label class="mr-field__label" for="m-ing-item">Ingredient Name &amp; Prep</label>
        <textarea class="mr-textarea" id="m-ing-item" name="item" rows="2" style="min-height: 4.5rem;">${esc(ing.item)}</textarea>
      </div>
    `,
    (form) => {
      ing.amountText =
        (form.elements.namedItem("amountText") as HTMLInputElement)?.value.trim() ?? "";
      ing.metricText =
        (form.elements.namedItem("metricText") as HTMLInputElement)?.value.trim() ?? "";
      ing.item =
        (form.elements.namedItem("item") as HTMLTextAreaElement)?.value.trim() ||
        `Ingredient ${idx + 1}`;
      callbacks.onSyncAll();
    },
    ingredients.length > 1
      ? () => {
          ingredients.splice(idx, 1);
          const maxR = ingredients.length;
          actions.forEach((act) => {
            act.startRow = Math.min(maxR, Math.max(1, act.startRow));
            act.endRow = Math.min(maxR, Math.max(act.startRow, act.endRow));
          });
          callbacks.onSyncAll();
        }
      : undefined,
  );
}

function openActionModal(
  idx: number,
  rowCount: number,
  actions: BuilderActionDraft[],
  callbacks: VisualCanvasCallbacks,
): void {
  const act = actions[idx];
  if (!act) return;

  openModalDialog(
    `Edit Step (Column ${act.columnIndex})`,
    `
      <div class="mr-field">
        <label class="mr-field__label" for="m-act-verb">Action Verb (Bold Heading)</label>
        <input class="mr-input" id="m-act-verb" name="verb" value="${esc(act.verb)}" placeholder="e.g. melt, mix, fold in, bake" required />
      </div>
      <div class="mr-field">
        <label class="mr-field__label" for="m-act-detail">Temp / Time / Step Note (Multi-line)</label>
        <textarea class="mr-textarea" id="m-act-detail" name="detail" rows="3" style="min-height: 5rem;" placeholder="e.g. 350°F&#10;(170°C)&#10;30 to 40 min">${esc(act.detail)}</textarea>
      </div>
      <div class="mr-admin-grid mr-admin-grid--3">
        <div class="mr-field">
          <label class="mr-field__label" for="m-act-col">Column #</label>
          <input class="mr-input" id="m-act-col" name="columnIndex" type="number" min="1" max="12" value="${act.columnIndex}" />
        </div>
        <div class="mr-field">
          <label class="mr-field__label" for="m-act-start">From Row</label>
          <input class="mr-input" id="m-act-start" name="startRow" type="number" min="1" max="${rowCount}" value="${act.startRow}" />
        </div>
        <div class="mr-field">
          <label class="mr-field__label" for="m-act-end">To Row</label>
          <input class="mr-input" id="m-act-end" name="endRow" type="number" min="1" max="${rowCount}" value="${act.endRow}" />
        </div>
      </div>
    `,
    (form) => {
      act.verb =
        (form.elements.namedItem("verb") as HTMLInputElement)?.value.trim() || "mix";
      act.detail =
        (form.elements.namedItem("detail") as HTMLTextAreaElement)?.value.trim() ?? "";
      act.columnIndex = Math.max(
        1,
        Math.min(
          12,
          Number((form.elements.namedItem("columnIndex") as HTMLInputElement)?.value) || 1,
        ),
      );
      const sR = Math.max(
        1,
        Math.min(
          rowCount,
          Number((form.elements.namedItem("startRow") as HTMLInputElement)?.value) || 1,
        ),
      );
      const eR = Math.max(
        sR,
        Math.min(
          rowCount,
          Number((form.elements.namedItem("endRow") as HTMLInputElement)?.value) || sR,
        ),
      );
      act.startRow = sR;
      act.endRow = eR;
      callbacks.onSyncAll();
    },
    actions.length > 1
      ? () => {
          actions.splice(idx, 1);
          callbacks.onSyncAll();
        }
      : undefined,
  );
}
