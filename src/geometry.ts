/** Physical page geometry in millimetres. Shared by the PDF, the preview and the alignment marks. */

export const GRID_MM = 180;
/** Room around the grid for bleed, the cutting outline and crosshairs. */
export const MARGIN_MM = 8;
export const PAGE_MM = GRID_MM + 2 * MARGIN_MM;
export const CELL_MM = GRID_MM / 4;
/** Image squares on the outer edge extend this far beyond the grid, so a slightly off cut still shows image. */
export const BLEED_MM = 3;
/** Width of the black cutting outline on the back; it lies just outside the grid. */
export const OUTLINE_MM = 0.25;
