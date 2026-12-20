# Changelog

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).


## [1.5.0](https://github.com/nscheer/infinite-card/releases/tag/v1.5.0) - 2026-12-20

### Added

- Add an imprint and a privacy declaration ([c46abcc](https://github.com/nscheer/infinite-card/commit/c46abcc49b9198d21c609df1cdc22994078fde47))

  The website now has an imprint and a privacy declaration, both in
  German. The links are at the bottom of the page.


All changes: [v1.4.0...v1.5.0](https://github.com/nscheer/infinite-card/compare/v1.4.0...v1.5.0)


## [1.4.0](https://github.com/nscheer/infinite-card/releases/tag/v1.4.0) - 2026-12-20

### Added

- Add a dark mode ([10bf56e](https://github.com/nscheer/infinite-card/commit/10bf56e9839dcea100c03e465e2866f36755c7a9))

  The page follows the light or dark setting of your device. A button
  in the upper right switches between the two, and your choice is remembered.


All changes: [v1.3.0...v1.4.0](https://github.com/nscheer/infinite-card/compare/v1.3.0...v1.4.0)


## [1.3.0](https://github.com/nscheer/infinite-card/releases/tag/v1.3.0) - 2026-12-20

### Added

- Fill a square with a plain colour instead of an image ([1858080](https://github.com/nscheer/infinite-card/commit/185808005bb17333c3c7771596c0353f2ef36aac))

  Every card has a new button to choose a colour, from a row of
  suggestions or freely.

- Add text to images ([11b3132](https://github.com/nscheer/infinite-card/commit/11b3132f5ef15cde34e76dce318c08f8e6cb514a))

  Images and plain colours can carry a text in one of three fonts.
  Click an image to enter it, then drag it into place. Size and colour can be
  changed, and an optional glow keeps it readable on photos.


All changes: [v1.2.0...v1.3.0](https://github.com/nscheer/infinite-card/compare/v1.2.0...v1.3.0)


## [1.2.0](https://github.com/nscheer/infinite-card/releases/tag/v1.2.0) - 2026-12-20

### Added

- Start the folded card with image 1 ([72bf778](https://github.com/nscheer/infinite-card/commit/72bf77880fe7911631ffb9a163f960a69cb2c839))

  The card used to show image 2 right after folding. It now starts
  with image 1, followed by 2, 3 and 4. Folding and cutting stay the same.

- Show how to fold the card in a 3D animation ([c4af4dc](https://github.com/nscheer/infinite-card/commit/c4af4dc7ca14ba40b0cf4af86a35858b5d5fec6d))

  A new section below the download shows every step from the printout
  to the finished card, with your own images. Play it as a whole or step by
  step, and drag the card to look at it from all sides.


All changes: [v1.1.0...v1.2.0](https://github.com/nscheer/infinite-card/compare/v1.1.0...v1.2.0)


## [1.1.0](https://github.com/nscheer/infinite-card/releases/tag/v1.1.0) - 2026-12-20

### Added

- Rotate images in the crop editor ([d7fa2a6](https://github.com/nscheer/infinite-card/commit/d7fa2a67df93f1198ff2067ff7fc730861e2bdda))

  Photos and scans that are on their side can now be turned in
  steps of 90°, with the new button next to the zoom slider.

- Warn when an image has too few pixels to print sharply ([da51d7a](https://github.com/nscheer/infinite-card/commit/da51d7ad66889c7db838fee1b83b8476d936b490))

  A note appears on the image and in the crop editor if the chosen
  section has fewer than 532 × 532 pixels. The PDF can still be downloaded.


All changes: [v1.0.1...v1.1.0](https://github.com/nscheer/infinite-card/compare/v1.0.1...v1.1.0)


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
