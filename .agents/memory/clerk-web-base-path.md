---
name: Clerk web path routing under a non-root base
description: Why Clerk <SignIn>/<SignUp> navigation 404s when the Vite app is served under a base path, and how to fix it.
---

The web app (`artifacts/aria`) is served under a non-root base path: `vite.config.ts` sets `base: process.env.BASE_PATH` (required), and wouter mounts with `base={import.meta.env.BASE_URL.replace(/\/$/, "")}`.

Clerk's `<SignIn>`/`<SignUp>` with `routing="path"` read/write `window.location` directly — they are NOT aware of the wouter base. If you give them bare absolute URLs (`path="/sign-in"`, `signUpUrl="/sign-up"`, `fallbackRedirectUrl="/"`), clicking "Sign up"/"Sign in" navigates to a URL outside the wouter base, nothing matches, and you land on the NotFound page.

**Symptom:** "Did you forget to add the page to the router?" — that string is the boilerplate text in `src/pages/not-found.tsx`, NOT an Expo/Clerk error. Seeing it means a route fell through to NotFound, usually a base-path mismatch.

**Fix:** prefix every Clerk path-routing URL with BASE in `sign-in.tsx` / `sign-up.tsx`:
`const BASE = import.meta.env.BASE_URL.replace(/\/$/, "")` then `path={`${BASE}/sign-in`}`, `signUpUrl={`${BASE}/sign-up`}`, `fallbackRedirectUrl={`${BASE}/`}` (and mirror for sign-up).

**Why:** wouter's `navigate("/x")` auto-prepends base, but Clerk does not — so any third-party component that touches the URL directly must be handed base-prefixed paths.

**How to apply:** whenever adding a library that does its own URL navigation in this monorepo, prefix its paths with `import.meta.env.BASE_URL` (artifacts are served under per-artifact base paths, never root).

---

Related (mobile, Expo Router): the `<Redirect>`/href target for a route group must be `/(home)` NOT `/(home)/` — the trailing slash makes Expo Router treat it as a non-existent route and throw "did you forget to add the page to the router?" at runtime (and TS2820 at compile time).
