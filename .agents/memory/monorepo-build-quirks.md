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

## Pre-existing api-server typecheck errors — do NOT fix
`@workspace/api-server` typecheck reports many `TS7030 "Not all code paths return
a value"` (Express handlers) and a `TS2769` in `routes/search/index.ts`
(`web_search_preview`). These are pre-existing/stylistic and unrelated to feature
work. Don't try to fix them as part of unrelated tasks — verify your new route is
simply absent from the error list.
