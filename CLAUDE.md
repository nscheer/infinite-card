# CLAUDE.md

Browser-only app that turns four images into a double-sided PDF for an infinite
greeting card. `SPEC.md` is the specification; `README.md` lists the commands and
what each source file does.

## General procedure

- Ask before committing, and ask again before pushing. Approval for one commit or
  push does not carry over to the next.

## Commit messages

Use [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/): `type(optional scope): description`.

- `feat` (new feature), `fix` (bug fix) and `perf` appear in `CHANGELOG.md` and the release notes.
  Write their description for users of the app, not for developers.
- If that title doesn't explain enough, add a `Changelog:` footer before `Co-Authored-By:`, with
  no blank line in between. Say in one to three sentences what users noticed and what happens
  now. Indent continuation lines by one space. It appears below the entry in the changelog.
- `docs`, `test`, `ci`, `build`, `refactor`, `style` and `chore` don't appear.
- Mark breaking changes (the printed card changes, so old instructions or printer calibration
  no longer fit) with `!` and a `BREAKING CHANGE:` footer.
- Put unrelated changes in separate commits, so each gets its own changelog entry.
- Release with `npm version` (see `README.md`): `feat` means minor, `fix` patch, breaking major.

## Keep the implementation and SPEC.md in sync

- When a change alters behaviour, layout or output, update `SPEC.md` in the same change.
- When `SPEC.md` changes, update the implementation to match.
- The grid tables in `SPEC.md` (cell labels, image placement, cut and glue cells) are
  mirrored in `src/layout.ts` and checked by `src/layout.test.ts`; change all three together.
- If the spec and the code disagree, or the spec contradicts itself, point it out and ask
  which is right instead of guessing.

## Keep the privacy declaration correct

- When a change stores or sends data in a new way, check whether `legal/privacy.html` still fits.

## Keep TODO.md up to date

`TODO.md` lists planned features and known issues.

- Check `TODO.md` when starting a task, and when finishing one.
- When a feature or fix from `TODO.md` has been implemented, remove its entry in the same change.
- When you suggest a feature, or the user mentions one, that is not being built right away,
  ask whether it should be added to `TODO.md`.

## Run all tests before committing

Before every commit, run all of these and only commit when they pass:

```sh
npm run build      # type check + single-file build
npm test           # unit tests (vitest)
npm run test:e2e   # browser tests (Playwright)
```

If a test fails, report the failure instead of committing.
