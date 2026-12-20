/** The "cut and fold" section: the animation with its controls and the list of steps. */
import { DURATION, poseAt, stepEnd, stepStart, STEPS, STILL_TIME, wrapTime, type Step } from './folding';
import { FoldingScene, type DrawPaper } from './folding-scene';
import { t } from './i18n';

const DRAG_SPEED = 0.01; // radians per pixel
const MAX_TILT = 1.2;

export function startFoldingGuide(drawPaper: DrawPaper): { refreshPaper(): void; translate(): void } {
  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const section = $('folding');
  const canvas = $<HTMLCanvasElement>('fold-canvas');
  const playButton = $<HTMLButtonElement>('fold-play');
  const bigPlayButton = $<HTMLButtonElement>('fold-start');
  const slider = $<HTMLInputElement>('fold-time');
  slider.max = String(DURATION);

  let scene: FoldingScene | null = null;
  let unavailable = false;
  let time = 0;
  let playing = false;
  /** Until something is chosen, a still picture of the finished card is shown. */
  let started = false;
  /** Where to pause: the end of the step chosen in the list. */
  let stopAt = Infinity;
  let visible = false;
  let paperChanged = true;
  let frame = 0;
  let lastFrame = 0;
  const dragged = { tilt: 0, turn: 0 };
  let pointer: { id: number; x: number; y: number } | null = null;

  const stepButtons = new Map<Step, HTMLButtonElement>();
  STEPS.forEach((step, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.number = String(i + 1);
    button.addEventListener('click', () => {
      time = stepStart(step);
      setPlaying(true, stepEnd(step));
    });
    const item = document.createElement('li');
    item.append(button);
    $('fold-steps').append(item);
    stepButtons.set(step, button);
  });

  function showPlayButton(): void {
    playButton.textContent = t(playing ? 'foldPause' : 'foldPlay');
  }

  function setPlaying(next: boolean, until = Infinity): void {
    playing = next;
    stopAt = until;
    started = true;
    bigPlayButton.hidden = true;
    showPlayButton();
    requestDraw();
  }

  /** Draw one frame, and keep going while something moves and the section is on screen. */
  function requestDraw(): void {
    if (visible && !frame && !unavailable) frame = requestAnimationFrame(draw);
  }

  function draw(now: number): void {
    frame = 0;
    if (!visible) return;
    // After a break, continue where it stopped instead of jumping ahead.
    const seconds = lastFrame ? Math.min(0.1, (now - lastFrame) / 1000) : 0;
    if (!scene) {
      try {
        scene = new FoldingScene(canvas);
      } catch {
        unavailable = true;
        canvas.hidden = bigPlayButton.hidden = true;
        section.querySelector<HTMLElement>('.fold-controls')!.hidden = true;
        $('fold-unavailable').hidden = false;
        return;
      }
    }
    if (paperChanged) {
      paperChanged = false;
      scene.drawPaper(drawPaper);
    }
    if (playing) {
      if (time + seconds >= stopAt) {
        time = stopAt;
        setPlaying(false);
      } else {
        time = wrapTime(time + seconds);
      }
    }
    if (!pointer) {
      // Let go: the card swings back.
      const keep = Math.exp(-4 * seconds);
      dragged.tilt = Math.abs(dragged.tilt) < 0.002 ? 0 : dragged.tilt * keep;
      dragged.turn = Math.abs(dragged.turn) < 0.002 ? 0 : dragged.turn * keep;
    }
    const pose = poseAt(started ? time : STILL_TIME);
    scene.render(pose, dragged);
    slider.value = String(time);
    for (const [step, button] of stepButtons) {
      if (started && step === pose.step) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    }
    const moving = playing || (!pointer && (dragged.tilt !== 0 || dragged.turn !== 0));
    lastFrame = moving ? now : 0;
    if (moving) requestDraw();
  }

  playButton.addEventListener('click', () => setPlaying(!playing));
  bigPlayButton.addEventListener('click', () => {
    setPlaying(true);
    playButton.focus({ preventScroll: true }); // the big button is gone now
  });
  slider.addEventListener('input', () => {
    time = Number(slider.value);
    setPlaying(false);
  });
  canvas.addEventListener('pointerdown', (e) => {
    if (pointer) return;
    pointer = { id: e.pointerId, x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (pointer?.id !== e.pointerId) return;
    dragged.turn += (e.clientX - pointer.x) * DRAG_SPEED;
    dragged.tilt = Math.max(-MAX_TILT, Math.min(MAX_TILT, dragged.tilt + (e.clientY - pointer.y) * DRAG_SPEED));
    pointer = { id: e.pointerId, x: e.clientX, y: e.clientY };
    requestDraw();
  });
  const release = (e: PointerEvent) => {
    if (pointer?.id !== e.pointerId) return;
    pointer = null;
    requestDraw();
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  window.addEventListener('resize', requestDraw);

  // Nothing is drawn, not even set up, while the section is off screen.
  new IntersectionObserver((entries) => {
    visible = entries[entries.length - 1].isIntersecting;
    lastFrame = 0;
    requestDraw();
  }).observe(canvas);

  return {
    refreshPaper() {
      paperChanged = true;
      requestDraw();
    },
    translate() {
      for (const [step, button] of stepButtons) button.textContent = t(`foldStep_${step}`);
      slider.setAttribute('aria-label', t('foldTime'));
      bigPlayButton.setAttribute('aria-label', t('foldStart'));
      bigPlayButton.title = t('foldStart');
      showPlayButton();
    },
  };
}
