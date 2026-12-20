import './style.css';
import { clampOffset, NO_OFFSET, type BackOffset } from './alignment';
import type { CentreTexts } from './centre';
import type { GlueTexts } from './glue';
import { applyStaticStrings, formatDecimal, getLang, onLangChange, parseDecimal, setLang, t, type Lang } from './i18n';
import {
  centeredCrop,
  closeBackground,
  isLowResolution,
  isSquare,
  loadImage,
  quartersAsJpeg,
  renderDesign,
  type Design,
  type SlotImage,
} from './images';
import { SLOTS, type SlotIndex } from './layout';
import { COLORS, openEditor } from './editor';
import { fontsReady } from './fonts';
import { startFoldingGuide } from './folding-guide';
import { buildPdf } from './pdf';
import { SLOT_COLORS } from './placeholder';
import { renderSide } from './preview';
import { followSystemTheme, getTheme, toggleTheme } from './theme';

const DEFAULT_COLOR = COLORS[1];
const SLOT_DRAG_TYPE = 'application/x-infinite-card-slot';

const slots: (SlotImage | null)[] = [null, null, null, null];
let busy = false;

/** Slots whose image is being read, with the id of the latest load: a newer one wins. */
const loading = new Map<SlotIndex, number>();
let lastLoadId = 0;

const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
const slotsEl = $('#slots');
const frontCanvas = $<HTMLCanvasElement>('#preview-front');
const backCanvas = $<HTMLCanvasElement>('#preview-back');
const downloadBtn = $<HTMLButtonElement>('#download');
const statusEl = $('#download-status');
const errorEl = $('#error');
const offsetH = $<HTMLInputElement>('#offset-h');
const offsetV = $<HTMLInputElement>('#offset-v');

// The printer offset belongs to the user's printer, so it is kept between visits.
const OFFSET_KEY = 'infinite-card.backOffset';

function loadOffset(): BackOffset {
  try {
    const raw = localStorage.getItem(OFFSET_KEY);
    return raw ? clampOffset(JSON.parse(raw)) : NO_OFFSET;
  } catch {
    return NO_OFFSET;
  }
}

function saveOffset(o: BackOffset): void {
  try {
    if (o.h === 0 && o.v === 0) localStorage.removeItem(OFFSET_KEY);
    else localStorage.setItem(OFFSET_KEY, JSON.stringify(o));
  } catch {
    // Storage unavailable (e.g. private mode): the offset still applies until reload.
  }
}

let backOffset = loadOffset();

/** A finished PDF the browser would not share without another tap (see sharePdf). */
let pendingPdf: File | null = null;

function showOffset(): void {
  offsetH.value = formatDecimal(backOffset.h);
  offsetV.value = formatDecimal(backOffset.v);
}

function setOffset(o: BackOffset): void {
  backOffset = clampOffset(o);
  saveOffset(backOffset);
  showOffset();
  pendingPdf = null; // made with the old offset
  updateDownloadButton();
}

function glueTexts(): GlueTexts {
  return { down: t('glueDown'), up: t('glueUp'), right: t('glueRight'), left: t('glueLeft') };
}

function centreTexts(): CentreTexts {
  return { fold: t('centreFold'), cut: t('centreCut') };
}

function renderPreviews(): void {
  const texts = { glue: glueTexts(), centre: centreTexts() };
  renderSide(frontCanvas, 'front', slots, texts);
  renderSide(backCanvas, 'back', slots, texts);
}

/** The folding animation uses the same drawing as the preview for its paper. */
const foldingGuide = startFoldingGuide((canvas, side, size) =>
  renderSide(canvas, side, slots, { glue: glueTexts(), centre: centreTexts() }, size),
);

function showError(msg: string | null): void {
  errorEl.textContent = msg ?? '';
  errorEl.hidden = !msg;
}

async function setSlotFromFile(i: SlotIndex, file: File): Promise<void> {
  await setSlotFromBlob(i, file, file.name);
}

/** Load an image (file or clipboard) into a slot; non-square images open the editor. */
async function setSlotFromBlob(i: SlotIndex, blob: Blob, name: string): Promise<void> {
  showError(null);
  const loadId = ++lastLoadId;
  loading.set(i, loadId);
  update();
  let source: ImageBitmap | null = null;
  try {
    source = await loadImage(blob);
  } catch {
    // Reported below, unless a newer load has replaced this one.
  }
  if (loading.get(i) !== loadId) {
    source?.close();
    return;
  }
  loading.delete(i);
  update();
  if (!source) {
    showError(t('loadError'));
    return;
  }
  const design: Design = { background: { kind: 'photo', source, crop: centeredCrop(source) }, text: null };
  const chosen = isSquare(source) ? design : await edit(design);
  if (chosen) setSlot(i, name, chosen);
  else source.close();
}

/** Open the editor once the fonts are there. */
async function edit(design: Design): Promise<Design | null> {
  await fontsReady;
  return openEditor(design);
}

/** Fill a slot. A photo it no longer uses is freed. */
function setSlot(i: SlotIndex, name: string, design: Design): void {
  const { background } = design;
  const old = slots[i]?.background;
  if (old?.kind === 'photo' && !(background.kind === 'photo' && background.source === old.source)) closeBackground(old);
  slots[i] = { ...design, name, rendered: renderDesign(design) };
  update();
}

async function editSlot(i: SlotIndex): Promise<void> {
  const s = slots[i];
  if (!s) return;
  const design = await edit({ background: s.background, text: s.text });
  if (design) setSlot(i, s.name, design);
}

/** Use a plain colour instead of an image, starting with the card's current colour if it has one. */
async function chooseColor(i: SlotIndex): Promise<void> {
  showError(null);
  const old = slots[i];
  const design = await edit(
    old?.background.kind === 'color'
      ? { background: old.background, text: old.text }
      : { background: { kind: 'color', color: DEFAULT_COLOR }, text: null },
  );
  if (!design) return;
  loading.delete(i); // a photo that is still being read must not replace the colour
  setSlot(i, '', design);
}

function swap(a: SlotIndex, b: SlotIndex): void {
  if (a === b || loading.has(a) || loading.has(b)) return; // a loading image would overwrite the swapped one
  [slots[a], slots[b]] = [slots[b], slots[a]];
  update();
}

/**
 * One file input per slot, kept in the page for good. Safari on iOS can discard an input
 * that is not part of the page while the photo picker is open; its change event then
 * never arrives and the chosen photo is lost.
 */
const fileInputs = SLOTS.map((i) => {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.className = 'file-input';
  input.tabIndex = -1;
  input.setAttribute('aria-hidden', 'true');
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (file) void setSlotFromFile(i, file);
  });
  document.body.appendChild(input);
  return input;
});

function pickFile(i: SlotIndex): void {
  fileInputs[i].value = ''; // so choosing the same file again also fires a change event
  fileInputs[i].click();
}

function button(label: string, onClick: () => void, cls = 'secondary'): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}

// --- Clipboard ------------------------------------------------------------------

/** The async clipboard API (Paste buttons) is not available in every browser. */
const canReadClipboard = typeof navigator.clipboard?.read === 'function';

/** Paste button: read an image from the clipboard into this slot. */
async function pasteFromClipboard(i: SlotIndex): Promise<void> {
  showError(null);
  try {
    for (const item of await navigator.clipboard.read()) {
      const type = item.types.find((t) => t.startsWith('image/'));
      if (type) {
        await setSlotFromBlob(i, await item.getType(type), t('pastedName'));
        return;
      }
    }
    showError(t('pasteNoImage'));
  } catch {
    // Permission denied or clipboard unavailable.
    showError(t('pasteFailed'));
  }
}

/** Ctrl+V / Cmd+V: the slot under the mouse pointer, else the first empty slot. */
function pasteTarget(): SlotIndex | null {
  const hovered = slotsEl.querySelector<HTMLElement>('.slot:hover');
  if (hovered) return Number(hovered.dataset.slot) as SlotIndex;
  const empty = slots.findIndex((s, i) => !s && !loading.has(i as SlotIndex));
  return empty >= 0 ? (empty as SlotIndex) : null;
}

document.addEventListener('paste', (e) => {
  if (document.querySelector('dialog[open]')) return; // not while editing
  const file = [...(e.clipboardData?.items ?? [])]
    .find((item) => item.kind === 'file' && item.type.startsWith('image/'))
    ?.getAsFile();
  // Without an image, leave the paste alone (e.g. text into the offset fields).
  if (!file) return;
  e.preventDefault();
  const target = pasteTarget();
  if (target === null) {
    showError(t('pasteAllFull'));
    return;
  }
  void setSlotFromBlob(target, file, t('pastedName'));
});

const EDIT_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19 4 20zM14 6.5l3.5 3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const REMOVE_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';

/** What the editor offers for this card. */
const editLabel = (i: SlotIndex) => t(slots[i]?.background.kind === 'color' ? 'editColor' : 'editPhoto');

/** Small round buttons in the corners of a filled card's image: edit and remove. */
function thumbTools(i: SlotIndex): HTMLElement {
  const tools = document.createElement('div');
  tools.className = 'thumb-tools';
  const tool = (cls: string, label: string, icon: string, onClick: () => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `thumb-tool ${cls}`;
    b.title = label;
    b.setAttribute('aria-label', label);
    b.innerHTML = icon;
    b.addEventListener('click', (e) => {
      e.stopPropagation(); // the image itself opens the editor
      onClick();
    });
    return b;
  };
  tools.append(
    tool('edit', editLabel(i), EDIT_ICON, () => void editSlot(i)),
    tool('remove', t('remove'), REMOVE_ICON, () => {
      closeBackground(slots[i]?.background);
      slots[i] = null;
      update();
    }),
  );
  return tools;
}

function renderSlotCard(i: SlotIndex): HTMLElement {
  const s = slots[i];
  const isLoading = loading.has(i);
  const card = document.createElement('div');
  card.className = 'slot' + (s ? ' filled' : '');
  card.dataset.slot = String(i);
  card.style.setProperty('--slot-color', SLOT_COLORS[i]);
  card.draggable = !!s && !isLoading;

  const head = document.createElement('div');
  head.className = 'slot-head';
  head.innerHTML = `<span class="badge">${i + 1}</span><span class="slot-title"></span>`;
  head.querySelector('.slot-title')!.textContent = !s
    ? `${t('image')} ${i + 1}`
    : s.background.kind === 'color'
      ? t('colorName')
      : s.name;
  card.appendChild(head);

  const thumb = document.createElement('div');
  thumb.className = 'thumb';
  if (isLoading) {
    thumb.classList.add('loading');
    thumb.innerHTML = `<span class="placeholder" role="status"></span>`;
    thumb.querySelector('.placeholder')!.textContent = t('loading');
  } else if (s) {
    const c = document.createElement('canvas');
    c.width = c.height = 320;
    c.getContext('2d')!.drawImage(s.rendered, 0, 0, 320, 320);
    thumb.appendChild(c);
    thumb.title = editLabel(i);
    thumb.addEventListener('click', () => void editSlot(i));
    thumb.appendChild(thumbTools(i));
    if (s.background.kind === 'photo' && isLowResolution(s.background)) {
      const note = document.createElement('span');
      note.className = 'thumb-note';
      note.textContent = t('lowResolution');
      const px = Math.round(s.background.crop.size);
      note.title = t('lowResolutionDetails').replaceAll('{px}', String(px));
      thumb.appendChild(note);
    }
  } else {
    thumb.innerHTML = `<span class="placeholder"></span>`;
    thumb.querySelector('.placeholder')!.textContent = t('dropHere');
    thumb.addEventListener('click', () => pickFile(i));
  }
  card.appendChild(thumb);

  const actions = document.createElement('div');
  actions.className = 'actions';
  // The same buttons with and without an image, so the card never changes height.
  actions.appendChild(button(s ? t('replace') : t('choose'), () => pickFile(i), s ? 'secondary' : 'primary'));
  if (canReadClipboard) actions.appendChild(button(t('paste'), () => void pasteFromClipboard(i)));
  actions.appendChild(button(t('color'), () => void chooseColor(i)));
  card.appendChild(actions);

  // Drag a filled card onto another to swap; drop files to load.
  card.addEventListener('dragstart', (e) => {
    e.dataTransfer!.setData(SLOT_DRAG_TYPE, String(i));
    e.dataTransfer!.effectAllowed = 'move';
    card.classList.add('dragging');
  });
  card.addEventListener('dragend', () => card.classList.remove('dragging'));
  card.addEventListener('dragover', (e) => {
    const types = e.dataTransfer?.types ?? [];
    if (types.includes(SLOT_DRAG_TYPE) || types.includes('Files')) {
      e.preventDefault();
      card.classList.add('drop-target');
    }
  });
  card.addEventListener('dragleave', () => card.classList.remove('drop-target'));
  card.addEventListener('drop', (e) => {
    e.preventDefault();
    card.classList.remove('drop-target');
    const dt = e.dataTransfer!;
    const from = dt.getData(SLOT_DRAG_TYPE);
    if (from !== '') {
      swap(Number(from) as SlotIndex, i);
    } else if (dt.files[0]) {
      void setSlotFromFile(i, dt.files[0]);
    }
  });

  return card;
}

function updateDownloadButton(): void {
  downloadBtn.disabled = busy || loading.size > 0;
  downloadBtn.textContent = busy
    ? t('generating')
    : pendingPdf
      ? t('tapToShare')
      : t(canSharePdf ? 'sharePdf' : 'download');
}

function update(): void {
  pendingPdf = null; // images or language may have changed
  slotsEl.replaceChildren(...SLOTS.map(renderSlotCard));
  renderPreviews();
  foldingGuide.refreshPaper();
  updateDownloadButton();
  statusEl.textContent = slots.every(Boolean) ? t('ready') : `${t('ready')} ${t('missingImages')}`;
  document.querySelectorAll<HTMLButtonElement>('[data-lang]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.lang === getLang()));
  });
}

const PDF_NAME = 'infinite-card.pdf';
const PDF_TYPE = 'application/pdf';

/**
 * Phones and tablets open the share sheet (print, save, send) instead of downloading:
 * Safari on iOS only shows a preview of a downloaded blob. Computers keep the download,
 * even where the browser could share files.
 */
const canSharePdf =
  matchMedia('(pointer: coarse)').matches &&
  !!navigator.canShare?.({ files: [new File([], PDF_NAME, { type: PDF_TYPE })] });

function savePdf(file: File): void {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * Open the share sheet with the PDF only (a title or URL would be shared as an extra item).
 * Browsers allow this only shortly after a tap. If creating the PDF took too long, keep it
 * and let the button ask for another tap; if that is refused too, download it.
 */
async function sharePdf(file: File, retry: boolean): Promise<void> {
  try {
    await navigator.share({ files: [file] });
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    // AbortError: closed without choosing anything. InvalidStateError: the sheet is already open.
    if (name === 'AbortError' || name === 'InvalidStateError') return;
    if (name === 'NotAllowedError' && !retry) {
      pendingPdf = file;
      updateDownloadButton();
      return;
    }
    savePdf(file);
  }
}

async function download(): Promise<void> {
  if (busy) return;
  if (pendingPdf) {
    const file = pendingPdf;
    pendingPdf = null;
    updateDownloadButton();
    await sharePdf(file, true);
    return;
  }
  busy = true;
  let file: File | null = null;
  showError(null);
  update();
  try {
    const quarters = await Promise.all(slots.map((s) => (s ? quartersAsJpeg(s.rendered) : null)));
    const bytes = await buildPdf(quarters, {
      title: t('title'),
      glueTexts: glueTexts(),
      centreTexts: centreTexts(),
      backOffset,
    });
    file = new File([bytes as BlobPart], PDF_NAME, { type: PDF_TYPE });
  } catch (err) {
    console.error(err);
    showError(t('pdfError'));
  } finally {
    busy = false;
    update();
  }
  if (!file) return;
  if (canSharePdf) await sharePdf(file, false);
  else savePdf(file);
}

downloadBtn.addEventListener('click', () => void download());

// Text fields, because browsers choose the decimal separator of number fields themselves.
// The − and + buttons and the arrow keys replace a number field's own; phone keyboards may
// also lack a minus key.
const OFFSET_STEP_MM = 0.5;
const offsetInputs = { h: offsetH, v: offsetV };
const typedOffset = (): BackOffset => ({ h: parseDecimal(offsetH.value), v: parseDecimal(offsetV.value) });
const stepOffset = (axis: keyof BackOffset, step: number) => {
  const o = clampOffset(typedOffset());
  setOffset({ ...o, [axis]: o[axis] + step });
};
for (const axis of ['h', 'v'] as const) {
  const input = offsetInputs[axis];
  input.addEventListener('change', () => setOffset(typedOffset()));
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    stepOffset(axis, e.key === 'ArrowUp' ? OFFSET_STEP_MM : -OFFSET_STEP_MM);
  });
}
const stepButtons = document.querySelectorAll<HTMLButtonElement>('[data-offset]');
stepButtons.forEach((b) =>
  b.addEventListener('click', () => stepOffset(b.dataset.offset as keyof BackOffset, Number(b.dataset.step))),
);
function labelStepButtons(): void {
  stepButtons.forEach((b) => {
    const scale = t(b.dataset.offset === 'h' ? 'alignH' : 'alignV');
    b.setAttribute('aria-label', `${scale}: ${t(Number(b.dataset.step) < 0 ? 'decrease' : 'increase')}`);
  });
}
$('#offset-reset').addEventListener('click', () => setOffset(NO_OFFSET));
showOffset();
if (backOffset.h !== 0 || backOffset.v !== 0) $<HTMLDetailsElement>('#alignment').open = true;
document.querySelectorAll<HTMLButtonElement>('[data-lang]').forEach((b) =>
  b.addEventListener('click', () => setLang(b.dataset.lang as Lang)),
);
const themeBtn = $('#theme');
function labelThemeButton(): void {
  themeBtn.title = t(getTheme() === 'dark' ? 'toLight' : 'toDark');
  themeBtn.setAttribute('aria-label', themeBtn.title);
}
themeBtn.addEventListener('click', () => {
  toggleTheme();
  labelThemeButton();
});
followSystemTheme(labelThemeButton);
onLangChange(() => {
  applyStaticStrings();
  labelThemeButton();
  labelStepButtons();
  foldingGuide.translate();
  showOffset(); // the decimal separator depends on the language
  update();
});
window.addEventListener('resize', () => {
  renderPreviews();
});
// Don't navigate away when a file is dropped outside a slot.
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => e.preventDefault());

setLang(getLang());

// The imprint and the privacy declaration exist only on the website, not next to a downloaded
// page or on a copy hosted by someone else. `npm run preview:site` builds in the mode "site".
const WEBSITE = 'infinite-card.de';
$('#legal-links').hidden =
  import.meta.env.MODE !== 'site' && location.hostname !== WEBSITE && location.hostname !== `www.${WEBSITE}`;

// The version links to its release notes.
const versionLink = document.createElement('a');
versionLink.href = `https://github.com/nscheer/infinite-card/releases/tag/v${__VERSION__}`;
versionLink.target = '_blank';
versionLink.rel = 'noopener';
versionLink.textContent = `v${__VERSION__}`;
document.getElementById('build-info')!.append(versionLink, ` · ${__COMMIT__} · ${__BUILD_DATE__}`);
