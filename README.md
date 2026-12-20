# Infinite Greeting Card

Browser-only app that turns four square images into a double-sided PDF for an
infinitely foldable greeting card. See [SPEC.md](SPEC.md) for the card layout and [TODO.md](TODO.md) for planned features.

```sh
npm install
npm run dev        # development server
npm run build      # self-contained single file: dist/index.html
npm run preview:site  # the whole website at http://localhost:4174, with imprint and privacy declaration
npm test           # unit tests (layout, PDF)
npm run test:e2e   # browser test: upload, crop, swap, download, check PDF cell colours
```

The browser test needs Chromium: run `npx playwright install chromium` once, or set
`PLAYWRIGHT_CHROMIUM_PATH` to an existing Chromium / headless shell binary.

## Code

- `src/layout.ts` — what every grid cell holds; the single source of truth
- `src/pdf.ts` — PDF generation (pdf-lib), sizes in mm
- `src/editor.ts` — dialog to crop a photo to a square or choose a plain colour, and to add text
- `src/text.ts`, `src/fonts.ts` — layout and drawing of the text, and its built-in fonts
- `src/preview.ts` — on-screen preview of front and back
- `src/folding.ts` — the movements of the folding animation, checked against the layout
- `src/folding-scene.ts`, `src/folding-guide.ts` — drawing the animation (Three.js) and its controls
- `src/icons.ts` — scissors and glue icons, shared by preview and PDF
- `src/main.ts`, `src/i18n.ts` — UI and English/German strings (German is the default)
- `src/theme.ts` — light and dark mode; the script in `index.html` sets it before the page is drawn
- `legal/` — texts of the imprint and the privacy declaration, and the page around them (`template.html`)
- `vite.config.ts` — build, including the version, commit hash and build date shown at the bottom right of the page,
  and the licences of all libraries in a comment at the end of the page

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
It then uploads that page to https://www.infinite-card.de over SFTP (`deploy/deploy.sh`), together with
the imprint and the privacy declaration.
Its notes come from `CHANGELOG.md`, which `cliff.toml` generates from the commit messages. These follow
[Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/); the changelog follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/):

- `feat` appears under "Added", `fix` under "Fixed", `perf` and breaking changes under "Changed".
  Other types don't appear, but each entry ends with a link to all changes since the previous version.
- A `Changelog:` footer in the commit message adds an explanation below the entry.
- "Deprecated", "Removed" and "Security" have no commit type; add them by hand before pushing.

### Reviewing the changelog

`npm run changelog` previews the next entry without changing anything. It covers committed changes
only, and suggests the next version from the commit types.

After `npm version`, `git show` shows the release commit. To change the entry before pushing, edit
`CHANGELOG.md`, then update the commit and move the tag to it (here for v1.0.1):

```sh
git commit --amend --no-edit CHANGELOG.md
git tag -f -a v1.0.1 -m v1.0.1
git push --follow-tags
```

Don't move a tag that has already been pushed.

### Website login

The upload needs an environment named `website` on GitHub, under Settings → Environments, with:

- Secret `SFTP_PASSWORD`
- Variable `SFTP_USERNAME`: not a secret, because it is part of the website's address, which GitHub
  would then hide
- Variable `SFTP_DIR`: the folder on the server that holds the website's `index.html`
- Variables `LEGAL_NAME`, `LEGAL_STREET`, `LEGAL_POSTCODE`, `LEGAL_CITY` and `LEGAL_EMAIL`: the details
  for the imprint and the privacy declaration
- Deployment branches and tags: branch `main` (for starting the workflow by hand) and tags `v*`

Don't add the password as a repository secret: every workflow could use it, while environment
secrets are only available to the deploy job.

`deploy/known_hosts` pins the server's host key. If the hosting company changes the key, the upload
stops until the file is updated.

To put a version online again, e.g. to undo a release, start the Release workflow by hand with its tag.

### Imprint and privacy declaration

`legal/imprint.html` and `legal/privacy.html` hold only the texts, in German, starting with an `<h1>`.
`deploy/legal.mjs` puts them into `legal/template.html` and replaces `{{LEGAL_NAME}}` and the other
placeholders with the variables above. If one is missing, nothing is uploaded.

`npm run preview:site` shows the whole website locally, with the footer links and the made-up details
from `legal/sample.env`.

To publish a changed text or variable without a new version, push it to `main` and start the Release
workflow by hand on `main` with the current tag.

If you host your own copy, replace both texts with your own, and set your domain as `WEBSITE` in
`src/main.ts` (the footer shows the links only there), in `deploy/deploy.sh` and in `release.yml`.

## License

[MIT](LICENSE)
