# Infinite Greeting Card

Browser-only app that turns four square images into a double-sided PDF for an
infinitely foldable greeting card. See [SPEC.md](SPEC.md) for the card layout and [TODO.md](TODO.md) for planned features.

```sh
npm install
npm run dev        # development server
npm run build      # self-contained single file: dist/index.html
npm test           # unit tests (layout, PDF)
npm run test:e2e   # browser test: upload, crop, swap, download, check PDF cell colours
```

The browser test needs Chromium: run `npx playwright install chromium` once, or set
`PLAYWRIGHT_CHROMIUM_PATH` to an existing Chromium / headless shell binary.

## Code

- `src/layout.ts` — what every grid cell holds; the single source of truth
- `src/pdf.ts` — PDF generation (pdf-lib), sizes in mm
- `src/cropper.ts` — square crop dialog
- `src/preview.ts` — on-screen preview of front and back
- `src/icons.ts` — scissors and glue icons, shared by preview and PDF
- `src/main.ts`, `src/i18n.ts` — UI and English/German strings (German is the default)
- `vite.config.ts` — build, including the version, commit hash and build date shown at the bottom right of the page

GitHub Actions (`.github/workflows/test.yml`) runs the build and all tests, in Chromium and WebKit,
on every push to `main` and every pull request, except for changes to Markdown files only.

## Releases

The version in `package.json` follows [semantic versioning](https://semver.org):

- **Major:** the printed card changes, so old instructions or printer calibration no longer fit.
- **Minor:** a new feature.
- **Patch:** a bug fix or small tweak.

```sh
npm version patch        # or minor / major: runs all tests, updates the version and CHANGELOG.md, commits and tags
git push --follow-tags
```

The tag starts `.github/workflows/release.yml`, which runs the tests and publishes a GitHub release
with the built page attached as `infinite-card.html`.
Its notes come from `CHANGELOG.md`, which `cliff.toml` generates from the commit messages. These follow
[Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/): `feat`, `fix`, `perf` and breaking
changes appear in the changelog, other types don't.

## License

[MIT](LICENSE)
