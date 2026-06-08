---
name: Clerk Expo canonical setup
description: Correct Expo mobile Clerk setup — proxy, ClerkLoaded, tokenCache, and v3 auth API
---

## Rules

**Proxy is production-only.** In dev, `EXPO_PUBLIC_CLERK_PROXY_URL` must be absent (or empty string). The dev Expo app talks directly to the Clerk FAPI. Never set proxy env vars in the dev script. The metro.config.js proxy approach causes 400 "unable to attribute to instance" errors.

**Why:** Clerk's FAPI rejects proxied requests unless the proxy URL is registered in the Clerk dashboard. Replit-managed Clerk does not expose dashboard access. The proxy is auto-populated in prod builds.

**How to apply:** Keep dev script as `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=$CLERK_PUBLISHABLE_KEY ...` only. The `proxyUrl` prop in `ClerkProvider` should be `process.env.EXPO_PUBLIC_CLERK_PROXY_URL || undefined` — undefined in dev, auto-set in prod.

---

**ClerkProvider requires ClerkLoaded + tokenCache.** The canonical `_layout.tsx`:
```tsx
import { ClerkProvider, ClerkLoaded } from "@clerk/expo";
import { tokenCache } from "@clerk/expo/token-cache";

<ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache} proxyUrl={proxyUrl}>
  <ClerkLoaded>
    {/* rest of app */}
  </ClerkLoaded>
</ClerkProvider>
```

With `ClerkLoaded`, child layouts don't need `if (!isLoaded) return null` guards — Clerk is guaranteed loaded.

---

**Clerk v3 Expo auth API** (Core v3 — NOT v2):

Sign-up:
- `signUp.password({ emailAddress, password })` — NOT `signUp.create()`
- `signUp.verifications.sendEmailCode()` — NOT `prepareEmailAddressVerification()`
- `signUp.verifications.verifyEmailCode({ code })` — NOT `attemptEmailAddressVerification()`
- `signUp.finalize({ navigate })` — NOT `setActive()`
- Show verification when: `signUp.status === 'missing_requirements' && signUp.unverifiedFields.includes('email_address') && signUp.missingFields.length === 0`
- `useSignUp()` returns `{ signUp, errors, fetchStatus }` — no `isLoaded` or `setActive`

Sign-in:
- `signIn.password({ emailAddress, password })` — NOT `signIn.create()`
- `signIn.finalize({ navigate })` when `status === 'complete'` — NOT `setActive()`
- `signIn.mfa.sendEmailCode()` when `status === 'needs_client_trust'`
- `signIn.mfa.verifyEmailCode({ code })`
- `useSignIn()` returns `{ signIn, errors, fetchStatus }` — no `isLoaded` or `setActive`

**Why:** Clerk Core v3 has breaking changes from v2. Using v2 methods (`create()`, `prepareEmailAddressVerification()`, `setActive()`) causes runtime errors with the current `@clerk/expo` package.

---

**Google OAuth (SSO) in Expo — `useSSO()`, not signIn/signUp.** Single button handles both sign-in AND sign-up. Use `const { startSSOFlow } = useSSO()` → `await startSSOFlow({ strategy: 'oauth_google', redirectUrl: AuthSession.makeRedirectUri() })` → if `createdSessionId`, call `setActive({ session, navigate })`. Requires `WebBrowser.maybeCompleteAuthSession()` at module top and an Android warm-up effect. Packages already present: `expo-web-browser`, `expo-auth-session`. App scheme set in app.json.

**Why:** OAuth avoids the email-verification step entirely (Replit-managed Clerk enforces email verification on email/password sign-up with no toggle to disable). Works in dev with ZERO Google setup (Replit shared OAuth creds) and in PRODUCTION too (Replit-managed prod OAuth creds) — only difference is the consent screen shows Replit branding unless custom Google OAuth creds are added in the Auth pane.
