import { createAvatar } from "@dicebear/core";
import {
  avataaars,
  lorelei,
  micah,
  adventurer,
  openPeeps,
  personas,
  notionists,
  bigSmile,
} from "@dicebear/collection";

export interface AvatarConfig {
  style: string;
  seed: string;
  backgroundColor: string; // hex without '#', or "transparent"
}

interface StyleEntry {
  label: string;
  // DiceBear style modules have divergent option generics; `any` keeps the
  // registry ergonomic without weakening the public AvatarConfig contract.
  style: any;
}

export const AVATAR_STYLES: Record<string, StyleEntry> = {
  avataaars: { label: "Classic", style: avataaars },
  lorelei: { label: "Lorelei", style: lorelei },
  micah: { label: "Micah", style: micah },
  adventurer: { label: "Adventurer", style: adventurer },
  openPeeps: { label: "Sketch", style: openPeeps },
  personas: { label: "Persona", style: personas },
  notionists: { label: "Minimal", style: notionists },
  bigSmile: { label: "Big Smile", style: bigSmile },
};

export const AVATAR_BACKGROUNDS: { label: string; value: string }[] = [
  { label: "None", value: "transparent" },
  { label: "Cyan", value: "0a3a44" },
  { label: "Teal", value: "134e4a" },
  { label: "Slate", value: "1e293b" },
  { label: "Indigo", value: "312e81" },
  { label: "Plum", value: "4a1d4f" },
];

export const DEFAULT_AVATAR_CONFIG: AvatarConfig = {
  style: "avataaars",
  seed: "Aria",
  backgroundColor: "0a3a44",
};

const STORAGE_KEY = "aria-avatar-config";

const VALID_BACKGROUNDS = new Set(AVATAR_BACKGROUNDS.map((b) => b.value));

export function buildAvatarSvg(config: AvatarConfig): string {
  try {
    const entry = AVATAR_STYLES[config.style] ?? AVATAR_STYLES.avataaars;
    const options: Record<string, unknown> = { seed: config.seed || "Aria" };
    if (config.backgroundColor && config.backgroundColor !== "transparent") {
      options.backgroundColor = [config.backgroundColor];
    }
    return createAvatar(entry.style, options).toString();
  } catch {
    // Harden against any future library/API regression — fall back to a
    // guaranteed-valid default rather than crashing the render tree.
    return createAvatar(AVATAR_STYLES.avataaars.style, { seed: "Aria" }).toString();
  }
}

export function loadAvatarConfig(): AvatarConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_AVATAR_CONFIG;
    const parsed = JSON.parse(raw) as Partial<AvatarConfig>;
    return {
      style: parsed.style && AVATAR_STYLES[parsed.style] ? parsed.style : DEFAULT_AVATAR_CONFIG.style,
      seed: typeof parsed.seed === "string" && parsed.seed.length > 0 ? parsed.seed : DEFAULT_AVATAR_CONFIG.seed,
      backgroundColor:
        typeof parsed.backgroundColor === "string" && VALID_BACKGROUNDS.has(parsed.backgroundColor)
          ? parsed.backgroundColor
          : DEFAULT_AVATAR_CONFIG.backgroundColor,
    };
  } catch {
    return DEFAULT_AVATAR_CONFIG;
  }
}

export function saveAvatarConfig(config: AvatarConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // localStorage may be unavailable (private mode) — fail silently.
  }
}

export function randomSeed(): string {
  return Math.random().toString(36).slice(2, 10);
}
