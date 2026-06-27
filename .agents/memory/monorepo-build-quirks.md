---
name: Monorepo build quirks (lib decls, pre-existing typecheck errors)
description: Build/typecheck gotchas for the ARIA pnpm monorepo
---

# Build quirks

## Rebuild lib declarations after changing exported types
After editing exported types/methods in a `lib/*` package (e.g.
`lib/integrations-openai-ai-react`), consuming artifacts won't see the change
until you rebuild that package's declarations:
`npx tsc -b lib/<pkg>/tsconfig.json`. Skipping this makes the app typecheck fail
on a method/type that "should" exist.

## Image asset imports: lowercase extension + `@/` alias
`vite/client` only declares **lowercase** asset modules (`*.jpg`, `*.png`, …),
so importing a file with an uppercase extension (e.g. `foo.JPG`) fails typecheck
with TS2307. Also, `attached_assets/` has a vite `@assets` alias but it is NOT in
the aria tsconfig `paths`, so `@assets/...` imports don't typecheck either. To use
an attached image in the web app: copy it into `src/assets/...` with a lowercase
extension and import via the `@/` alias.

## Pre-existing api-server typecheck errors — do NOT fix
`@workspace/api-server` typecheck reports many `TS7030 "Not all code paths return
a value"` (Express handlers) and a `TS2769` in `routes/search/index.ts`
(`web_search_preview`). These are pre-existing/stylistic and unrelated to feature
work. Don't try to fix them as part of unrelated tasks — verify your new route is
simply absent from the error list.
