import novaUrl from "@/assets/avatars/nova.png";
import atlasUrl from "@/assets/avatars/atlas.png";
import echoUrl from "@/assets/avatars/echo.png";
import lunaUrl from "@/assets/avatars/luna.png";
import kaiUrl from "@/assets/avatars/kai.png";
import orionUrl from "@/assets/avatars/orion.png";
import veraUrl from "@/assets/avatars/vera.jpg";

export interface AvatarConfig {
  faceId: string;
}

export interface MouthRect {
  /** Center position and size of the mouth, as % of the face container. */
  left: string;
  top: string;
  width: string;
  height: string;
}

export interface AvatarFace {
  id: string;
  label: string;
  url: string;
  /** CSS object-position for cropping the photo (defaults to center). */
  objectPosition?: string;
  /** Calibrated mouth region for the talking animation. */
  mouth?: MouthRect;
}

export const DEFAULT_MOUTH: MouthRect = {
  left: "50%",
  top: "70%",
  width: "26%",
  height: "11%",
};

export const AVATAR_FACES: AvatarFace[] = [
  {
    id: "vera",
    label: "Vera",
    url: veraUrl,
    objectPosition: "50% 0%",
    mouth: { left: "41%", top: "58%", width: "15%", height: "6%" },
  },
  { id: "nova", label: "Nova", url: novaUrl },
  { id: "atlas", label: "Atlas", url: atlasUrl },
  { id: "echo", label: "Echo", url: echoUrl },
  { id: "luna", label: "Luna", url: lunaUrl },
  { id: "kai", label: "Kai", url: kaiUrl },
  { id: "orion", label: "Orion", url: orionUrl },
];

const FACE_BY_ID = new Map(AVATAR_FACES.map((f) => [f.id, f]));

export const DEFAULT_AVATAR_CONFIG: AvatarConfig = {
  faceId: "vera",
};

// Bumped to v2 so the new default face applies immediately over any previously
// saved selection; selecting a face in the designer writes to this key.
const STORAGE_KEY = "aria-avatar-config-v2";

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
