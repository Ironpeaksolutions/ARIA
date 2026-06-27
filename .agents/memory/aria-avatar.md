---
name: ARIA customizable avatar
description: How ARIA's home avatar is generated/customized and the DiceBear version constraint that makes it work.
---

# ARIA customizable avatar

The home screen "face" (replaces the old blue-dot orb) is a user-customizable human-style
avatar generated locally with DiceBear — no API key, deterministic from a seed.

- `src/lib/avatar.ts` — `AvatarConfig {style, seed, backgroundColor}`, style registry, defaults,
  `buildAvatarSvg()`, localStorage persistence (key `aria-avatar-config`).
- `src/components/avatar.tsx` — `AriaAvatar` renders the SVG via `dangerouslySetInnerHTML`
  (safe: SVG comes only from the local DiceBear lib) with cyan state glow/ring animations.
- `src/components/avatar-designer.tsx` — modal to pick style/seed/background.

## DiceBear version constraint (important)
**Pin both `@dicebear/core` and `@dicebear/collection` to `^9`.**

**Why:** v10 core (`@dicebear/core@10`) **removed the `createAvatar` export**; it only exposes
the class-based `new Avatar(style, options)` API and expects a `Style` instance. But
`@dicebear/collection@9` still exports each style as the classic `{ create, meta, schema }`
namespace, which only works with v9's `createAvatar(style, options)`. Installing collection@9
will pull core@10 as a transitive/peer dep, producing `TS2305: Module '@dicebear/core' has no
exported member 'createAvatar'`. Pinning core to ^9 restores the matched classic API.

**How to apply:** if avatar generation breaks with a missing `createAvatar` export or an SVG
fails to render, check `node_modules/.pnpm` for a stray `@dicebear+core@10.*` and re-pin core to ^9.

## Persistence
localStorage only (v1) — not synced to DB/account. Moving to DB sync is a future option if the
user wants cross-device avatars.
