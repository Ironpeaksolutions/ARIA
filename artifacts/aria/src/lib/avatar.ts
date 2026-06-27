import novaUrl from "@/assets/avatars/nova.png";
import atlasUrl from "@/assets/avatars/atlas.png";
import echoUrl from "@/assets/avatars/echo.png";
import lunaUrl from "@/assets/avatars/luna.png";
import kaiUrl from "@/assets/avatars/kai.png";
import orionUrl from "@/assets/avatars/orion.png";

export interface AvatarConfig {
  faceId: string;
}

export interface AvatarFace {
  id: string;
  label: string;
  url: string;
  /** CSS object-position for cropping the photo (defaults to center). */
  objectPosition?: string;
}

export const AVATAR_FACES: AvatarFace[] = [
  { id: "nova", label: "Nova", url: novaUrl },
  { id: "atlas", label: "Atlas", url: atlasUrl },
  { id: "echo", label: "Echo", url: echoUrl },
  { id: "luna", label: "Luna", url: lunaUrl },
  { id: "kai", label: "Kai", url: kaiUrl },
  { id: "orion", label: "Orion", url: orionUrl },
];

const FACE_BY_ID = new Map(AVATAR_FACES.map((f) => [f.id, f]));

export const DEFAULT_AVATAR_CONFIG: AvatarConfig = {
  faceId: "nova",
};

// Bumped to v3 so the default face applies immediately over any previously
// saved selection (including the removed selfie); the designer writes here.
const STORAGE_KEY = "aria-avatar-config-v3";

export function getFace(config: AvatarConfig): AvatarFace {
  return FACE_BY_ID.get(config.faceId) ?? AVATAR_FACES[0];
}

export function getFaceUrl(config: AvatarConfig): string {
  return getFace(config).url;
}

export function loadAvatarConfig(): AvatarConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_AVATAR_CONFIG;
    const parsed = JSON.parse(raw) as Partial<AvatarConfig>;
    // Migrate legacy DiceBear configs ({style, seed, backgroundColor}) — those
    // have no valid faceId, so fall back to the default realistic face.
    if (typeof parsed.faceId === "string" && FACE_BY_ID.has(parsed.faceId)) {
      return { faceId: parsed.faceId };
    }
    return DEFAULT_AVATAR_CONFIG;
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
