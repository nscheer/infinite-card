# Changelog

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).


## [1.0.1](https://github.com/nscheer/infinite-card/releases/tag/v1.0.1) - 2026-12-20

### Fixed

- Show the printer alignment values with a decimal comma in German ([028654e](https://github.com/nscheer/infinite-card/commit/028654ee27a272ea310edcdfb077af245c62f204))

  The German page showed "1.5" instead of "1,5". Both ways of
  typing a value now work in either language, and new − and + buttons
  change it in steps of 0.5 mm.

All changes: [v1.0.0...v1.0.1](https://github.com/nscheer/infinite-card/compare/v1.0.0...v1.0.1)


## [1.0.0](https://github.com/nscheer/infinite-card/releases/tag/v1.0.0) - 2026-12-19

First release.

### Added

- Turns four images into a double-sided PDF for an infinitely foldable greeting card
- Add images by file, drag and drop or from the clipboard; crop, zoom and swap them
- Folding, cutting and gluing instructions printed on the card
- Printer alignment: scales on the printout and an adjustable offset for the back
- Works on phones, where the PDF opens in the share sheet
- German and English
