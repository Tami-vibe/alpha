import { gsap } from 'gsap';
import { GLOBE_LABELS } from '../data/pulse';
import type { GlobeController, GlobeState } from './cinematic-globe';
import { flagFor } from './hero-flags';
// Real Lucide icons from the project's lucide-static package (not hand-drawn).
// Vite's ?raw suffix gives us the SVG markup as a string.
import pauseIconSvg from 'lucide-static/icons/pause.svg?raw';
import playIconSvg from 'lucide-static/icons/play.svg?raw';

/** Premium hero data cards.
 *
 * Changes vs previous:
 *  - Removed the in-card region line (duplicated the caption). The card now shows
 *    value + descriptive label + source only; the region/country lives in the caption.
 *  - Flag and caption text sized to read at a distance (12px, baseline-aligned).
 *  - Pause/Play buttons use real Lucide icons from lucide-static.
 *  - GSAP popup unchanged (it was good) — only the content hierarchy changed.
 */
const DISPLAY_IDS = ['us-pce', 'eu-luxury', 'genz-travel', 'china-luxury'];

export function mountHeroDataLabels(container: HTMLElement, globe?: GlobeController): () => void {
  const picks = DISPLAY_IDS.map(id => GLOBE_LABELS.find(entry => entry.id === id))
    .filter((entry): entry is (typeof GLOBE_LABELS)[number] => !!entry);

  const strip = document.createElement('div');
  strip.className = 'hero-data-cards';
  strip.setAttribute('role', 'group');
  strip.setAttribute('aria-label', 'Published market context.');

  strip.innerHTML =
    `<p class="hero-story-caption">
       <span class="hero-story-heading">
         <span class="hero-story-flag" data-story-flag aria-hidden="true"></span>
         <span class="hero-story-title" data-story-title>Connected global economy</span>
       </span>
       <button type="button" class="hero-story-toggle" aria-pressed="false" aria-label="Pause scene">${pauseIconSvg}</button>
     </p>` +
    picks
      .map(
        entry => `
      <article class="hero-data-card" aria-hidden="true" data-stat-id="${entry.id}" title="${entry.label} · ${entry.period}">
        <span class="hero-data-card__dot" aria-hidden="true"></span>
        <div class="hero-data-card__value">${entry.value}</div>
        <div class="hero-data-card__label">${entry.context ?? entry.label}</div>
        <div class="hero-data-card__source">${entry.source}</div>
      </article>`,
      )
      .join('');

  const canvas = container.querySelector('canvas');
  container.insertBefore(strip, canvas);
  const originalDescription = canvas?.getAttribute('aria-label');
  canvas?.setAttribute(
    'aria-label',
    'Geographic illustration of consumers, businesses and data exchange. Blue marks demand; red marks supply. Drag to rotate.',
  );

  const leaders = document.createElement('canvas');
  leaders.className = 'hero-data-leaders';
  leaders.setAttribute('aria-hidden', 'true');
  container.appendChild(leaders);
  const lineContext = leaders.getContext('2d');

  const cards = [...strip.querySelectorAll<HTMLElement>('.hero-data-card')];
  const title = strip.querySelector<HTMLElement>('[data-story-title]')!;
  const flagSlot = strip.querySelector<HTMLElement>('[data-story-flag]')!;
  const toggle = strip.querySelector<HTMLButtonElement>('button')!;

  const activeIds = new Set<string>();

  function toggleStory(): void {
    if (globe?.getState().paused) globe.resume();
    else globe?.pause();
  }
  toggle.addEventListener('click', toggleStory);

  const stats = [...container.querySelectorAll<HTMLElement>('.hero-stat-strip__item')];
  const originalStats = stats.map(stat => stat.getAttribute('data-story-active'));

  let geometry = { x: 0, y: 0, cardX: 0, cardY: 0, width: 0 };
  let lastState: GlobeState | undefined;
  let leaderVisible = false;

  function measure(): void {
    if (!canvas || !cards[0]) return;
    geometry = {
      x: canvas.offsetLeft,
      y: canvas.offsetTop,
      cardX: strip.offsetLeft + cards[0].offsetLeft + cards[0].offsetWidth / 2,
      cardY: strip.offsetTop + cards[0].offsetTop + cards[0].offsetHeight,
      width: canvas.clientWidth,
    };
    const ratio = Math.min(devicePixelRatio || 1, 2);
    leaders.width = Math.round(container.clientWidth * ratio);
    leaders.height = Math.round(container.clientHeight * ratio);
    lineContext?.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (lastState) frame(lastState);
  }

  function popIn(card: HTMLElement): void {
    gsap.fromTo(
      card,
      { scale: 0.88, opacity: 0, y: 10, filter: 'blur(6px)' },
      {
        scale: 1,
        opacity: 1,
        y: 0,
        filter: 'blur(0px)',
        duration: 0.7,
        ease: 'power3.out',
        clearProps: 'transform,filter',
      },
    );
  }

  function popOut(card: HTMLElement): void {
    gsap.to(card, { scale: 0.94, opacity: 0, y: 4, duration: 0.35, ease: 'power2.in' });
  }

  function scene(state: GlobeState): void {
    strip.classList.toggle('is-visible', state.elapsed >= 1.4 || state.reducedMotion);
    strip.dataset.scene = state.scene;
    strip.dataset.phase = state.phase;
    strip.dataset.tone = state.tone;
    strip.dataset.hub = state.activeHub;
    strip.classList.toggle('is-static', state.reducedMotion);

    title.textContent = state.title;
    flagSlot.innerHTML = flagFor(state.title, state.activeHub);

    toggle.hidden = state.reducedMotion || !globe;
    toggle.innerHTML = state.paused ? playIconSvg : pauseIconSvg;
    toggle.setAttribute('aria-label', state.paused ? 'Resume scene' : 'Pause scene');
    toggle.setAttribute('aria-pressed', String(state.paused));

    const nextActive = new Set(state.cardIds);
    cards.forEach(card => {
      const id = card.dataset.statId!;
      const wasActive = activeIds.has(id);
      const nowActive = nextActive.has(id);
      card.classList.toggle('is-active', nowActive);
      card.setAttribute('aria-hidden', String(!nowActive));
      if (nowActive && !wasActive) popIn(card);
      else if (!nowActive && wasActive) popOut(card);
    });
    activeIds.clear();
    nextActive.forEach(id => activeIds.add(id));

    stats.forEach((stat, index) => {
      stat.dataset.storyActive = String(
        state.reducedMotion ||
          state.scene === 'economy' ||
          (index === 0 ? state.scene === 'businesses' : state.scene === 'consumers'),
      );
    });
    frame(state);
  }

  function frame(state: GlobeState): void {
    lastState = state;
    const visible =
      state.cardIds[0] === 'us-pce' &&
      state.sceneTime < 5.7 &&
      !state.interacting &&
      !state.reducedMotion &&
      state.visible &&
      geometry.width >= 480 &&
      state.anchor.depth > 0;
    if (!visible) {
      if (leaderVisible) lineContext?.clearRect(0, 0, leaders.width, leaders.height);
      leaderVisible = false;
      return;
    }
    const x = geometry.x + state.anchor.x;
    const y = geometry.y + state.anchor.y;
    const alpha =
      Math.min(1, state.anchor.depth / 0.22) *
      Math.min(1, (5.7 - state.sceneTime) / 0.6) *
      Math.min(1, (state.sceneTime - 3.2) / 0.6);
    if (lineContext) {
      lineContext.clearRect(0, 0, leaders.width, leaders.height);
      lineContext.strokeStyle = `rgba(49,87,255,${alpha * 0.4})`;
      lineContext.lineWidth = 0.7;
      lineContext.beginPath();
      lineContext.moveTo(geometry.cardX, geometry.cardY);
      lineContext.lineTo(geometry.cardX, geometry.cardY + 12);
      lineContext.lineTo(x, y);
      lineContext.stroke();
    }
    leaderVisible = true;
  }

  const resize = new ResizeObserver(measure);
  resize.observe(container);
  cards.forEach(card => resize.observe(card));
  const unsubscribeScene = globe?.onSceneChange(scene);
  const unsubscribeFrame = globe?.onFrame(frame);
  if (!globe) {
    toggle.hidden = true;
    strip.classList.add('is-visible', 'is-static');
    cards[0]?.classList.add('is-active');
    cards[0]?.setAttribute('aria-hidden', 'false');
    if (cards[0]) gsap.set(cards[0], { opacity: 1, scale: 1 });
    flagSlot.innerHTML = flagFor('global');
  }
  measure();

  return () => {
    unsubscribeScene?.();
    unsubscribeFrame?.();
    resize.disconnect();
    toggle.removeEventListener('click', toggleStory);
    strip.remove();
    leaders.remove();
    if (originalDescription) canvas?.setAttribute('aria-label', originalDescription);
    stats.forEach((stat, index) => {
      if (originalStats[index] === null) stat.removeAttribute('data-story-active');
      else stat.setAttribute('data-story-active', originalStats[index]!);
    });
  };
}

/* =============================================================
 * Premium stat reveal — counter-up + masked-slide for the bottom
 * hero stat strip ($70.9T / 400M+).
 *
 * Why "premium":
 *  - Numeric portion counts up from 0 → final value with GSAP tween
 *  - Prefix/suffix (`$`, `T`, `M+`, `%`) slide in from a mask on their own
 *  - Overall value has a subtle blur-unfold + lift
 *  - Timeline fires once via IntersectionObserver, then self-disposes
 *  - Respects prefers-reduced-motion (sets final state, no animation)
 * =============================================================
 */

/** Split a value like "$70.9T" into prefix / number / suffix segments. */
function splitNumeric(value: string): { prefix: string; number: number | null; raw: string; decimals: number; suffix: string } {
  // Match leading non-digit chars, the numeric block, and trailing chars.
  const match = value.match(/^([^\d\-−]*)([\-−]?[\d,.]+)([^\d]*)$/);
  if (!match) return { prefix: '', number: null, raw: value, decimals: 0, suffix: '' };
  const [, prefix, rawNumber, suffix] = match;
  const normalized = rawNumber.replace(/,/g, '').replace('−', '-');
  const parsed = parseFloat(normalized);
  if (!Number.isFinite(parsed)) return { prefix: '', number: null, raw: value, decimals: 0, suffix: '' };
  const decimals = (normalized.split('.')[1] ?? '').length;
  return { prefix, number: parsed, raw: rawNumber, decimals, suffix };
}

function formatNumber(value: number, decimals: number): string {
  // Preserve the author's thousands-comma convention if no decimals.
  const fixed = value.toFixed(decimals);
  const parts = fixed.split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return parts.join('.');
}

export function mountHeroStatReveal(stripContainer: HTMLElement): () => void {
  const prefersReduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  type Target = {
    el: HTMLElement;
    prefix: HTMLElement;
    numberEl: HTMLElement;
    suffix: HTMLElement;
    original: string;
    number: number | null;
    decimals: number;
    counter: { value: number };
  };

  const values = Array.from(stripContainer.querySelectorAll<HTMLElement>('.hero-stat-strip__value'));
  const targets: Target[] = [];

  values.forEach(el => {
    const original = el.textContent ?? '';
    const { prefix, number, suffix, decimals } = splitNumeric(original);

    el.innerHTML = `
      <span class="hero-stat-strip__chunk" data-chunk="prefix"><span>${prefix}</span></span><span class="hero-stat-strip__chunk hero-stat-strip__chunk--number" data-chunk="number"><span>${number === null ? original : '0'}</span></span><span class="hero-stat-strip__chunk" data-chunk="suffix"><span>${suffix}</span></span>
    `.trim();

    const prefixEl = el.querySelector<HTMLElement>('[data-chunk="prefix"] span')!;
    const numberEl = el.querySelector<HTMLElement>('[data-chunk="number"] span')!;
    const suffixEl = el.querySelector<HTMLElement>('[data-chunk="suffix"] span')!;

    targets.push({
      el,
      prefix: prefixEl,
      numberEl,
      suffix: suffixEl,
      original,
      number,
      decimals,
      counter: { value: 0 },
    });
  });

  if (prefersReduce || targets.length === 0) {
    // Set final state without animating
    targets.forEach(t => {
      if (t.number !== null) t.numberEl.textContent = formatNumber(t.number, t.decimals);
      else t.numberEl.textContent = t.original;
    });
    return () => {
      targets.forEach(t => { t.el.textContent = t.original; });
    };
  }

  // Timeline: for each stat, mask-slide prefix/suffix + count-up number + lift the whole value.
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'power3.out' } });

  targets.forEach((t, i) => {
    const offset = i * 0.15;
    // Container lift + subtle blur unfold
    tl.fromTo(
      t.el,
      { y: 20, opacity: 0, filter: 'blur(10px)' },
      { y: 0, opacity: 1, filter: 'blur(0px)', duration: 0.9 },
      offset,
    );
    // Prefix slides up from mask
    tl.fromTo(
      t.prefix,
      { yPercent: 110 },
      { yPercent: 0, duration: 0.7, ease: 'power4.out' },
      offset + 0.1,
    );
    // Suffix slides up from mask
    tl.fromTo(
      t.suffix,
      { yPercent: 110 },
      { yPercent: 0, duration: 0.7, ease: 'power4.out' },
      offset + 0.18,
    );
    // Number counter
    if (t.number !== null) {
      tl.fromTo(
        t.numberEl,
        { yPercent: 110 },
        { yPercent: 0, duration: 0.5, ease: 'power3.out' },
        offset + 0.14,
      );
      tl.to(
        t.counter,
        {
          value: t.number,
          duration: 1.6,
          ease: 'expo.out',
          onUpdate: () => {
            t.numberEl.textContent = formatNumber(t.counter.value, t.decimals);
          },
        },
        offset + 0.18,
      );
    } else {
      tl.fromTo(
        t.numberEl,
        { yPercent: 110 },
        { yPercent: 0, duration: 0.7, ease: 'power4.out' },
        offset + 0.14,
      );
    }
  });

  const observer = new IntersectionObserver(
    entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          window.setTimeout(() => tl.play(0), 300);
          observer.disconnect();
        }
      });
    },
    { threshold: 0.3 },
  );
  observer.observe(stripContainer);

  return () => {
    observer.disconnect();
    tl.kill();
    targets.forEach(t => {
      t.el.textContent = t.original;
    });
  };
}
