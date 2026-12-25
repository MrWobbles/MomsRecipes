export type VoiceCommand =
  | { readonly type: "timer_set"; readonly seconds: number }
  | { readonly type: "timer_add"; readonly seconds: number }
  | { readonly type: "timer_pause" }
  | { readonly type: "timer_resume" }
  | { readonly type: "timer_reset" }
  | { readonly type: "dark_mode"; readonly enabled?: boolean }
  | { readonly type: "keep_awake"; readonly enabled?: boolean }
  | { readonly type: "large_text"; readonly enabled?: boolean }
  | { readonly type: "jump_recipe" }
  | { readonly type: "jump_calories" }
  | { readonly type: "jump_traditional" }
  | { readonly type: "jump_top" }
  | { readonly type: "scroll"; readonly direction: "up" | "down" }
  | { readonly type: "step_next" }
  | { readonly type: "step_prev" }
  | { readonly type: "step_reset" }
  | { readonly type: "print" }
  | { readonly type: "voice_off" }
  | { readonly type: "help" };

interface SpeechRecognitionAlternativeLike {
  readonly transcript: string;
}

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechRecognitionAlternativeLike | undefined;
}

interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: {
    readonly length: number;
    [index: number]: SpeechRecognitionResultLike | undefined;
  };
}

interface SpeechRecognitionErrorEventLike {
  readonly error: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function isVoiceRecognitionSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

const NUMBER_WORDS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
  twentyfive: 25,
  thirty: 30,
  forty: 40,
  fortyfive: 45,
  fifty: 50,
  sixty: 60,
  ninety: 90,
};

function replaceSpokenNumbers(text: string): string {
  // Handle compound numbers like "twenty five" -> "25", "thirty five" -> "35"
  let normalized = text
    .toLowerCase()
    .replace(/\b(twenty|thirty|forty|fifty)\s+(one|two|three|four|five|six|seven|eight|nine)\b/g, (_, tens: string, ones: string) => {
      const t = NUMBER_WORDS[tens] ?? 0;
      const o = NUMBER_WORDS[ones] ?? 0;
      return String(t + o);
    })
    .replace(/\bhalf\s+an?\s+hour\b/g, "30 minutes")
    .replace(/\bquarter\s+hour\b/g, "15 minutes");

  normalized = normalized.replace(
    /\b(a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|ninety)\b/g,
    (word) => {
      const val = NUMBER_WORDS[word];
      return val !== undefined ? String(val) : word;
    },
  );
  return normalized;
}

function parseDurationSeconds(rawText: string): number {
  const text = replaceSpokenNumbers(rawText);
  let totalSec = 0;

  const hrMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?)\b/);
  if (hrMatch?.[1]) {
    totalSec += Math.round(Number(hrMatch[1]) * 3600);
  }
  const minMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:minutes?|mins?|m)\b/);
  if (minMatch?.[1]) {
    totalSec += Math.round(Number(minMatch[1]) * 60);
  }
  const secMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:seconds?|secs?|s)\b/);
  if (secMatch?.[1]) {
    totalSec += Math.round(Number(secMatch[1]));
  }

  // Fallback: "set timer 10" -> 10 minutes
  if (totalSec === 0) {
    const bareNum = text.match(/\b(\d+)\b/);
    if (bareNum?.[1]) {
      totalSec = Math.round(Number(bareNum[1]) * 60);
    }
  }
  return totalSec;
}

const WAKE_WORD_REGEX =
  /\b(?:hey\s+kitchen|ok(?:ay)?\s+kitchen|hey\s+chef|ok(?:ay)?\s+chef|hey\s+mom|kitchen)\b[,:\s]*/i;

export function extractAfterWakeWord(transcript: string): {
  readonly woke: boolean;
  readonly remainder: string;
} {
  const match = WAKE_WORD_REGEX.exec(transcript);
  if (!match) {
    return { woke: false, remainder: "" };
  }
  const remainder = transcript.slice(match.index + match[0].length).trim();
  return { woke: true, remainder };
}

export function parseKitchenVoiceCommand(rawPhrase: string): VoiceCommand | null {
  const phrase = rawPhrase.trim().toLowerCase();
  if (!phrase) return null;

  // Voice off
  if (/\b(stop\s+listening|voice\s+off|turn\s+off\s+voice|disable\s+voice|mute)\b/.test(phrase)) {
    return { type: "voice_off" };
  }

  // Help
  if (/\b(help|what\s+can\s+you\s+do|commands)\b/.test(phrase)) {
    return { type: "help" };
  }

  // Timer commands
  if (/\b(reset|clear|cancel)\b.*\btimer\b|\btimer\b.*\b(reset|clear|cancel)\b/.test(phrase)) {
    return { type: "timer_reset" };
  }
  if (/\b(pause|stop)\b.*\btimer\b|\btimer\b.*\b(pause|stop)\b/.test(phrase)) {
    return { type: "timer_pause" };
  }
  if (/\b(resume|continue|start)\b.*\btimer\b|\btimer\b.*\b(resume|start)\b/.test(phrase) && !/\d|minute|second|hour/.test(phrase)) {
    return { type: "timer_resume" };
  }
  if (/\badd\b/.test(phrase) && /\b(minute|min|second|sec|hour|hr|timer)\b/.test(phrase)) {
    const seconds = parseDurationSeconds(phrase);
    if (seconds > 0) return { type: "timer_add", seconds };
  }
  if (/\b(timer|remind|countdown)\b/.test(phrase)) {
    const seconds = parseDurationSeconds(phrase);
    if (seconds > 0) return { type: "timer_set", seconds };
  }

  // Dark / Light mode
  if (/\b(light\s+mode|bright\s+mode|dark\s+mode\s+off|turn\s+off\s+dark)\b/.test(phrase)) {
    return { type: "dark_mode", enabled: false };
  }
  if (/\b(dark\s+mode|night\s+mode)\b/.test(phrase)) {
    return {
      type: "dark_mode",
      enabled: /\boff\b/.test(phrase) ? false : /\bon\b/.test(phrase) ? true : undefined,
    };
  }

  // Keep Awake
  if (/\b(keep\s+(?:screen\s+)?awake|stay\s+awake|wake\s+lock|don'?t\s+sleep|allow\s+sleep)\b/.test(phrase)) {
    if (/\b(off|disable|stop|allow\s+sleep)\b/.test(phrase)) {
      return { type: "keep_awake", enabled: false };
    }
    if (/\b(on|enable)\b/.test(phrase)) {
      return { type: "keep_awake", enabled: true };
    }
    return { type: "keep_awake" };
  }

  // Large Text
  if (/\b(smaller\s+text|normal\s+text|standard\s+text|large\s+text\s+off)\b/.test(phrase)) {
    return { type: "large_text", enabled: false };
  }
  if (/\b(large\s+text|bigger\s+text|increase\s+text|big\s+text)\b/.test(phrase)) {
    return { type: "large_text", enabled: true };
  }

  // Jump links & scrolling
  if (/\b(calories|nutrition|macros)\b/.test(phrase)) {
    return { type: "jump_calories" };
  }
  if (/\b(traditional|original)\b/.test(phrase)) {
    return { type: "jump_traditional" };
  }
  if (/\b(flow\s+table|jump\s+to\s+recipe|go\s+to\s+recipe|ingredients|recipe\s+card)\b/.test(phrase)) {
    return { type: "jump_recipe" };
  }
  if (/\b(back\s+to\s+top|go\s+to\s+top|top\s+of\s+page)\b/.test(phrase)) {
    return { type: "jump_top" };
  }
  if (/\bscroll\s+down\b/.test(phrase)) {
    return { type: "scroll", direction: "down" };
  }
  if (/\bscroll\s+up\b/.test(phrase)) {
    return { type: "scroll", direction: "up" };
  }

  // Hands-free flow-table step progression
  if (/\b(next\s+step|complete\s+step|finish\s+step|done\s+with\s+step|collapse\s+step)\b/.test(phrase)) {
    return { type: "step_next" };
  }
  if (/\b(previous\s+step|last\s+step|back\s+a\s+step|go\s+back)\b/.test(phrase)) {
    return { type: "step_prev" };
  }
  if (/\b(reset\s+steps|expand\s+all|show\s+all\s+steps)\b/.test(phrase)) {
    return { type: "step_reset" };
  }

  // Print
  if (/\bprint\b/.test(phrase)) {
    return { type: "print" };
  }

  return null;
}

export interface KitchenVoiceCallbacks {
  readonly onWake: () => void;
  readonly onCommand: (cmd: VoiceCommand, rawPhrase: string) => void;
  readonly onStateChange: (state: "off" | "listening" | "awake") => void;
  readonly onError: (message: string) => void;
}

export class KitchenVoiceController {
  private recognition: SpeechRecognitionLike | null = null;
  private active = false;
  private awakeUntil = 0;
  private awakeTimeoutId: number | null = null;
  private lastCommandFingerprint = "";
  private lastCommandAt = 0;
  private readonly callbacks: KitchenVoiceCallbacks;

  constructor(callbacks: KitchenVoiceCallbacks) {
    this.callbacks = callbacks;
  }

  public isActive(): boolean {
    return this.active;
  }

  public async start(): Promise<boolean> {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      this.callbacks.onError(
        "Voice control isn't supported in this browser. Try Safari on iPad/iPhone or Chrome.",
      );
      return false;
    }

    // Explicitly trigger the browser's native microphone permission prompt first
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
      } catch (err) {
        const name = err instanceof Error ? err.name : "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          this.callbacks.onError(
            "Microphone permission was denied. Please allow microphone access when prompted or in your browser's site settings.",
          );
        } else if (name === "NotFoundError") {
          this.callbacks.onError("No microphone was detected on this device.");
        } else {
          this.callbacks.onError(
            "Could not access the microphone. Check your browser's microphone settings and try again.",
          );
        }
        return false;
      }
    }

    this.stop();
    this.active = true;
    this.startRecognitionInstance(Ctor);
    this.callbacks.onStateChange("listening");
    return true;
  }

  public stop(): void {
    this.active = false;
    this.clearAwakeWindow();
    if (this.recognition) {
      const rec = this.recognition;
      this.recognition = null;
      rec.onend = null;
      rec.onerror = null;
      rec.onresult = null;
      try {
        rec.stop();
      } catch {
        // Ignore stop errors
      }
    }
    this.callbacks.onStateChange("off");
  }

  private clearAwakeWindow(): void {
    this.awakeUntil = 0;
    if (this.awakeTimeoutId !== null) {
      window.clearTimeout(this.awakeTimeoutId);
      this.awakeTimeoutId = null;
    }
  }

  private armAwakeWindow(): void {
    this.clearAwakeWindow();
    this.awakeUntil = Date.now() + 8500;
    this.callbacks.onStateChange("awake");
    this.callbacks.onWake();
    this.awakeTimeoutId = window.setTimeout(() => {
      this.awakeUntil = 0;
      this.awakeTimeoutId = null;
      if (this.active) {
        this.callbacks.onStateChange("listening");
      }
    }, 8500);
  }

  private startRecognitionInstance(Ctor: SpeechRecognitionCtor): void {
    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "en-US";

    rec.onresult = (ev: SpeechRecognitionEventLike) => {
      if (!this.active) return;

      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        if (!res) continue;
        const transcript = (res[0]?.transcript ?? "").trim();
        if (!transcript) continue;

        const { woke, remainder } = extractAfterWakeWord(transcript);

        // Case 1: Wake word + command in one breath (wait for final result for accuracy)
        if (woke && remainder.length > 0 && res.isFinal) {
          const cmd = parseKitchenVoiceCommand(remainder);
          if (cmd) {
            this.dispatchCommand(cmd, remainder);
            this.clearAwakeWindow();
            if (this.active) this.callbacks.onStateChange("listening");
          } else {
            this.armAwakeWindow();
          }
          return;
        }

        // Case 2: Wake word spoken alone -> open 8.5s active command window
        if (woke && remainder.length === 0 && res.isFinal) {
          this.armAwakeWindow();
          return;
        }

        // Case 3: Already inside active awake window -> parse spoken command directly
        if (Date.now() <= this.awakeUntil && res.isFinal) {
          const cmd = parseKitchenVoiceCommand(transcript);
          if (cmd) {
            this.dispatchCommand(cmd, transcript);
            this.clearAwakeWindow();
            if (this.active) this.callbacks.onStateChange("listening");
            return;
          }
        }
      }
    };

    rec.onerror = (ev: SpeechRecognitionErrorEventLike) => {
      if (!this.active) return;
      if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
        this.stop();
        this.callbacks.onError(
          "Microphone permission was blocked. Allow microphone access in your browser settings to use Voice Control.",
        );
      } else if (ev.error === "audio-capture") {
        this.stop();
        this.callbacks.onError("No microphone was detected on this device.");
      }
      // Ignore transient "no-speech" / "aborted" / "network" errors — onend will auto-restart cleanly
    };

    rec.onend = () => {
      if (!this.active) return;
      if (document.visibilityState === "hidden") return;
      // Auto-restart continuous listening after browser silence timeout
      window.setTimeout(() => {
        if (!this.active || document.visibilityState === "hidden") return;
        const NextCtor = getSpeechRecognitionCtor();
        if (NextCtor) {
          try {
            this.startRecognitionInstance(NextCtor);
          } catch {
            // Ignore restart race
          }
        }
      }, 250);
    };

    this.recognition = rec;
    try {
      rec.start();
    } catch {
      // Ignore already-started race
    }
  }

  private dispatchCommand(cmd: VoiceCommand, rawPhrase: string): void {
    const fingerprint = `${cmd.type}:${JSON.stringify(cmd)}`;
    const now = Date.now();
    if (fingerprint === this.lastCommandFingerprint && now - this.lastCommandAt < 1200) {
      return;
    }
    this.lastCommandFingerprint = fingerprint;
    this.lastCommandAt = now;
    this.callbacks.onCommand(cmd, rawPhrase);
  }
}
