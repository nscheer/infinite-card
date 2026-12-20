# Infine Greeting Card

## Goal

Goal is to develop a "infinite greeting card" application that runs fully in the browser without a backend.
The output should be a PDF file that the user can download and print - the PDF is double sided, and both sides have to match.

The printout is then folded (not part of the app), such that a square greeting card is produced, that can be folded infinitely and reveals four different square images consiting of four smaller squares each.

The input is four square images that the user can upload. If the provided image is not square, if can be cut to a square using a simple editor. The editor can also turn the image in steps of 90°.

Each image is printed at 9 x 9 cm, ideally from 1064 x 1064 pixels (300 dpi). If the chosen section has fewer than 532 x 532 pixels (150 dpi), a note on the image and in the editor warns that it may print blurry. The PDF can still be downloaded.

Instead of an image, a square can be filled with a plain colour, chosen from a row of suggestions or freely. It can be changed, swapped and removed like an image.

Every image and every plain colour can carry one text of one or more lines, entered in the editor:

- It is dragged into place and snaps to the middle of the square. Text that would leave the square is moved back in, long lines are wrapped, and text that is still too large is made smaller. 4 % of the square stay free along the edges.
- Three fonts (plain, elegant, handwritten) are built into the page, so they look the same on every device. Characters they lack, such as emojis, come from the device's own fonts.
- Size and colour can be chosen. An optional glow in black or white keeps the text readable; it is on by default for photos. On a plain colour, the text starts in black or white, whichever is easier to read.
- Text may cross the middle of the square, where the paper has a fold or an edge; the editor shows these lines.
- The text is part of the image in the preview, the animation and the PDF. An image with text is always printed at full resolution (1064 x 1064 pixels), so the letters are sharp even on a small photo.

Very large images (more than 7 megapixels, e.g. phone photos) are scaled down when loaded, so that four of them fit into a phone's memory. While an image is being read, its card shows "Loading…" and the download is disabled.

Images can also be pasted from the clipboard, either with Ctrl+V / ⌘V anywhere on the page (into the card under the mouse pointer, otherwise the first empty card; the card under the pointer is highlighted with a border in its colour) or with a Paste button on each card. Pasted images that are not square open the same crop editor as uploaded files.

## The Greeting Card

The folding markers for the greeting is a square made out of 4x4 squares - called the grid.

From the front the grid's squares numbered like this:

```
A1|A2|A3|A4
B1|B2|B3|B4
C1|C2|C3|C4
D1|D2|D3|D4
```

The back is numbered like this:  

```
E1|E2|E3|E4
F1|F2|F3|F4
G1|G2|G3|G4
H1|H2|H3|H4
```

The square is flipped horizontally - i.e. the back of A1 is E4, the back of B2 is F3, the back if C3 is G2 and so on.

The four uploded images (named INPUT-1, INPUT-2, INPUT-3 and INPUT-4) are cut in four squares each and placed on the grid as follows:  
  
```
INPUT-1
F4|F1
G4|G1

INPUT-2
E2|E1
H4|H3

INPUT-3
A1|C4
B1|D4

INPUT-4
A2|A3
D2|D3
```

Each table shows the image's quarters as they appear in the image (top-left, top-right / bottom-left, bottom-right).
The folded card first shows INPUT-1. When it is turned, the others follow in order: INPUT-2, INPUT-3, INPUT-4, then INPUT-1 again.
All squares from INPUT-2 are rotated by 180° in the output, because image 2 is seen upside down in the folded card. All other squares are printed upright.
This layout was verified with a folded test print (photos of all four folding states). Since then, only the numbering of the images has changed, so that the card starts with image 1.

The cells without any elements (B2, B3, C2, C3 on the front and G2, G3, F2, F3 on the back) will be cut away during folding.
On both sides, this centre area shows a dotted cross through the middle of the page, marking the two half folds. It is the only fold guide on the card; the rest of the grid has none.
The cross is combined with one block of instructions: the folding instruction above the horizontal line, the scissors emoji and the cutting instruction below it (the vertical line pauses for the text):

```
First fold the sheet in half, then fold each half in half again – horizontally and vertically.
Crease every fold in both directions.
Then cut out this square.
```

When folding, the user needs to put glue on A4 and D1, then fold the top row down and the bottom row up, halfing the square.  
Then E4 and H1 will receive glue as well - then folding the left column to the middle and the right column to the middle, so it is a square again.  
The cells that receive glue should get a glue emoji.
Below the glue emoji, each glue cell shows the folding instruction as text:

```
A4: Add glue and fold down
D1: Add glue and fold up
E4: Add glue and fold right
H1: Add glue and fold left
```

The glue emoji and the instruction in E4 and H1 are rotated by 180°, so they face upwards after the first two folds.

Each glue cell also shows its step number in the gluing order, next to the glue emoji: A4 is 1, D1 is 2, H1 is 3 and E4 is 4.

The grid is printed on non-square paper (e.g. A4) and needs to be cut out. The page is the grid (180 mm) plus an 8 mm margin on every side, 196 mm in total.

- Back: a thin black outline shows where to cut; the card is cut from the back, cutting the line away. The line lies just outside the grid (its inner side is on the grid edge), so cutting it away keeps the whole grid.
  The back is the side that needs an exact cut: its grid edges run through the middle of images 1 and 2 (their inner edges meet there when folded), so any cutting error would show in the centre of those pictures.
- Front: no cutting guides. Its edge images (3 and 4) touch the grid edge only with their outer border, so a slightly misaligned back just shows a little more or less of that border. A line on the front would stay visible along the edge if the back is printed slightly off.
- Bleed: on the front only, image squares on the outer edge of the grid extend 3 mm beyond it, filled with a mirror image of the picture's edge. The cut follows the line on the back, so if the two sides are printed slightly off, the front still shows image instead of a white strip. Glue and blank cells have no bleed. The back has no bleed: its images end at the inner side of the outline, and the paper outside the line stays white, so the line is easy to see.

On computers the PDF is downloaded. On phones and tablets that can share files, the button opens the system's share sheet with the PDF instead (print, save, send). If the browser requires another tap for that, the button says so; if sharing is not possible, the PDF is downloaded.

The PDF has to be put on a two page PDF file such that if printed double sided, the the front and back grid are aligned.

## Printer alignment

Printers often place the back side slightly off. To compensate, the centre area (which is cut away) carries alignment marks:

- The front shows two millimetre scales from -5 to +5 in 0.5 mm steps: a horizontal and a vertical one.
- The back shows one line per scale, exactly behind its 0 tick.
- Scales, lines, the cutting outline and the corner crosshairs are pure black (greyscale, not RGB), so they print sharply with black toner only.

All icons, instructions, step numbers and the dotted cross are pure black as well, for the same reason. Only the placeholders for missing images are coloured.

Holding the printed sheet against the light, the user reads on the front where the back lines cross the scales (horizontal: positive means right of 0; vertical: positive means below 0) and enters both values in mm in the app.
The whole back page (grid, marks and crosshairs) is then moved to cancel the offset; the front page is never moved.
A later test print shows only the remaining error, which the user adds to the current values. Values are limited to ±5 mm.
The values are shown with the decimal separator of the chosen language (German "1,5", English "1.5"); both separators are accepted when typing. Buttons and the arrow keys change a value in 0.5 mm steps.
The offset belongs to the printer, so it is saved in the browser and restored on the next visit; a reset button sets it back to 0.


## Folding guide

Below the download, a 3D animation shows how the printed sheet becomes the card, next to a list of the steps:

1. Starting with the front of the printout: turn it over and cut out the card from the back, cutting away the black line.
2. Crease the sheet horizontally and vertically.
3. Cut out the centre square.
4. Glue A4 and D1, fold the top row down and the bottom row up.
5. Glue H1 and E4, fold the right and left columns to the middle.
6. Turn the finished card: fold both halves back and open it from the middle. It first shows image 1, then 2, 3 and 4, and repeats this endlessly.

The paper shows the user's own images (or the placeholders) and the same instructions as the print. The movement follows the real card: the cells only turn around the creases, and the tests check the images after every turn against the grid tables above.

The animation does not start by itself: at first, it shows a still picture of the finished card, half open with image 1, with a large play button. Playing starts with step 1 and ends with the endless turning. Choosing a step in the list plays only that step and then pauses, so that the user can fold along; for step 6, that is one round of all four images. The play button continues from there. The animation can also be moved with a slider, and rests while it is off screen. Dragging turns the card, which swings back when released. If the browser has no WebGL, only the list of steps is shown.

## Light and dark mode
A button in the upper right, next to the language, switches between light and dark mode. By default, the page follows the setting of the device, also when that changes while the page is open. A choice that differs from the device is saved in the browser and restored on the next visit; switching back follows the device again.
The previews stay white in dark mode, because they show the printed paper. The PDF does not depend on the mode.

## Imprint and privacy declaration
The website has an imprint (`imprint.html`) and a privacy declaration (`privacy.html`), both in German only, as pages of their own. The footer links to them in the chosen language ("Impressum" and "Datenschutz", or "Imprint" and "Privacy"), in a new tab so that the chosen images are not lost. The links appear only on infinite-card.de: a downloaded page or someone else's copy must not point to this imprint.
Both pages follow the light or dark mode of the app. Name, address and email address are not part of the repository; they are filled in during deployment.

## Tech Stack
The app should run in the browser only, without a backend. All processing has to be done on the client:
- image upload, by file or by pasting from the clipboard
- cut image to a square
- download

It is ok for the app to have a build process (i.e. be written in typescript and produce a standalone HTML file). Ideally the build process produces a self-contained single HTML file.

The bottom of the page links to the source code on GitHub and shows the version, commit and build date, e.g. `v1.0.1 · 04f394b · 2026-12-19`. The version links to its release notes on GitHub.
