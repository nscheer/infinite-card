# CLAUDE.md

Browser-only app that turns four images into a double-sided PDF for an infinite
greeting card. `spec.md` is the specification; `README.md` lists the commands and
what each source file does.

## General procedure

- Ask before committing, and ask again before pushing. Approval for one commit or
  push does not carry over to the next.

## Keep the implementation and spec.md in sync

- When a change alters behaviour, layout or output, update `spec.md` in the same change.
- When `spec.md` changes, update the implementation to match.
- The grid tables in `spec.md` (cell labels, image placement, cut and glue cells) are
  mirrored in `src/layout.ts` and checked by `src/layout.test.ts`; change all three together.
- If the spec and the code disagree, or the spec contradicts itself, point it out and ask
  which is right instead of guessing.

## Run all tests before committing

Before every commit, run all of these and only commit when they pass:

```sh
npm run build      # type check + single-file build
npm test           # unit tests (vitest)
npm run test:e2e   # browser tests (Playwright)
```

If a test fails, report the failure instead of committing.
