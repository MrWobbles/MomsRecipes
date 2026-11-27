export function syncPageMeta(title: string, description: string): void {
  document.title = title;
  const descEl = document.querySelector<HTMLMetaElement>('meta[name="description"]');
  if (descEl) {
    descEl.content = description;
  }
}

let toastTimeoutId: number | undefined;

export function showToast(message: string): void {
  const toastEl = document.getElementById("site-toast");
  if (!toastEl) {
    return;
  }
  toastEl.textContent = message;
  toastEl.hidden = false;
  if (toastTimeoutId !== undefined) {
    window.clearTimeout(toastTimeoutId);
  }
  toastTimeoutId = window.setTimeout(() => {
    toastEl.hidden = true;
  }, 3800);
}
