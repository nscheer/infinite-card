/** Physical page geometry in millimetres. Shared by the PDF, the preview and the alignment marks. */

export const GRID_MM = 180;
/** Room around the grid for bleed, crop marks and crosshairs. */
export const MARGIN_MM = 8;
export const PAGE_MM = GRID_MM + 2 * MARGIN_MM;
export const CELL_MM = GRID_MM / 4;
/** Image squares on the outer edge extend this far beyond the grid, so a slightly off cut still shows image. */
export const BLEED_MM = 3;
/** Crop marks start this far outside the bleed, so they never touch the card or an image. */
export const CROP_MARK_GAP_MM = 1;
