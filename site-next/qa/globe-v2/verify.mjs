/** Run: PLAYWRIGHT_MODULE=/absolute/path/to/playwright/index.mjs node qa/globe-v2/verify.mjs
 * Uses existing browser tooling; no application or npm dependencies are added. */
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const out = fileURLToPath(new URL('./', import.meta.url));
const base = process.env.BASE_URL || 'http://localhost:5173';
const browser = await chromium.launch({ headless: true, channel: 'chrome' });
const report = { functional: {}, visual: [], performance: [], errors: [] };
const assert = (condition, message) => { if (!condition) throw new Error(message); };
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 800 } });
  page.on('pageerror', error => report.errors.push(error.message));
  await page.route('**/qa/globe-v2/harness', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="margin:0;min-height:3000px"><div id="host" style="position:relative;width:600px"><canvas style="display:block;width:600px;height:600px"></canvas></div></body>' }));
  await page.goto(`${base}/qa/globe-v2/harness`);
  await page.evaluate(async () => {
    const { mountCinematicGlobe } = await import('/src/effects/cinematic-globe.ts');
    const { mountHeroDataLabels } = await import('/src/effects/hero-data-labels.ts');
    const canvas = document.querySelector('canvas');
    const originalAdd = EventTarget.prototype.addEventListener;
    const originalRemove = EventTarget.prototype.removeEventListener;
    const listeners = [];
    const tracked = (target, type) => target === canvas || (target === document && type === 'visibilitychange') || target instanceof MediaQueryList;
    EventTarget.prototype.addEventListener = function(type, fn, options) { if (tracked(this, type)) listeners.push({ target: this, type, fn }); return originalAdd.call(this, type, fn, options); };
    EventTarget.prototype.removeEventListener = function(type, fn, options) { const i = listeners.findIndex(x => x.target === this && x.type === type && x.fn === fn); if (i >= 0) listeners.splice(i, 1); return originalRemove.call(this, type, fn, options); };
    let observers = 0;
    for (const name of ['ResizeObserver', 'IntersectionObserver']) {
      const Original = window[name];
      window[name] = class extends Original {
        live = true;
        constructor(callback, options) { super(callback, options); observers++; }
        disconnect() { if (this.live) { this.live = false; observers--; } return super.disconnect(); }
      };
    }
    let id = 0, now = 1000;
    const frames = new Map();
    window.requestAnimationFrame = callback => { frames.set(++id, callback); return id; };
    window.cancelAnimationFrame = key => frames.delete(key);
    const step = () => { now += 1000 / 60; const work = [...frames.values()]; frames.clear(); work.forEach(fn => fn(now)); };
    const advance = seconds => { for (let n = 0; n < Math.round(seconds * 60); n++) step(); };
    const until = elapsed => { let guard = 3000; while (window.test.globe.getState().elapsed < elapsed && guard-- > 0) step(); if (!guard) throw Error('Clock did not advance'); };
    let segments = [], from;
    const proto = CanvasRenderingContext2D.prototype, move = proto.moveTo, line = proto.lineTo, stroke = proto.stroke;
    proto.moveTo = function(x, y) { from = [x, y]; return move.call(this, x, y); };
    proto.lineTo = function(x, y) { if (this.canvas === canvas && Math.abs(this.lineWidth - .65) < .0001) segments.push({ from, to: [x, y], ink: this.strokeStyle }); return line.call(this, x, y); };
    window.test = { frames, listeners, observers: () => observers, step, advance, until, mountCinematicGlobe, mountHeroDataLabels, canvas, segments: () => segments, resetSegments: () => { segments = []; } };
    window.test.globe = mountCinematicGlobe(canvas);
    window.test.disposeLabels = mountHeroDataLabels(document.querySelector('#host'), window.test.globe);
    window.test.scenes = [];
    window.test.globe.onSceneChange(state => { if (window.test.scenes.at(-1) !== state.scene) window.test.scenes.push(state.scene); });
  });
  await page.waitForTimeout(150);
  report.functional.sequence = await page.evaluate(() => {
    const t = window.test, check = (v, m) => { if (!v) throw Error(m); };
    t.step(); t.until(1.5);
    check(t.globe.getState().cardIds.join() === 'us-pce,genz-travel', 'Demand cards');
    check(t.frames.size === 1, 'More than one RAF loop');
    t.until(6.6); check(t.globe.getState().scene === 'businesses' && !t.globe.getState().cardIds.length, 'Business order/delay');
    t.until(10); check(t.globe.getState().cardIds.join() === 'eu-luxury', 'Business card after arrival');
    t.until(13.6); check(t.globe.getState().scene === 'data' && !t.globe.getState().cardIds.length, 'Data order/delay');
    t.until(17); check(t.globe.getState().cardIds.join() === 'genz-travel', 'Data card after transfer');
    t.until(21.3); check(t.globe.getState().scene === 'economy' && t.globe.getState().cardIds.length === 4, 'Economy context');
    t.until(28.1); check(t.globe.getState().scene === 'consumers', '28-second loop');
    check(t.scenes.join() === 'consumers,businesses,data,economy,consumers', 'Scene ordering');
    const count = t.frames.size;
    t.globe.pause(); const stopped = t.globe.getState(); t.advance(1);
    check(t.globe.getState().elapsed === stopped.elapsed && t.frames.size === 0, 'pause');
    t.globe.resume(); t.advance(.2); check(t.globe.getState().elapsed > stopped.elapsed && t.frames.size === 1, 'resume');
    return { order: t.scenes, loopSeconds: 28, activeRafs: count, pauseResume: 'PASS' };
  });
  report.functional.projection = await page.evaluate(() => {
    const t = window.test; t.globe.pause(); t.resetSegments(); t.globe.focusOn(40.7, -74, { duration: 0 });
    const state = t.globe.getState(), segments = [...t.segments()];
    const r = 264, c = 300, rotation = state.rotation, ct = Math.cos(.38), st = Math.sin(.38);
    const near = (n, gap) => Math.abs(n / gap - Math.round(n / gap)) < .0001;
    let maxAlpha = 0, minAlpha = 1, outside = 0, misaligned = 0;
    for (const segment of segments) {
      const alpha = Number(segment.ink.match(/([\d.]+)\)$/)?.[1]);
      maxAlpha = Math.max(maxAlpha, alpha); minAlpha = Math.min(minAlpha, alpha);
      for (const [x, y] of [segment.from, segment.to]) {
        const a = (x - c) / r, b = (c - y) / r, depth = Math.sqrt(Math.max(0, 1 - a * a - b * b));
        if (a * a + b * b > 1.000001) outside++;
        const sy = b * ct + depth * st, sz = -b * st + depth * ct;
        const ux = a * Math.cos(rotation) - sz * Math.sin(rotation), uz = a * Math.sin(rotation) + sz * Math.cos(rotation);
        const lat = Math.asin(Math.max(-1, Math.min(1, sy))) * 180 / Math.PI, lon = Math.atan2(-uz, ux) * 180 / Math.PI;
        if (!near(lat, 15) && !near(lon, 30)) misaligned++;
      }
    }
    if (segments.length < 500 || outside || misaligned || maxAlpha > .081 || minAlpha >= maxAlpha) throw Error(`Grid ${JSON.stringify({segments:segments.length,outside,misaligned,maxAlpha,minAlpha})}`);
    if (Math.abs(state.anchor.x - c) > .001 || state.anchor.depth <= 0) throw Error('Focus sign/alignment');
    const front = state.anchor;
    t.globe.focusOn(0, 106, {duration:0}); const back = t.globe.getState().anchor;
    if (back.depth >= 0) throw Error('Back-side regional anchor should be occluded');
    t.globe.focusOn(0, 179, {duration:0}); const from = t.globe.getState().rotation;
    t.globe.focusOn(0, -179, {duration:1}); t.globe.resume(); t.advance(1);
    if (Math.abs(t.globe.getState().rotation - from) > .05) throw Error('Dateline made a long turn');
    return { segments: segments.length, misaligned, outside, maxAlpha, minAlpha, front, back, dateline: 'PASS' };
  });
  await page.mouse.move(300, 400); await page.mouse.down();
  const beforeDrag = await page.evaluate(() => window.test.globe.getState());
  await page.mouse.move(390, 400, { steps: 5 });
  report.functional.drag = await page.evaluate(before => {
    const t = window.test; t.advance(.5); const state = t.globe.getState();
    if (Math.abs(state.rotation - before.rotation - 90 * Math.PI / 600) > .0001 || state.elapsed !== before.elapsed) throw Error('Script fights pointer');
    t.globe.focusOn(0,0); if (t.globe.getState().rotation !== state.rotation) throw Error('Focus overrides drag');
    return { exactPointerDelta: state.rotation - before.rotation, storyFrozen: true };
  }, beforeDrag);
  await page.mouse.up();
  Object.assign(report.functional.drag, await page.evaluate(() => {
    const t = window.test, before = t.globe.getState(); t.advance(3.5); const during = t.globe.getState();
    if (during.elapsed !== before.elapsed || !during.interacting) throw Error('Idle delay');
    t.advance(.7); if (t.globe.getState().elapsed <= before.elapsed || t.globe.getState().interacting) throw Error('Story did not resume');
    return { idleSeconds: 4, inertia: Math.abs(during.rotation - before.rotation) > .01, resumed: true };
  }));
  await page.evaluate(() => scrollTo(0, 1600)); await page.waitForTimeout(150);
  report.functional.offscreen = await page.evaluate(() => {
    const t = window.test, state = t.globe.getState(); t.advance(1);
    if (state.visible || t.frames.size || t.globe.getState().elapsed !== state.elapsed) throw Error('Offscreen loop');
    return 'PASS';
  });
  await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(150);
  assert(await page.evaluate(() => window.test.frames.size === 1), 'Offscreen resume');
  report.functional.hiddenDocument = await page.evaluate(() => {
    const t = window.test;
    Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange'));
    if (t.frames.size || t.globe.getState().visible) throw Error('Hidden document did not pause');
    delete document.hidden; document.dispatchEvent(new Event('visibilitychange'));
    if (t.frames.size !== 1) throw Error('Visibility resume'); return 'PASS (simulated visibility event)';
  });
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.waitForTimeout(100);
  report.functional.reducedMotion = await page.evaluate(() => {
    const t = window.test; t.step(); const before = t.globe.getState(); t.advance(2);
    if (!before.reducedMotion || before.scene !== 'economy' || before.cardIds.length !== 4 || t.frames.size || t.globe.getState().rotation !== before.rotation) throw Error('Reduced motion is not static/readable');
    return 'PASS';
  });
  report.functional.lifecycle = await page.evaluate(() => {
    const t = window.test; t.disposeLabels(); t.globe(); t.globe();
    if (t.frames.size || t.listeners.length || t.observers() || document.querySelector('.hero-data-cards,.hero-data-leaders')) throw Error(`Unmount leaked ${t.frames.size} RAF, ${t.listeners.length} listeners, ${t.observers()} observers`);
    for (let n = 0; n < 3; n++) {
      const globe = t.mountCinematicGlobe(t.canvas), labels = t.mountHeroDataLabels(document.querySelector('#host'), globe);
      if (document.querySelectorAll('.hero-data-cards').length !== 1 || t.frames.size > 1) throw Error('Duplicate mount');
      labels(); globe();
      if (t.frames.size || t.listeners.length || t.observers()) throw Error('Remount leaked');
    }
    return { mountDisposeCycles: 4, remainingRafs: t.frames.size, remainingListeners: t.listeners.length, remainingObservers: t.observers() };
  });
  await page.close();

  for (const [width, height] of [[1440, 900], [768, 1024], [390, 844]]) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: width === 390 ? 2 : 1 });
    page.on('pageerror', error => report.errors.push(error.message));
    await page.addInitScript(() => {
      window.probe = { starts: [], draw: [], reads: 0, scenes: [] };
      const clear = CanvasRenderingContext2D.prototype.clearRect;
      CanvasRenderingContext2D.prototype.clearRect = function(...args) {
        if (this.canvas.id === 'hero-globe') { const start = performance.now(); window.probe.starts.push(start); queueMicrotask(() => window.probe.draw.push(performance.now() - start)); }
        return clear.apply(this, args);
      };
      const rect = Element.prototype.getBoundingClientRect;
      Element.prototype.getBoundingClientRect = function(...args) { if (this.closest?.('[data-globe]')) window.probe.reads++; return rect.apply(this, args); };
    });
    await page.goto(base); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(2200);
    if (width < 1024) { await page.locator('#hero-globe').scrollIntoViewIfNeeded(); await page.waitForTimeout(200); }
    const cdp = await page.context().newCDPSession(page); await cdp.send('Performance.enable');
    await page.evaluate(() => { window.probe.starts = []; window.probe.draw = []; window.probe.reads = 0; });
    const initial = await cdp.send('Performance.getMetrics');
    await page.waitForTimeout(8000);
    const final = await cdp.send('Performance.getMetrics');
    const perf = await page.evaluate(() => {
      const { starts, draw, reads } = window.probe;
      const intervals = starts.slice(1).map((v, i) => v - starts[i]);
      const avg = a => a.reduce((s, v) => s + v, 0) / a.length;
      const p95 = a => [...a].sort((a, b) => a - b)[Math.floor(a.length * .95)];
      return { frames: starts.length, observedFps: 1000 / avg(intervals), meanFrameMs: avg(intervals), p95FrameMs: p95(intervals), meanDrawMs: avg(draw), p95DrawMs: p95(draw), globeLayoutReads: reads };
    });
    const metric = (m, name) => m.metrics.find(x => x.name === name).value;
    report.performance.push({ width, ...perf, layouts: metric(final, 'LayoutCount') - metric(initial, 'LayoutCount'), styleRecalculations: metric(final, 'RecalcStyleCount') - metric(initial, 'RecalcStyleCount'), environment: 'Headless Chrome, local desktop CPU; mobile viewport/DPR emulation, no CPU throttling' });
    const measure = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('.hero-data-card')].map(e => ({ rect: e.getBoundingClientRect().toJSON(), overflow: e.scrollWidth > e.clientWidth, text: e.textContent.trim() }));
      const host = document.querySelector('[data-globe]'), box = host.getBoundingClientRect();
      const canvas = document.querySelector('#hero-globe').getBoundingClientRect();
      const maxBottom = Math.max(...cards.map(c => c.rect.bottom));
      const overlaps = cards.some((c, i) => cards.slice(i + 1).some(d => c.rect.left < d.rect.right && c.rect.right > d.rect.left && c.rect.top < d.rect.bottom && c.rect.bottom > d.rect.top));
      const scene = document.querySelector('.hero-data-cards');
      return { overflow: document.documentElement.scrollWidth - innerWidth, cards, overlaps, captionTopInDocument: document.querySelector('.hero-story-caption').getBoundingClientRect().top + scrollY, headerHeight: document.querySelector('header').getBoundingClientRect().height, centerCovered: cards.some(c => c.rect.left < canvas.x + canvas.width/2 && c.rect.right > canvas.x + canvas.width/2 && c.rect.top < canvas.y + canvas.height/2 && c.rect.bottom > canvas.y + canvas.height/2), scene: scene.dataset.scene, title: scene.querySelector('[data-story-title]').textContent, active: [...scene.querySelectorAll('.is-active')].map(e => e.dataset.statId), fonts: [...document.fonts].filter(f => /Geist/.test(f.family)).map(f => f.status), cropHeight: Math.ceil(document.querySelector('#top').getBoundingClientRect().bottom + scrollY) };
    });
    assert(!measure.overflow && !measure.overlaps && !measure.centerCovered && !measure.cards.some(c => c.overflow) && measure.fonts.every(s => s === 'loaded') && measure.captionTopInDocument > measure.headerHeight, `Visual collision/overflow/font issue at ${width}: ${JSON.stringify(measure)}`);
    report.visual.push({ width, ...measure });
    async function capture(name) {
      // Document-coordinate capture keeps the fixed header at the actual top.
      await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(80);
      const data = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width, height: measure.cropHeight, scale: 1 } });
      await writeFile(`${out}${name}.png`, Buffer.from(data.data, 'base64'));
    }
    await capture(`desktop-businesses-${width}`);
    if (width === 1440) {
      const snapshots = [];
      for (const [scene, wait] of [['data', 6700], ['economy', 7000], ['consumers', 7800]]) {
        await page.waitForTimeout(wait);
        const state = await page.evaluate(() => ({ scene: document.querySelector('.hero-data-cards').dataset.scene, title: document.querySelector('[data-story-title]').textContent, active: [...document.querySelectorAll('.hero-data-card.is-active')].map(e => e.dataset.statId) }));
        snapshots.push(state); await capture(`desktop-${scene}`);
      }
      report.functional.liveSequence = snapshots;
      await page.getByRole('button', { name: 'Pause story' }).click();
      const a = await page.locator('#hero-globe').evaluate(c => c.toDataURL()); await page.waitForTimeout(500);
      const b = await page.locator('#hero-globe').evaluate(c => c.toDataURL()); assert(a === b, 'Pause UI did not stop rendered canvas');
      await page.getByRole('button', { name: 'Resume story' }).click(); await page.waitForTimeout(250);
      assert(await page.locator('#hero-globe').evaluate(c => c.toDataURL()) !== b, 'Resume UI did not animate');
      for (let n = 0; n < 3; n++) { await page.evaluate(() => { window.dispatchEvent(new PageTransitionEvent('pagehide')); window.dispatchEvent(new PageTransitionEvent('pageshow')); }); await page.waitForTimeout(50); }
      assert(await page.locator('.hero-data-cards').count() === 1 && await page.locator('.hero-data-leaders').count() === 1, 'Page restore duplicates');
      report.functional.pageRestoreAndPauseUI = 'PASS';
    }
    await page.emulateMedia({ reducedMotion: 'reduce' }); await page.waitForTimeout(250);
    const a = await page.locator('#hero-globe').evaluate(c => c.toDataURL()); await page.waitForTimeout(400);
    assert(a === await page.locator('#hero-globe').evaluate(c => c.toDataURL()), 'Real reduced-motion canvas changed');
    assert(await page.locator('.hero-data-card.is-active').count() === 4, 'Static cards not readable');
    await capture(`reduced-${width}`);
    await page.close();
  }
  assert(report.errors.length === 0, `Browser errors: ${report.errors.join('; ')}`);
  report.result = 'PASS';
} catch (error) { report.result = 'FAIL'; report.failure = error.stack; process.exitCode = 1; }
finally { await writeFile(`${out}results.json`, JSON.stringify(report, null, 2)); console.log(JSON.stringify(report, null, 2)); await browser.close(); }
