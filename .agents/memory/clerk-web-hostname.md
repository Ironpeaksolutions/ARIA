---
name: Clerk web hostname fix
description: publishableKeyFromHost requires window.location.hostname not window.location.host
---

## Rule

In the web app `App.tsx`, always use `window.location.hostname` (not `.host`) with `publishableKeyFromHost`:

```tsx
const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,  // CORRECT
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);
```

**Why:** `window.location.host` includes the port (e.g. `example.com:3000`), while `hostname` is just the domain. `publishableKeyFromHost` matches against Clerk's registered domains — a string with a port fails the match and the key derivation returns the wrong value, breaking Clerk initialization and causing auth failures.

**How to apply:** Any time `publishableKeyFromHost` is used in the web app, ensure the first argument is `window.location.hostname`.
