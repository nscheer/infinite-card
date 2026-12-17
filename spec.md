# Infine Greeting Card

## Goal

Goal is to develop a "infinite greeting card" application that runs fully in the browser without a backend.
The output should be a PDF file that the user can download and print - the PDF is double sided, and both sides have to match.

The printout is then folded (not part of the app), such that a square greeting card is produced, that can be folded infinitely and reveals four different square images consiting of four smaller squares each.

The input is four square images that the user can upload. If the provided image is not square, if can be cut to a square using a simple editor.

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
A3|A2
D3|D2

INPUT-2
C4|A1
D4|B1

INPUT-3
E1|E2
H3|H4

INPUT-4
F1|F4
G1|G4
```

Each table shows the image's quarters as they appear in the image (top-left, top-right / bottom-left, bottom-right).
When the folded card is turned, the images appear in order: INPUT-1, INPUT-2, INPUT-3, INPUT-4.
All squares from INPUT-1 are rotated by 180° in the output, because image 1 is seen upside down in the folded card. All other squares are printed upright.

The cells without any elements (B2, B3, C2, C3 on the front and G2, G3, F2, F3 on the back) will be cut away during folding.
On both sides, this centre area shows one block of instructions: the folding instruction, a scissors emoji, and the cutting instruction:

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

The whole grid should have a thin black outline, as it is printed on a non-square paper (e.g. A4) and needs to be cut.

The PDF has to be put on a two page PDF file such that if printed double sided, the the front and back grid are aligned.


## Tech Stack
The app should run in the browser only, without a backend. All processing has to be done on the client:
- image upload
- cut image to a square
- download

It is ok for the app to have a build process (i.e. be written in typescript and produce a standalone HTML file). Ideally the build process produces a self-contained single HTML file.