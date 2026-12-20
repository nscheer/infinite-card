/** The fonts for text on images, built into the page so that they look the same on every device. */
import script from '@fontsource/caveat/files/caveat-latin-700-normal.woff2?inline';
import plain from '@fontsource/nunito/files/nunito-latin-700-normal.woff2?inline';
import elegant from '@fontsource/playfair-display/files/playfair-display-latin-700-normal.woff2?inline';
import { familyOf, FONTS, type Font } from './text';

const FILES: Record<Font, string> = { plain, elegant, script };

/** Resolves when the fonts can be used. A font that fails to load is replaced by the system's. */
export const fontsReady: Promise<unknown> = Promise.allSettled(
  FONTS.map(async (font) => {
    document.fonts.add(await new FontFace(familyOf(font), `url(${FILES[font]})`, { weight: '700' }).load());
  }),
);
