export type Lang = 'en' | 'de';

const STRINGS = {
  en: {
    title: 'Infinite Greeting Card',
    toDark: 'Switch to dark mode',
    toLight: 'Switch to light mode',
    subtitle: 'Upload four square images and download a double-sided PDF to print, cut and fold.',
    imagesHeading: '1. Choose four images',
    imagesHint:
      'Paste a copied image with Ctrl+V (⌘V on a Mac): it goes into the card under the mouse pointer, or else into the next empty card. Drag a card onto another one to swap images. Click an image to crop or rotate it, or to add text.',
    paste: 'Paste',
    pastedName: 'Pasted image',
    pasteNoImage: 'The clipboard does not contain an image.',
    pasteFailed: 'Could not read the clipboard. Allow clipboard access, or press Ctrl+V (⌘V) instead.',
    pasteAllFull: 'All four cards have an image. Point at a card with the mouse and paste again to replace its image.',
    previewHeading: '2. Preview',
    downloadHeading: '3. Download',
    front: 'Front (page 1)',
    back: 'Back (page 2)',
    image: 'Image',
    dropHere: 'Drop or paste an image here, or click to choose',
    choose: 'Choose…',
    replace: 'Replace…',
    editPhoto: 'Edit: crop, rotate, text',
    color: 'Colour',
    colorName: 'Plain colour',
    editColor: 'Edit: colour, text',
    colorTitle: 'Plain colour',
    colorHint: 'Fill this square with a colour instead of an image. You can drag the text to move it.',
    text: 'Text',
    textPlaceholder: 'e.g. Happy Birthday!',
    textSize: 'Text size',
    textColor: 'Text colour',
    backgroundColor: 'Background colour',
    textHalo: 'Glow around the letters, for better readability',
    font: 'Font',
    font_plain: 'Plain',
    font_elegant: 'Elegant',
    font_script: 'Handwritten',
    otherColor: 'Other colour',
    lowResolution: 'Low resolution: may print blurry',
    lowResolutionDetails: 'This picture section has {px} × {px} pixels. It should have at least 532 × 532, ideally 1064 × 1064.',
    remove: 'Remove',
    download: 'Download PDF',
    sharePdf: 'Save or print PDF',
    tapToShare: 'PDF ready – tap to share',
    generating: 'Creating PDF…',
    missingImages: 'Images that are still missing appear as numbered placeholders.',
    ready: 'The PDF has two square pages (19.6 × 19.6 cm). Cut from the back, cutting away the black outline. Print both sides on one sheet, flipping on the long edge, at actual size or “fit to page”.',
    editTitle: 'Edit image',
    cropHint: 'Drag the image or the text to move it, scroll or pinch to zoom. The dashed lines show where the image is split into four squares.',
    zoom: 'Zoom',
    rotate: 'Rotate 90°',
    lowResolutionHint: 'Low resolution: may print blurry. Zoom out or use a larger image.',
    cancel: 'Cancel',
    apply: 'Apply',
    loading: 'Loading…',
    loadError: 'This file could not be read as an image.',
    pdfError: 'Creating the PDF failed.',
    source: 'Source code on GitHub',
    privacy: 'Everything happens in your browser. No images are uploaded anywhere.',
    imprint: 'Imprint (in German)',
    privacyPolicy: 'Privacy policy (in German)',
    glueDown: 'Add glue and fold down',
    glueUp: 'Add glue and fold up',
    glueRight: 'Add glue and fold right',
    glueLeft: 'Add glue and fold left',
    centreFold: 'First fold the sheet in half, then fold each half in half again – horizontally and vertically.\nCrease every fold in both directions.',
    centreCut: 'Then cut out this square.',
    alignHeading: 'Printer alignment for double-sided printing',
    alignHint:
      'If front and back don’t line up: download the PDF (images are optional), print it double-sided and hold the sheet against the light. On the front, read where the two lines from the back cross the scales in the centre square, and enter those values here. Print again: the lines should now be at 0. If they are still off, add the new reading to the current value. The values are saved in this browser.',
    alignH: 'Horizontal scale',
    alignV: 'Vertical scale',
    alignReset: 'Reset',
    foldHeading: '4. Cut and fold',
    foldHint: 'The animation shows your own images. Choose a step to play only that one. Drag the card to look at it from another side.',
    foldUnavailable: 'This browser cannot show the 3D animation. The steps are described here.',
    foldStart: 'Play the animation',
    foldPlay: 'Play',
    foldPause: 'Pause',
    foldTime: 'Position in the animation',
    foldStep_trim: 'Turn the printout over and cut out the card from the back, cutting away the black line.',
    foldStep_crease: 'Fold the sheet in half, then fold each half in half again – horizontally and vertically. Crease every fold in both directions.',
    foldStep_cut: 'Cut out the square in the centre.',
    foldStep_rows: 'Put glue on 1 and 2. Fold the top row down and the bottom row up.',
    foldStep_columns: 'Put glue on 3 and 4. Fold the right and left columns to the middle.',
    foldStep_turn: 'Done! Fold both halves back and open the card from the middle: the next image appears, again and again.',
    decrease: 'decrease',
    increase: 'increase',
  },
  de: {
    title: 'Unendliche Grußkarte',
    toDark: 'Zum dunklen Design wechseln',
    toLight: 'Zum hellen Design wechseln',
    subtitle: 'Lade vier quadratische Bilder hoch und lade ein doppelseitiges PDF zum Drucken, Ausschneiden und Falten herunter.',
    imagesHeading: '1. Vier Bilder auswählen',
    imagesHint:
      'Füge ein kopiertes Bild mit Strg+V (⌘V auf dem Mac) ein: Es landet in der Karte unter dem Mauszeiger, sonst in der nächsten leeren Karte. Ziehe eine Karte auf eine andere, um die Bilder zu tauschen. Klicke auf ein Bild, um es zuzuschneiden, zu drehen oder Text hinzuzufügen.',
    paste: 'Einfügen',
    pastedName: 'Eingefügtes Bild',
    pasteNoImage: 'Die Zwischenablage enthält kein Bild.',
    pasteFailed: 'Die Zwischenablage konnte nicht gelesen werden. Erlaube den Zugriff oder drücke stattdessen Strg+V (⌘V).',
    pasteAllFull: 'Alle vier Karten haben ein Bild. Zeige mit der Maus auf eine Karte und füge erneut ein, um ihr Bild zu ersetzen.',
    previewHeading: '2. Vorschau',
    downloadHeading: '3. Herunterladen',
    front: 'Vorderseite (Seite 1)',
    back: 'Rückseite (Seite 2)',
    image: 'Bild',
    dropHere: 'Bild hierher ziehen oder einfügen, oder klicken zum Auswählen',
    choose: 'Auswählen…',
    replace: 'Ersetzen…',
    editPhoto: 'Bearbeiten: zuschneiden, drehen, Text',
    color: 'Farbe',
    colorName: 'Einfarbig',
    editColor: 'Bearbeiten: Farbe, Text',
    colorTitle: 'Einfarbig',
    colorHint: 'Fülle dieses Quadrat mit einer Farbe statt mit einem Bild. Den Text kannst du mit Ziehen verschieben.',
    text: 'Text',
    textPlaceholder: 'z. B. Alles Gute zum Geburtstag!',
    textSize: 'Textgröße',
    textColor: 'Textfarbe',
    backgroundColor: 'Hintergrundfarbe',
    textHalo: 'Schein um die Buchstaben, damit sie besser lesbar sind',
    font: 'Schrift',
    font_plain: 'Schlicht',
    font_elegant: 'Elegant',
    font_script: 'Handschrift',
    otherColor: 'Andere Farbe',
    lowResolution: 'Geringe Auflösung: Druck evtl. unscharf',
    lowResolutionDetails: 'Dieser Bildausschnitt hat {px} × {px} Pixel. Es sollten mindestens 532 × 532 sein, am besten 1064 × 1064.',
    remove: 'Entfernen',
    download: 'PDF herunterladen',
    sharePdf: 'PDF sichern oder drucken',
    tapToShare: 'PDF fertig – zum Teilen tippen',
    generating: 'PDF wird erstellt…',
    missingImages: 'Fehlende Bilder erscheinen als nummerierte Platzhalter.',
    ready: 'Das PDF hat zwei quadratische Seiten (19,6 × 19,6 cm). Von der Rückseite aus schneiden und dabei die schwarze Linie wegschneiden. Beidseitig auf ein Blatt drucken, an der langen Kante wenden, in Originalgröße oder „an Seite anpassen“.',
    editTitle: 'Bild bearbeiten',
    cropHint: 'Ziehe am Bild oder am Text, um sie zu verschieben. Scrolle oder nimm zwei Finger zum Zoomen. Die gestrichelten Linien zeigen, wo das Bild in vier Quadrate geteilt wird.',
    zoom: 'Zoom',
    rotate: '90° drehen',
    lowResolutionHint: 'Geringe Auflösung: Druck evtl. unscharf. Zoome heraus oder nimm ein größeres Bild.',
    cancel: 'Abbrechen',
    apply: 'Übernehmen',
    loading: 'Wird geladen…',
    loadError: 'Diese Datei konnte nicht als Bild gelesen werden.',
    pdfError: 'Das PDF konnte nicht erstellt werden.',
    source: 'Quellcode auf GitHub',
    privacy: 'Alles passiert in deinem Browser. Es werden keine Bilder hochgeladen.',
    imprint: 'Impressum',
    privacyPolicy: 'Datenschutz',
    glueDown: 'Kleber auftragen und nach unten falten',
    glueUp: 'Kleber auftragen und nach oben falten',
    glueRight: 'Kleber auftragen und nach rechts falten',
    glueLeft: 'Kleber auftragen und nach links falten',
    centreFold: 'Falte das Blatt zuerst in der Mitte und dann jede Hälfte noch einmal – waagerecht und senkrecht.\nKnicke jeden Falz in beide Richtungen.',
    centreCut: 'Schneide dann dieses Quadrat aus.',
    alignHeading: 'Druckerausrichtung für beidseitigen Druck',
    alignHint:
      'Wenn Vorder- und Rückseite nicht übereinanderliegen: PDF herunterladen (Bilder sind optional), beidseitig drucken und das Blatt gegen das Licht halten. Lies auf der Vorderseite ab, wo die beiden Linien der Rückseite die Skalen im mittleren Quadrat kreuzen, und trage die Werte hier ein. Erneut drucken: Die Linien sollten jetzt auf 0 liegen. Liegen sie noch daneben, addiere die neue Ablesung zum aktuellen Wert. Die Werte werden in diesem Browser gespeichert.',
    alignH: 'Waagerechte Skala',
    alignV: 'Senkrechte Skala',
    alignReset: 'Zurücksetzen',
    foldHeading: '4. Ausschneiden und falten',
    foldHint: 'Die Animation zeigt deine eigenen Bilder. Wähle einen Schritt, um nur diesen abzuspielen. Ziehe an der Karte, um sie von einer anderen Seite zu sehen.',
    foldUnavailable: 'Dieser Browser kann die 3D-Animation nicht anzeigen. Die Schritte sind hier beschrieben.',
    foldStart: 'Animation abspielen',
    foldPlay: 'Abspielen',
    foldPause: 'Pause',
    foldTime: 'Position in der Animation',
    foldStep_trim: 'Drehe den Ausdruck um und schneide die Karte von der Rückseite aus. Schneide dabei die schwarze Linie weg.',
    foldStep_crease: 'Falte das Blatt in der Mitte und dann jede Hälfte noch einmal – waagerecht und senkrecht. Knicke jeden Falz in beide Richtungen.',
    foldStep_cut: 'Schneide das Quadrat in der Mitte aus.',
    foldStep_rows: 'Trage Kleber auf 1 und 2 auf. Falte die obere Reihe nach unten und die untere nach oben.',
    foldStep_columns: 'Trage Kleber auf 3 und 4 auf. Falte die rechte und die linke Spalte zur Mitte.',
    foldStep_turn: 'Fertig! Klappe beide Hälften nach hinten und öffne die Karte in der Mitte: Das nächste Bild erscheint, immer wieder.',
    decrease: 'verringern',
    increase: 'erhöhen',
  },
} satisfies Record<Lang, Record<string, string>>;

export type StringKey = keyof (typeof STRINGS)['en'];

/** German by default; the EN/DE switch changes it for the current visit. */
let lang: Lang = 'de';
const listeners: (() => void)[] = [];

export function t(key: StringKey): string {
  return STRINGS[lang][key];
}

export function getLang(): Lang {
  return lang;
}

export function setLang(next: Lang): void {
  lang = next;
  document.documentElement.lang = next;
  listeners.forEach((fn) => fn());
}

export function onLangChange(fn: () => void): void {
  listeners.push(fn);
}

/** A number with the decimal separator of the current language: "1,5" in German, "1.5" in English. */
export function formatDecimal(n: number): string {
  return lang === 'de' ? String(n).replace('.', ',') : String(n);
}

/** Read a typed number. Accepts comma and point in both languages; NaN if it is not a number. */
export function parseDecimal(text: string): number {
  const s = text.trim().replace(',', '.').replace('−', '-');
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN;
}

/** Fill every element with a data-i18n attribute. */
export function applyStaticStrings(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n as StringKey);
  });
  document.title = t('title');
}
