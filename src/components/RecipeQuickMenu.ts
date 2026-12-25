import {
  isVoiceRecognitionSupported,
  KitchenVoiceController,
  type VoiceCommand,
} from "../utils/kitchenVoice.js";
import type { RouteId } from "../utils/routing.js";
import { showToast } from "../utils/seoMeta.js";
import { loadUserPrefs, updateUserPrefs } from "../utils/userPrefsCookie.js";

let activeWakeLock: WakeLockSentinel | null = null;
let wakeLockDesired = false;
let wakeVisibilityBound = false;
let activeVoiceController: KitchenVoiceController | null = null;

function playVoiceWakeChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [659.25, 880];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const start = ctx.currentTime + i * 0.09;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.18);
    });
  } catch {
    // Ignore audio errors
  }
}

export function initSavedDisplayPreferences(): void {
  const prefs = loadUserPrefs();
  if (prefs.darkMode) {
    document.documentElement.setAttribute("data-theme", "dark");
  } else {
    document.documentElement.removeAttribute("data-theme");
  }
  if (prefs.largeText) {
    document.documentElement.setAttribute("data-recipe-large-text", "true");
  } else {
    document.documentElement.removeAttribute("data-recipe-large-text");
  }
  wakeLockDesired = Boolean(prefs.keepAwake);
}

function isDarkMode(): boolean {
  return document.documentElement.getAttribute("data-theme") === "dark";
}

function setDarkMode(enabled: boolean): void {
  if (enabled) {
    document.documentElement.setAttribute("data-theme", "dark");
  } else {
    document.documentElement.removeAttribute("data-theme");
  }
  updateUserPrefs({ darkMode: enabled });
}

function isLargeText(): boolean {
  return document.documentElement.getAttribute("data-recipe-large-text") === "true";
}

function setLargeText(enabled: boolean): void {
  if (enabled) {
    document.documentElement.setAttribute("data-recipe-large-text", "true");
  } else {
    document.documentElement.removeAttribute("data-recipe-large-text");
  }
  updateUserPrefs({ largeText: enabled });
}

async function acquireWakeLock(): Promise<boolean> {
  if (!("wakeLock" in navigator) || !navigator.wakeLock) return false;
  try {
    if (activeWakeLock && !activeWakeLock.released) {
      return true;
    }
    const sentinel = await navigator.wakeLock.request("screen");
    activeWakeLock = sentinel;
    sentinel.addEventListener("release", () => {
      if (activeWakeLock === sentinel) {
        activeWakeLock = null;
      }
    });
    return true;
  } catch {
    return false;
  }
}

async function releaseWakeLock(): Promise<void> {
  if (activeWakeLock && !activeWakeLock.released) {
    try {
      await activeWakeLock.release();
    } catch {
      // Ignore
    }
  }
  activeWakeLock = null;
}

function playTimerChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [587.33, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const start = ctx.currentTime + i * 0.18;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.38);
    });
  } catch {
    // Ignore audio errors
  }
}

function formatTimerSeconds(totalSec: number): string {
  const clamped = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function mountRecipeQuickMenu(route: RouteId): void {
  activeVoiceController?.stop();
  activeVoiceController = null;
  document.getElementById("mr-quick-menu")?.remove();

  const isRecipePage = route === "recipe";
  const hasFlowCard = Boolean(document.querySelector("[data-flow-card]"));
  const hasNutrition = Boolean(document.getElementById("recipe-nutrition-root"));
  const hasTraditional = Boolean(document.getElementById("tab-traditional"));
  const voiceSupported = isVoiceRecognitionSupported();

  const wrap = document.createElement("aside");
  wrap.id = "mr-quick-menu";
  wrap.className = "mr-qmenu";
  wrap.setAttribute("aria-label", "Kitchen display options and quick navigation");

  const darkOn = isDarkMode();
  const largeOn = isLargeText();

  wrap.innerHTML = `
    <div class="mr-qmenu__panel" id="mr-qmenu-panel" role="dialog" aria-label="Kitchen options" hidden>
      <div class="mr-qmenu__head">
        <strong>${isRecipePage ? "🍳 Recipe Tools" : "⚙️ Display &amp; Tools"}</strong>
        <button class="mr-qmenu__close" type="button" id="mr-qmenu-close" aria-label="Close options">✕</button>
      </div>

      <div class="mr-qmenu__section">
        <span class="mr-qmenu__section-label">Display &amp; Screen</span>
        <button class="mr-qmenu__toggle" type="button" id="mr-qm-dark" aria-pressed="${String(darkOn)}">
          <span class="mr-qmenu__toggle-left"><span>🌙</span><span>Dark Mode</span></span>
          <span class="mr-qmenu__switch" aria-hidden="true"></span>
        </button>
        <button class="mr-qmenu__toggle" type="button" id="mr-qm-wake" aria-pressed="${String(wakeLockDesired)}">
          <span class="mr-qmenu__toggle-left"><span>☀️</span><span>Keep Screen Awake</span></span>
          <span class="mr-qmenu__switch" aria-hidden="true"></span>
        </button>
        ${
          hasFlowCard
            ? `<button class="mr-qmenu__toggle" type="button" id="mr-qm-large" aria-pressed="${String(largeOn)}">
                <span class="mr-qmenu__toggle-left"><span>🔎</span><span>Large Recipe Text</span></span>
                <span class="mr-qmenu__switch" aria-hidden="true"></span>
              </button>`
            : ""
        }
        ${
          voiceSupported
            ? `<button class="mr-qmenu__toggle" type="button" id="mr-qm-voice" aria-pressed="false">
                <span class="mr-qmenu__toggle-left"><span>🎙️</span><span>Voice ("Hey Kitchen")</span></span>
                <span class="mr-qmenu__switch" aria-hidden="true"></span>
              </button>
              <p class="mr-qmenu__voice-hint" id="mr-qm-voice-hint" hidden>
                Say <strong>"Hey Kitchen"</strong> + <em>"set timer 10 min"</em>, <em>"next step"</em>, <em>"dark mode"</em>, <em>"keep awake"</em>, or <em>"calories"</em>.
              </p>`
            : ""
        }
      </div>

      <div class="mr-qmenu__section">
        <span class="mr-qmenu__section-label">Jump To</span>
        <div class="mr-qmenu__jumps">
          <button class="mr-qmenu__jump-btn" type="button" id="mr-qm-jump-recipe" ${hasFlowCard ? "" : "hidden"}>📋 Flow Table</button>
          <button class="mr-qmenu__jump-btn" type="button" id="mr-qm-jump-cal" ${hasNutrition ? "" : "hidden"}>🔥 Calories</button>
          <button class="mr-qmenu__jump-btn" type="button" id="mr-qm-jump-trad" ${hasTraditional ? "" : "hidden"}>📄 Traditional</button>
          <button class="mr-qmenu__jump-btn" type="button" id="mr-qm-jump-top">↑ Top</button>
          ${
            hasFlowCard
              ? `<button class="mr-qmenu__jump-btn" type="button" id="mr-qm-print">🖨️ Print Card</button>`
              : ""
          }
        </div>
      </div>

      ${
        isRecipePage
          ? `
      <div class="mr-qmenu__section">
        <span class="mr-qmenu__section-label">Kitchen Timer</span>
        <div class="mr-qmenu__timer-box">
          <div class="mr-qmenu__timer-top">
            <span class="mr-qmenu__timer-readout" id="mr-qm-timer-readout">00:00</span>
            <div class="mr-qmenu__timer-ctrls">
              <button class="mr-qmenu__mini-btn mr-qmenu__mini-btn--primary" type="button" id="mr-qm-timer-toggle">Start</button>
              <button class="mr-qmenu__mini-btn" type="button" id="mr-qm-timer-reset">Reset</button>
            </div>
          </div>
          <div class="mr-qmenu__timer-presets">
            <button class="mr-qmenu__mini-btn" type="button" data-qm-add-min="1">+1m</button>
            <button class="mr-qmenu__mini-btn" type="button" data-qm-add-min="5">+5m</button>
            <button class="mr-qmenu__mini-btn" type="button" data-qm-add-min="10">+10m</button>
            <button class="mr-qmenu__mini-btn" type="button" data-qm-add-min="15">+15m</button>
          </div>
        </div>
      </div>`
          : ""
      }
    </div>

    <div class="mr-qmenu__fab-row">
      <button class="mr-qmenu__timer-pill" type="button" id="mr-qm-timer-pill" hidden title="Open kitchen timer">
        ⏱ <span id="mr-qm-timer-pill-text">00:00</span>
      </button>
      <button
        class="mr-qmenu__fab"
        type="button"
        id="mr-qmenu-fab"
        aria-expanded="false"
        aria-controls="mr-qmenu-panel"
        title="Recipe display & kitchen options"
      >
        <span class="mr-qmenu__voice-dot" id="mr-qm-voice-dot" hidden aria-hidden="true"></span>
        <span class="mr-qmenu__wake-dot" id="mr-qm-wake-dot" ${wakeLockDesired ? "" : "hidden"} aria-hidden="true"></span>
        <span>${isRecipePage ? "🍳 Tools" : "⚙️ Options"}</span>
      </button>
    </div>
  `;

  document.body.appendChild(wrap);

  const fab = wrap.querySelector<HTMLButtonElement>("#mr-qmenu-fab");
  const panel = wrap.querySelector<HTMLElement>("#mr-qmenu-panel");
  const closeBtn = wrap.querySelector<HTMLButtonElement>("#mr-qmenu-close");
  const darkBtn = wrap.querySelector<HTMLButtonElement>("#mr-qm-dark");
  const wakeBtn = wrap.querySelector<HTMLButtonElement>("#mr-qm-wake");
  const wakeDot = wrap.querySelector<HTMLElement>("#mr-qm-wake-dot");
  const largeBtn = wrap.querySelector<HTMLButtonElement>("#mr-qm-large");
  const voiceBtn = wrap.querySelector<HTMLButtonElement>("#mr-qm-voice");
  const voiceHint = wrap.querySelector<HTMLElement>("#mr-qm-voice-hint");
  const voiceDot = wrap.querySelector<HTMLElement>("#mr-qm-voice-dot");

  const setOpen = (open: boolean): void => {
    if (!panel || !fab) return;
    panel.hidden = !open;
    fab.setAttribute("aria-expanded", String(open));
  };

  fab?.addEventListener("click", () => {
    const next = fab.getAttribute("aria-expanded") !== "true";
    setOpen(next);
  });

  closeBtn?.addEventListener("click", () => setOpen(false));

  document.addEventListener("click", (e: MouseEvent) => {
    if (!panel || panel.hidden) return;
    const target = e.target as Node | null;
    if (target && !wrap.contains(target)) {
      setOpen(false);
    }
  });

  document.addEventListener("keydown", (e: KeyboardEvent) => {
    if (e.key === "Escape" && panel && !panel.hidden) {
      setOpen(false);
      fab?.focus();
    }
  });

  // 1. Dark Mode toggle
  darkBtn?.addEventListener("click", () => {
    const next = !isDarkMode();
    setDarkMode(next);
    darkBtn.setAttribute("aria-pressed", String(next));
    showToast(next ? "Dark mode enabled." : "Light mode enabled.");
  });

  // 2. Keep Screen Awake toggle (Screen Wake Lock API for iPad / iPhone / Desktop)
  const syncWakeUi = (on: boolean): void => {
    wakeBtn?.setAttribute("aria-pressed", String(on));
    if (wakeDot) wakeDot.hidden = !on;
  };

  // Restore saved Keep Awake preference across sessions
  if (wakeLockDesired) {
    syncWakeUi(true);
    void acquireWakeLock().then((ok) => {
      if (!ok && wakeLockDesired) {
        // Some browsers require a user gesture before granting Wake Lock; acquire on first tap
        const retryOnGesture = (): void => {
          if (wakeLockDesired) {
            void acquireWakeLock();
          }
        };
        document.addEventListener("pointerdown", retryOnGesture, { once: true });
        document.addEventListener("keydown", retryOnGesture, { once: true });
      }
    });
  }

  wakeBtn?.addEventListener("click", async () => {
    if (!wakeLockDesired) {
      if (!("wakeLock" in navigator) || !navigator.wakeLock) {
        syncWakeUi(false);
        updateUserPrefs({ keepAwake: false });
        showToast(
          "Keep Awake isn't supported in this browser — check your device Auto-Lock settings.",
        );
        return;
      }
      const ok = await acquireWakeLock();
      wakeLockDesired = ok;
      updateUserPrefs({ keepAwake: ok });
      syncWakeUi(ok);
      showToast(
        ok
          ? "Keep Awake is ON — screen won't dim or lock while this recipe is open."
          : "Could not activate Keep Awake. Try tapping again while the tab is active.",
      );
    } else {
      wakeLockDesired = false;
      updateUserPrefs({ keepAwake: false });
      await releaseWakeLock();
      syncWakeUi(false);
      showToast("Keep Awake turned off.");
    }
  });

  if (!wakeVisibilityBound) {
    wakeVisibilityBound = true;
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && wakeLockDesired) {
        void acquireWakeLock();
      }
    });
    window.addEventListener("pagehide", () => {
      void releaseWakeLock();
    });
  }

  // 3. Large Recipe Text toggle
  largeBtn?.addEventListener("click", () => {
    const next = !isLargeText();
    setLargeText(next);
    largeBtn.setAttribute("aria-pressed", String(next));
    showToast(next ? "Larger recipe text enabled." : "Standard recipe text restored.");
  });

  // 4. Jump Links & Print
  wrap.querySelector("#mr-qm-jump-recipe")?.addEventListener("click", () => {
    setOpen(false);
    const target = document.querySelector<HTMLElement>("[data-flow-card]");
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  wrap.querySelector("#mr-qm-jump-cal")?.addEventListener("click", () => {
    setOpen(false);
    const target = document.getElementById("recipe-nutrition-root");
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  wrap.querySelector("#mr-qm-jump-trad")?.addEventListener("click", () => {
    setOpen(false);
    const tradTab = document.getElementById("tab-traditional") as HTMLButtonElement | null;
    if (tradTab) {
      tradTab.click();
      tradTab.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });

  wrap.querySelector("#mr-qm-jump-top")?.addEventListener("click", () => {
    setOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  wrap.querySelector("#mr-qm-print")?.addEventListener("click", () => {
    setOpen(false);
    window.print();
  });

  // 5. Built-in Kitchen Timer (recipe pages)
  const timerReadout = wrap.querySelector<HTMLElement>("#mr-qm-timer-readout");
  const timerToggleBtn = wrap.querySelector<HTMLButtonElement>("#mr-qm-timer-toggle");
  const timerResetBtn = wrap.querySelector<HTMLButtonElement>("#mr-qm-timer-reset");
  const timerPill = wrap.querySelector<HTMLButtonElement>("#mr-qm-timer-pill");
  const timerPillText = wrap.querySelector<HTMLElement>("#mr-qm-timer-pill-text");

  let timerApi: {
    setSeconds: (sec: number) => void;
    addSeconds: (sec: number) => void;
    pause: () => void;
    resume: () => void;
    reset: () => void;
  } | null = null;

  if (timerReadout && timerToggleBtn && timerResetBtn && timerPill && timerPillText) {
    let remainingSec = 0;
    let running = false;
    let timerDone = false;
    let intervalId: number | null = null;

    const paintTimer = (): void => {
      const formatted = formatTimerSeconds(remainingSec);
      timerReadout.textContent = formatted;
      timerPillText.textContent = timerDone ? "Done!" : formatted;
      timerPill.hidden = remainingSec <= 0 && !timerDone;
      timerPill.classList.toggle("is-done", timerDone);
      timerToggleBtn.textContent = running ? "Pause" : "Start";
    };

    const stopInterval = (): void => {
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
      running = false;
    };

    const startTimer = (): void => {
      if (remainingSec <= 0) {
        remainingSec = 5 * 60;
      }
      timerDone = false;
      if (running) return;
      running = true;
      paintTimer();
      intervalId = window.setInterval(() => {
        remainingSec = Math.max(0, remainingSec - 1);
        if (remainingSec <= 0) {
          stopInterval();
          timerDone = true;
          playTimerChime();
          showToast("⏰ Kitchen timer is done!");
        }
        paintTimer();
      }, 1000);
    };

    timerApi = {
      setSeconds: (sec: number) => {
        stopInterval();
        remainingSec = Math.max(1, Math.min(24 * 3600, Math.round(sec)));
        timerDone = false;
        startTimer();
      },
      addSeconds: (sec: number) => {
        timerDone = false;
        remainingSec = Math.min(24 * 3600, remainingSec + Math.max(1, Math.round(sec)));
        paintTimer();
        if (!running) startTimer();
      },
      pause: () => {
        stopInterval();
        paintTimer();
      },
      resume: () => {
        startTimer();
      },
      reset: () => {
        stopInterval();
        remainingSec = 0;
        timerDone = false;
        paintTimer();
      },
    };

    timerToggleBtn.addEventListener("click", () => {
      if (running) {
        timerApi?.pause();
      } else {
        timerApi?.resume();
      }
    });

    timerResetBtn.addEventListener("click", () => {
      timerApi?.reset();
    });

    timerPill.addEventListener("click", () => {
      if (timerDone) {
        timerDone = false;
        paintTimer();
      }
      setOpen(true);
    });

    wrap.querySelectorAll<HTMLButtonElement>("[data-qm-add-min]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mins = Number(btn.dataset.qmAddMin ?? "0");
        if (mins > 0) {
          timerApi?.addSeconds(mins * 60);
        }
      });
    });
  }

  // 6. Wake-Word Voice Activation ("Hey Kitchen ...")
  const setWakeState = async (wantOn: boolean): Promise<void> => {
    if (wantOn === wakeLockDesired) return;
    if (wantOn) {
      if (!("wakeLock" in navigator) || !navigator.wakeLock) {
        syncWakeUi(false);
        updateUserPrefs({ keepAwake: false });
        showToast("Keep Awake isn't supported in this browser.");
        return;
      }
      const ok = await acquireWakeLock();
      wakeLockDesired = ok;
      updateUserPrefs({ keepAwake: ok });
      syncWakeUi(ok);
      showToast(ok ? "🎙️ Keep Awake turned ON." : "Could not activate Keep Awake.");
    } else {
      wakeLockDesired = false;
      updateUserPrefs({ keepAwake: false });
      await releaseWakeLock();
      syncWakeUi(false);
      showToast("🎙️ Keep Awake turned off.");
    }
  };

  const executeVoiceCommand = (cmd: VoiceCommand): void => {
    playVoiceWakeChime();
    switch (cmd.type) {
      case "timer_set":
        if (timerApi) {
          timerApi.setSeconds(cmd.seconds);
          showToast(`🎙️ Timer set for ${formatTimerSeconds(cmd.seconds)}.`);
        } else {
          showToast("Open a recipe page to use the kitchen timer.");
        }
        break;
      case "timer_add":
        if (timerApi) {
          timerApi.addSeconds(cmd.seconds);
          showToast(`🎙️ Added ${formatTimerSeconds(cmd.seconds)} to timer.`);
        }
        break;
      case "timer_pause":
        timerApi?.pause();
        showToast("🎙️ Timer paused.");
        break;
      case "timer_resume":
        timerApi?.resume();
        showToast("🎙️ Timer resumed.");
        break;
      case "timer_reset":
        timerApi?.reset();
        showToast("🎙️ Timer cleared.");
        break;
      case "dark_mode": {
        const next = cmd.enabled ?? !isDarkMode();
        setDarkMode(next);
        darkBtn?.setAttribute("aria-pressed", String(next));
        showToast(next ? "🎙️ Dark mode enabled." : "🎙️ Light mode enabled.");
        break;
      }
      case "keep_awake": {
        const next = cmd.enabled ?? !wakeLockDesired;
        void setWakeState(next);
        break;
      }
      case "large_text": {
        const next = cmd.enabled ?? !isLargeText();
        setLargeText(next);
        largeBtn?.setAttribute("aria-pressed", String(next));
        showToast(next ? "🎙️ Large recipe text enabled." : "🎙️ Standard recipe text restored.");
        break;
      }
      case "jump_recipe": {
        const target = document.querySelector<HTMLElement>("[data-flow-card]");
        target?.scrollIntoView({ behavior: "smooth", block: "start" });
        showToast("🎙️ Jumping to flow table.");
        break;
      }
      case "jump_calories": {
        const target = document.getElementById("recipe-nutrition-root");
        target?.scrollIntoView({ behavior: "smooth", block: "start" });
        showToast("🎙️ Jumping to calories & macros.");
        break;
      }
      case "jump_traditional": {
        const tradTab = document.getElementById("tab-traditional") as HTMLButtonElement | null;
        if (tradTab) {
          tradTab.click();
          tradTab.scrollIntoView({ behavior: "smooth", block: "start" });
          showToast("🎙️ Opened Traditional Recipe.");
        } else {
          showToast("No Traditional Recipe fallback saved for this dish.");
        }
        break;
      }
      case "jump_top":
        window.scrollTo({ top: 0, behavior: "smooth" });
        showToast("🎙️ Back to top.");
        break;
      case "scroll":
        window.scrollBy({
          top: cmd.direction === "down" ? Math.round(window.innerHeight * 0.65) : -Math.round(window.innerHeight * 0.65),
          behavior: "smooth",
        });
        break;
      case "step_next": {
        const openBtn = document.querySelector<HTMLButtonElement>(
          '[data-flow-col-toggle][aria-expanded="true"]',
        );
        if (openBtn) {
          openBtn.click();
          showToast("🎙️ Completed current step column.");
        }
        break;
      }
      case "step_prev": {
        const allBtns = Array.from(
          document.querySelectorAll<HTMLButtonElement>("[data-flow-col-toggle]"),
        );
        const firstOpenIdx = allBtns.findIndex((b) => b.getAttribute("aria-expanded") === "true");
        const targetIdx = firstOpenIdx > 0 ? firstOpenIdx - 1 : allBtns.length - 1;
        const targetBtn = allBtns[targetIdx];
        if (targetBtn && targetBtn.getAttribute("aria-expanded") === "false") {
          targetBtn.click();
          showToast(`🎙️ Reopened Step ${targetIdx + 1}.`);
        }
        break;
      }
      case "step_reset": {
        const resetBtn = document.querySelector<HTMLButtonElement>("[data-flow-colreset]");
        resetBtn?.click();
        showToast("🎙️ Reset flow-table steps.");
        break;
      }
      case "print":
        setOpen(false);
        window.print();
        break;
      case "voice_off":
        updateUserPrefs({ voiceControl: false });
        activeVoiceController?.stop();
        showToast("🎙️ Voice control turned off.");
        break;
      case "help":
        showToast(
          'Say "Hey Kitchen" + "set timer 10 min", "next step", "dark mode", "keep awake", or "calories".',
        );
        break;
    }
  };

  if (voiceBtn) {
    const controller = new KitchenVoiceController({
      onWake: () => {
        playVoiceWakeChime();
        showToast('🎙️ Listening… say a command (e.g. "set timer 5 min", "next step", "dark mode").');
      },
      onCommand: (cmd) => {
        executeVoiceCommand(cmd);
      },
      onStateChange: (state) => {
        const on = state !== "off";
        voiceBtn.setAttribute("aria-pressed", String(on));
        if (voiceHint) voiceHint.hidden = !on;
        if (voiceDot) {
          voiceDot.hidden = !on;
          voiceDot.classList.toggle("is-awake", state === "awake");
        }
      },
      onError: (msg) => {
        showToast(msg);
      },
    });
    activeVoiceController = controller;

    voiceBtn.addEventListener("click", async () => {
      if (controller.isActive()) {
        updateUserPrefs({ voiceControl: false });
        controller.stop();
        showToast("Voice control turned off.");
      } else {
        voiceBtn.disabled = true;
        const started = await controller.start();
        voiceBtn.disabled = false;
        updateUserPrefs({ voiceControl: started });
        if (started) {
          showToast('🎙️ Voice control ON — say "Hey Kitchen" followed by a command.');
        }
      }
    });

    // Restore saved Voice Control preference across sessions
    const savedPrefs = loadUserPrefs();
    if (savedPrefs.voiceControl) {
      const resumeVoice = async (): Promise<void> => {
        if (controller.isActive()) return;
        const ok = await controller.start();
        if (!ok) {
          updateUserPrefs({ voiceControl: false });
        }
      };
      // Try starting immediately; if browser requires a user gesture, resume on first tap
      void controller.start().then((ok) => {
        if (!ok && loadUserPrefs().voiceControl) {
          voiceBtn.setAttribute("aria-pressed", "true");
          if (voiceHint) voiceHint.hidden = false;
          const resumeOnGesture = (): void => {
            if (loadUserPrefs().voiceControl) {
              void resumeVoice();
            }
          };
          document.addEventListener("pointerdown", resumeOnGesture, { once: true });
          document.addEventListener("keydown", resumeOnGesture, { once: true });
        }
      });
    }
  }
}
