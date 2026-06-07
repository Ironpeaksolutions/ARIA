---
name: Clerk Auth Setup
description: How Clerk authentication is wired across the ARIA monorepo (web, mobile, API server).
---

## Architecture
- Clerk provisioned via Replit (`setupClerkWhitelabelAuth`). Keys auto-set as env vars: `CLERK_SECRET_KEY`, `CLERK_PUBLISHABLE_KEY`, `VITE_CLERK_PUBLISHABLE_KEY`.
- `app_id: app_3EoakaiHmAS18Ex46rdBwrk9Ui3`

## API Server (`artifacts/api-server`)
- `@clerk/express` installed; `clerkMiddleware` in `app.ts` with `publishableKeyFromHost` from `@clerk/shared/keys`.
- Proxy middleware at `/api/__clerk` (inactive in dev, active in production).
- `requireAuth` middleware in `src/middlewares/requireAuth.ts` — extracts `auth.userId` via `getAuth(req)` and sets `req.userId`.
- ALL conversation routes protected with `requireAuth` + all DB queries scoped by `userId`.
- `conversations` table has `user_id text NOT NULL` column.

## Web App (`artifacts/aria`)
- `@clerk/react` + `@clerk/themes` installed.
- `ClerkProvider` in `App.tsx` using `publishableKeyFromHost` from `@clerk/react/internal`.
- `VITE_CLERK_PROXY_URL` env var used for proxy (undefined in dev = OK).
- Sign-in at `/sign-in`, sign-up at `/sign-up` using Clerk's `<SignIn>` / `<SignUp>` components.
- Home route guarded — redirects to `/sign-in` when signed out.
- Auth is **cookie-based** for web. No token headers needed in fetch calls.

## Mobile App (`artifacts/aria-mobile`)
- `@clerk/expo` installed.
- `ClerkProvider` wraps `_layout.tsx`; `publishableKey` from `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` (set in dev script as `$CLERK_PUBLISHABLE_KEY`).
- Route groups: `(auth)/` for sign-in/sign-up; `(home)/` for authenticated screens.
- `(home)/_layout.tsx` redirects to sign-in if not signed in; calls `setTokenGetter(() => getToken())`.
- Auth is **Bearer token** for mobile. `utils/authToken.ts` stores the getter; `authHeaders()` async function returns `{ Authorization: "Bearer <token>" }`.
- `AriaContext.tsx` uses `apiFetch()` wrapper (adds auth headers) for all API calls; local file reads still use `fetch()` directly.

**Why:** Clerk session cookies don't work in React Native; mobile must use Bearer tokens. Web is same-origin and uses cookies automatically.
