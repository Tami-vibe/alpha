import { LAND } from './cinematic-globe-land';

/** Canvas 2D geographic illustration. One visible-time clock owns the entire story.
 * Hubs and routes are illustrative; published market figures are contextual, not telemetry.
 */

type Vec3 = [number, number, number];

const D2R = Math.PI / 180;
const TAU = Math.PI * 2;
const TILT = 0.38;
const CT = Math.cos(TILT);
const ST = Math.sin(TILT);
/** Radians per second; the surface drifts right to left. */
const AUTO_SPIN = -0.075;
/** Opening view centred on the Atlantic, so both sides of the market are on screen. */
const START_ROTATION = -0.79;
const SEGMENTS = 48;
const TRAIL = 0.2;
const IDLE_DELAY = 4;
// Each six-second beat: focus -> hub -> route -> 2.5 seconds of one insight.
const FOCUS_END = 2.2;
const HUB_START = 1.8;
const ROUTE_START = 2.3;
const REVEAL_AT = 3.2;
const HIDE_AT = 5.7;
const SCENES = [
  { id: 'consumers', title: 'United States · consumer spending', duration: 6, focus: 'ny', route: 1, card: 'us-pce', tone: 'demand' },
  { id: 'businesses', title: 'Europe · global luxury market', duration: 6, focus: 'ml', route: 5, card: 'eu-luxury', tone: 'supply' },
  { id: 'data', title: 'Asia · Chinese luxury consumers', duration: 6, focus: 'sg', route: 12, card: 'china-luxury', tone: 'demand' },
  { id: 'economy', title: 'United States · Gen Z travel', duration: 6, focus: 'sf', route: 3, card: 'genz-travel', tone: 'demand' },
] as const;
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const smooth = (n: number) => { const u = clamp(n); return u * u * (3 - 2 * u); };
const ease = (n: number) => { const u = clamp(n); return u ** 3 * (u * (u * 6 - 15) + 10); };

export type GlobeState = {
  scene: typeof SCENES[number]['id'];
  title: string;
  elapsed: number;
  sceneTime: number;
  rotation: number;
  paused: boolean;
  visible: boolean;
  interacting: boolean;
  reducedMotion: boolean;
  cardIds: readonly string[];
  phase: 'rotating' | 'hub' | 'route' | 'insight';
  tone: 'demand' | 'supply';
  activeHub: string;
  /** Canvas CSS-pixel coordinates from the same projection used by land and routes. */
  anchor: { x: number; y: number; depth: number };
};
export type GlobeController = (() => void) & {
  pause(): void;
  resume(): void;
  focusOn(lat: number, lon: number, options?: { duration?: number }): void;
  getState(): GlobeState;
  onSceneChange(listener: (state: GlobeState) => void): () => void;
  onFrame(listener: (state: GlobeState) => void): () => void;
};

/** Same three inks as the particle morph and the colophon studies: red, blue, white on black. */
const SIGNAL = '239,59,54';
const CYAN = '49,87,255';
const VIOLET = '245,245,247';

const HUBS: Record<string, [number, number]> = {
  ny: [40.7, -74], sf: [37.8, -122.4], sp: [-23.5, -46.6], ln: [51.5, -0.1], ml: [45.5, 9.2],
  la: [6.5, 3.4], jb: [-26.2, 28], ta: [32.1, 34.8], db: [25.2, 55.3], mb: [19.1, 72.9],
  sg: [1.35, 103.8], tk: [35.7, 139.7], sy: [-33.9, 151.2], ms: [55.8, 37.6],
  mx: [19.43, -99.13], li: [-12.05, -77.04], hn: [21.31, -157.86], va: [49.28, -123.12],
  ak: [-36.85, 174.76], se: [37.57, 126.98],
};
const SUPPLY = ['ny', 'sf', 'ln', 'ta', 'sg', 'tk', 'mx'];
/** Each route runs from a supply hub to a demand hub. */
const ROUTES: [string, string][] = [
  ['ny', 'sp'], ['ny', 'ml'], ['ny', 'la'], ['sf', 'sp'], ['sf', 'sy'], ['ln', 'ml'],
  ['ln', 'ms'], ['ln', 'jb'], ['ln', 'la'], ['ta', 'db'], ['ta', 'ms'], ['ta', 'jb'],
  ['sg', 'mb'], ['sg', 'sy'], ['sg', 'db'], ['tk', 'mb'], ['tk', 'sy'], ['tk', 'ms'],
  // Pacific and Americas links keep both ends visible through a complete revolution.
  ['ny', 'li'], ['ny', 'va'], ['sf', 'li'], ['sf', 'hn'], ['mx', 'hn'], ['mx', 'va'],
  ['mx', 'sp'], ['mx', 'li'], ['tk', 'hn'], ['tk', 'ak'], ['sg', 'ak'], ['sg', 'se'],
  ['sf', 'ak'], ['tk', 'va'], ['ln', 'sp'], ['ta', 'mb'],
];

/** East sits to the right of the facing meridian, as on a real globe. */
function unit(lat: number, lon: number): Vec3 {
  const la = lat * D2R;
  const lo = lon * D2R;
  return [Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo)];
}

const graticule: Vec3[][] = [];
for (let lon = -180; lon < 180; lon += 30) {
  const line: Vec3[] = [];
  for (let lat = -90; lat <= 90; lat += 2) line.push(unit(lat, lon));
  graticule.push(line);
}
for (let lat = -75; lat <= 75; lat += 15) {
  const line: Vec3[] = [];
  for (let lon = -180; lon <= 180; lon += 2) line.push(unit(lat, lon));
  graticule.push(line);
}

function decodeLand(): Float32Array {
  const raw = atob(LAND);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  const pairs = new Int16Array(bytes.buffer);
  const points = new Float32Array((pairs.length / 2) * 3);
  for (let i = 0; i < pairs.length / 2; i++) points.set(unit(pairs[2 * i] / 100, pairs[2 * i + 1] / 100), 3 * i);
  return points;
}

export const land = decodeLand();
/** Particle-morph grain: sizes skew small with rare large dots; one in nine is red or blue. */
const grain = Array.from({ length: land.length / 3 }, (_, i) => {
  const r = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
  return { size: 0.7 + r ** 3 * 1.6, ink: i % 9 === 0 ? SIGNAL : i % 9 === 4 ? CYAN : VIOLET };
});
const hubKeys = Object.keys(HUBS);
const hubs = hubKeys.map((key) => ({ point: unit(...HUBS[key]), supply: SUPPLY.includes(key) }));
const routes = ROUTES.map(([from, to]) => {
  const a = unit(...HUBS[from]);
  const b = unit(...HUBS[to]);
  const angle = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
  const points: Vec3[] = [];
  for (let s = 0; s <= SEGMENTS; s++) {
    const u = s / SEGMENTS;
    const sa = Math.sin((1 - u) * angle) / Math.sin(angle);
    const sb = Math.sin(u * angle) / Math.sin(angle);
    const lift = 1 + (0.03 + 0.14 * angle / Math.PI) * Math.sin(Math.PI * u);
    points.push([(a[0] * sa + b[0] * sb) * lift, (a[1] * sa + b[1] * sb) * lift, (a[2] * sa + b[2] * sb) * lift]);
  }
  return { from, to, points, angle, start: hubKeys.indexOf(from), end: hubKeys.indexOf(to) };
});

export function mountCinematicGlobe(
  canvas: HTMLCanvasElement,
  options: { layout?: 'contained' | 'backdrop'; network?: boolean } = {},
): GlobeController {
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D is unavailable');
  const ctx = context;
  const contained = options.layout !== 'backdrop';
  const network = options.network === true;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const stars = contained ? [] : Array.from({ length: 260 }, () => (
    [Math.random(), Math.random(), Math.random() * 1.2 + 0.2, Math.random() * TAU]
  ));
  const v: Vec3 = [0, 0, 0];
  const drag = { active: false, id: -1, x: 0, at: 0, velocity: 0 };
  const hover = { x: 0, y: 0, amount: 0, target: 0 };
  let width = 1;
  let height = 1;
  let rotation = START_ROTATION;
  let spin = AUTO_SPIN;
  let time = 0;
  let previous = 0;
  let frame = 0;
  let active = true;
  let disposed = false;
  let paused = network && canvas.dataset.paused === 'true';
  let sceneIndex = 0;
  let sceneTime = 0;
  let idle = 0;
  let refocus = false;
  let focus: { from: number; to: number; elapsed: number; duration: number } | undefined;
  let lastNotification = '';
  let lastFrameNotification = -1;
  const sceneListeners = new Set<(state: GlobeState) => void>();
  const frameListeners = new Set<(state: GlobeState) => void>();
  let cosR = 1;
  let sinR = 0;

  function project(x: number, y: number, z: number): void {
    const x1 = x * cosR + z * sinR;
    const z1 = -x * sinR + z * cosR;
    v[0] = x1;
    v[1] = y * CT - z1 * ST;
    v[2] = y * ST + z1 * CT;
  }

  function framing() {
    return {
      radius: contained ? Math.min(width, height) * 0.44 : Math.min(innerWidth * 0.34, innerHeight * 0.4),
      cx: width * 0.5,
      cy: contained ? height * 0.5 : height * 0.5 + innerHeight * 0.08,
    };
  }

  function getState(): GlobeState {
    const { radius, cx, cy } = framing();
    const scene = reduced.matches ? SCENES[0] : SCENES[sceneIndex];
    const local = reduced.matches ? 3.6 : sceneTime;
    cosR = Math.cos(rotation); sinR = Math.sin(rotation);
    project(...hubs[hubKeys.indexOf(scene.focus)].point);
    const interacting = drag.active || idle > 0;
    const phase = local < HUB_START ? 'rotating' : local < ROUTE_START ? 'hub' : local < REVEAL_AT ? 'route' : 'insight';
    const cardIds = !network && local >= REVEAL_AT && local < HIDE_AT && v[2] > 0.1 && !interacting ? [scene.card] : [];
    return { scene: scene.id, title: scene.title, elapsed: time, sceneTime: local, rotation,
      paused, visible: active && !document.hidden, interacting,
      reducedMotion: reduced.matches, cardIds, phase, tone: scene.tone, activeHub: scene.focus,
      anchor: { x: cx + v[0] * radius, y: cy - v[1] * radius, depth: v[2] } };
  }

  function notify(): void {
    if (!sceneListeners.size && !frameListeners.size) return;
    const state = getState();
    const signature = `${state.scene}:${state.phase}:${state.cardIds.join(',')}:${state.reducedMotion}:${state.interacting}:${state.visible}:${paused}:${time >= 1.4}`;
    if (signature !== lastNotification) {
      lastNotification = signature;
      sceneListeners.forEach(listener => listener(state));
    }
    // Only the temporary leader needs projected updates; never measure layout here.
    if (time - lastFrameNotification >= 1 / 30 || reduced.matches || paused) {
      lastFrameNotification = time;
      frameListeners.forEach(listener => listener(state));
    }
  }

  function focusOn(lat: number, lon: number, settings: { duration?: number } = {}): void {
    if (disposed || drag.active || idle > 0 || !Number.isFinite(lat) || !Number.isFinite(lon)) return;
    const point = unit(Math.max(-90, Math.min(90, lat)), lon);
    // x' = x cos(r) + z sin(r); at this yaw x'=0 and z'>0.
    // Keep the original axial tilt: latitude retains its honest projected height.
    const target = Math.atan2(point[2], point[0]) - Math.PI / 2;
    const delta = Math.atan2(Math.sin(target - rotation), Math.cos(target - rotation));
    const duration = Math.max(0, settings.duration ?? 3.2);
    if (reduced.matches || duration === 0) {
      rotation += delta; focus = undefined; draw(); notify();
    } else {
      focus = { from: rotation, to: rotation + delta, elapsed: 0, duration };
      spin = 0;
    }
  }

  function enterScene(): void {
    if (network) return;
    const key = SCENES[sceneIndex].focus;
    if (key) focusOn(...HUBS[key], { duration: FOCUS_END });
  }

  // Stagger five transfers, retaining each great-circle path until its arrival.
  // At launch, prefer visible endpoints, unused hubs and paths seen least recently.
  const depth = new Float32Array(hubs.length);
  const usedAt = new Float32Array(routes.length).fill(-10);
  const transfers = Array.from({ length: 5 }, () => ({ route: -1, cycle: -1 }));
  function nextRoute(): number {
    let best = -1, score = -Infinity;
    routes.forEach(({ start, end, angle }, index) => {
      const facing = Math.min(depth[start], depth[end]);
      if (facing < 0.08 || transfers.some(slot => slot.route === index)) return;
      let rank = facing + Math.min(1, angle) + Math.min(4, time - usedAt[index]) * 0.36;
      for (const { route } of transfers) {
        if (route < 0) continue;
        if (routes[route].start === start || routes[route].end === end) rank -= 0.65;
      }
      if (rank > score) { best = index; score = rank; }
    });
    if (best >= 0) usedAt[best] = time;
    return best;
  }

  function draw(): void {
    const t = time;
    const { radius, cx, cy } = framing();
    const glow = radius * (contained ? 1.13 : 1.32);
    const k = Math.max(0.75, Math.min(1.5, radius / 220));
    const breath = 0.5 + 0.5 * Math.sin(t * 0.9);
    cosR = Math.cos(rotation);
    sinR = Math.sin(rotation);

    ctx.clearRect(0, 0, width, height);
    if (!contained) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#cfd2ff';
      for (const star of stars) {
        ctx.globalAlpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 0.8 + star[3]));
        ctx.fillRect(star[0] * width, star[1] * height, star[2], star[2]);
      }
      ctx.globalAlpha = 1;
    }

    // Rim: a thin breathing blue hairline, no haze, so the globe sits on black like the morph.
    const rim = ctx.createRadialGradient(cx, cy, radius * 0.96, cx, cy, glow);
    rim.addColorStop(0, `rgba(${CYAN},0)`);
    rim.addColorStop(0.08, `rgba(${CYAN},${0.22 + 0.14 * breath})`);
    rim.addColorStop(0.4, `rgba(${CYAN},${0.05 + 0.03 * breath})`);
    rim.addColorStop(1, `rgba(${CYAN},0)`);
    ctx.fillStyle = rim;
    ctx.beginPath();
    ctx.arc(cx, cy, glow, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.88)';
    if (network) {
      const air = ctx.createRadialGradient(cx, cy, radius * 0.48, cx, cy, radius);
      air.addColorStop(0, '#03050b');
      air.addColorStop(0.88, '#091126');
      air.addColorStop(1, '#203675');
      ctx.fillStyle = air;
    }
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, TAU);
    ctx.fill();

    // Geographic graticule shares the exact rotation, tilt, scale and depth projection.
    // Batch the two-degree samples into one stroke, splitting at the horizon.
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, radius, 0, TAU); ctx.clip();
    ctx.lineWidth = 0.65;
    ctx.strokeStyle = network ? 'rgba(107,150,255,0.21)' : `rgba(${CYAN},0.08)`;
    ctx.beginPath();
    for (const line of graticule) {
      let visible = false;
      for (const point of line) {
        project(...point);
        if (v[2] < 0) { visible = false; continue; }
        const x = cx + v[0] * radius, y = cy - v[1] * radius;
        if (visible) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
        visible = true;
      }
    }
    ctx.stroke();
    ctx.restore();

    // Land grain: far side faint; the cursor gently parts the foreground grain.
    hover.amount += (hover.target - hover.amount) * 0.12;
    const parting = radius * 0.32;
    const dot = Math.max(network ? 0.9 : 1.2, radius / 200);
    for (let i = 0, n = 0; i < land.length; i += 3, n++) {
      project(land[i], land[i + 1], land[i + 2]);
      const z = v[2];
      if (z < -0.4) continue;
      const g = grain[n];
      let x = cx + v[0] * radius;
      let y = cy - v[1] * radius;
      if (z < 0) {
        ctx.globalAlpha = 0.06;
        ctx.fillStyle = `rgb(${VIOLET})`;
      } else {
        ctx.globalAlpha = (0.25 + 0.6 * z) * (g.ink === VIOLET && !network ? 0.75 : 1);
        ctx.fillStyle = `rgb(${g.ink})`;
        if (hover.amount > 0.01) {
          const dx = x - hover.x;
          const dy = y - hover.y;
          const d = Math.hypot(dx, dy);
          if (d < parting && d > 0.01) {
            const push = (1 - d / parting) ** 2 * 14 * hover.amount;
            x += (dx / d) * push;
            y += (dy / d) * push;
          }
        }
      }
      const s = dot * g.size;
      ctx.fillRect(x - s / 2, y - s / 2, s, s);
    }
    ctx.globalAlpha = 1;

    const scene = reduced.matches ? SCENES[0] : SCENES[sceneIndex];
    const narrativeTime = reduced.matches ? 3.6 : sceneTime;
    const arrivals = new Map<string, number>();
    ctx.lineCap = 'round';
    const trace = (route: typeof routes[number], travel: number, illumination: number, reverse: boolean, ink: string) => {
      const moving = (network || !reduced.matches) && travel >= 0 && travel <= 1;
      const progress = reverse ? 1 - clamp(travel) : clamp(travel);
      const trailLength = network ? 0.34 : TRAIL;
      let lastX = 0, lastY = 0, lastDepth = -1;
      for (let s = 0; s <= SEGMENTS; s++) {
        project(...route.points[s]);
        const depth = v[2];
        const x = cx + v[0] * radius, y = cy - v[1] * radius;
        const fade = smooth(Math.min(depth, lastDepth) / 0.18);
        const u = s / SEGMENTS;
        const behind = reverse ? u - progress : progress - u;
        const trail = moving && behind >= 0 && behind < trailLength ? 1 - behind / trailLength : 0;
        if (s > 0 && fade > 0 && illumination > 0) {
          ctx.strokeStyle = `rgb(${trail > 0 ? ink : network ? '136,172,255' : CYAN})`;
          ctx.globalAlpha = (illumination * 0.36 + trail * 0.63) * fade;
          ctx.lineWidth = (0.7 + illumination * 0.25 + trail * (network ? 1.4 : 0.65)) * k;
          ctx.beginPath(); ctx.moveTo(lastX, lastY); ctx.lineTo(x, y); ctx.stroke();
        }
        lastX = x; lastY = y; lastDepth = depth;
      }
      ctx.globalAlpha = 1;
      if (moving) {
        const sample = progress * SEGMENTS, i = Math.min(SEGMENTS - 1, Math.floor(sample));
        const f = sample - i, a = route.points[i], b = route.points[i + 1];
        project(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f);
        const fade = smooth(v[2] / 0.18);
        if (fade > 0) {
          const x = cx + v[0] * radius, y = cy - v[1] * radius;
          if (network) {
            const wake = ctx.createRadialGradient(x, y, 0, x, y, 10 * k);
            wake.addColorStop(0, `rgba(255,255,255,${fade})`);
            wake.addColorStop(0.35, `rgba(${progress < 0.5 ? SIGNAL : CYAN},${0.62 * fade})`);
            wake.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = wake;
            ctx.fillRect(x - 10 * k, y - 10 * k, 20 * k, 20 * k);
          } else {
            ctx.fillStyle = `rgba(${ink},${0.22 * fade})`;
            ctx.beginPath(); ctx.arc(x, y, 4 * k, 0, TAU); ctx.fill();
          }
          ctx.fillStyle = `rgba(${VIOLET},${0.92 * fade})`;
          ctx.beginPath(); ctx.arc(x, y, 1.6 * k, 0, TAU); ctx.fill();
        }
      }
    };

    if (network) {
      hubs.forEach((hub, index) => { project(...hub.point); depth[index] = v[2]; });
      transfers.forEach((slot, i) => {
        const clock = t / 1.28 + (i + 0.5) / transfers.length;
        const cycle = Math.floor(clock);
        const old = routes[slot.route];
        if (cycle !== slot.cycle || !old || Math.min(depth[old.start], depth[old.end]) < 0) {
          slot.route = nextRoute();
          slot.cycle = cycle;
        }
        const route = routes[slot.route];
        if (!route) return;
        const beat = clock - cycle;
        // Gentle acceleration off the red hub; a white trail resolves into a blue echo.
        const u = beat / 0.77;
        const travel = 0.58 * u + 0.42 * smooth(u);
        const light = smooth(beat / 0.1) * smooth((1 - beat) / 0.18);
        trace(route, travel, light, false, VIOLET);
        if (beat < 0.26) arrivals.set(route.from, beat / 0.26);
        if (u >= 1) arrivals.set(route.to, (beat - 0.77) / 0.23);
      });
    } else {
      const route = routes[scene.route];
      const light = smooth((narrativeTime - FOCUS_END) / 0.3) * smooth((scene.duration - narrativeTime) / 0.3);
      const travel = (narrativeTime - ROUTE_START) / (REVEAL_AT - ROUTE_START - 0.1);
      trace(route, travel, light, scene.focus === route.from, scene.tone === 'supply' ? SIGNAL : CYAN);
      const arrival = (narrativeTime - (REVEAL_AT - 0.1)) / 0.65;
      if (arrival >= 0 && arrival <= 1) arrivals.set(scene.focus, arrival);
    }

    hubs.forEach((hub, i) => {
      project(...hub.point);
      if (v[2] <= 0) return;
      const key = hubKeys[i];
      const selected = !network && key === scene.focus;
      const route = routes[scene.route];
      const connected = key === route.from || key === route.to;
      const lit = transfers.some(({route}) => routes[route]?.start === i || routes[route]?.end === i);
      const activation = network ? (lit ? 1 : 0.32) : selected ? smooth((narrativeTime - HUB_START) / 0.35)
        : connected ? 0.35 * smooth((narrativeTime - ROUTE_START) / 0.4) : 0;
      const x = cx + v[0] * radius, y = cy - v[1] * radius;
      const depth = smooth(v[2] / 0.2);
      const tint = selected ? (scene.tone === 'supply' ? SIGNAL : CYAN) : hub.supply ? SIGNAL : CYAN;
      ctx.fillStyle = `rgba(${tint},${activation * 0.17 * depth})`;
      ctx.beginPath(); ctx.arc(x, y, (4 + activation * 4) * k, 0, TAU); ctx.fill();
      ctx.fillStyle = `rgba(${tint},${(0.08 + activation * 0.92) * depth})`;
      ctx.beginPath(); ctx.arc(x, y, (1.3 + activation * 1.6) * k, 0, TAU); ctx.fill();
      const response = arrivals.get(key);
      const firstPulse = selected ? (narrativeTime - HUB_START) / 0.65 : -1;
      const pulse = response ?? firstPulse;
      if (!reduced.matches && pulse >= 0 && pulse < 1) {
        ctx.strokeStyle = `rgba(${tint},${0.55 * (1 - pulse) * depth})`;
        ctx.lineWidth = k;
        ctx.beginPath(); ctx.arc(x, y, (3 + (network ? 13 : 7) * ease(pulse)) * k, 0, TAU); ctx.stroke();
      }
    });
  }

  function tick(now: number): void {
    frame = 0;
    if (disposed || !active || document.hidden) return;
    const delta = previous ? Math.min((now - previous) / 1000, 0.05) : 0;
    previous = now;
    if (!reduced.matches && !paused) {
      const wasIdle = idle > 0;
      if (!drag.active) idle = Math.max(0, idle - delta);
      if (network) time += delta;
      else if (!drag.active && !wasIdle) {
        time += delta;
        sceneTime += delta;
        if (sceneTime >= SCENES[sceneIndex].duration) {
          sceneTime -= SCENES[sceneIndex].duration;
          sceneIndex = (sceneIndex + 1) % SCENES.length;
          enterScene();
        }
        if (refocus) { refocus = false; sceneTime = 0; enterScene(); }
      }
      if (!drag.active) {
        if (focus && !wasIdle) {
          focus.elapsed += delta;
          rotation = focus.from + (focus.to - focus.from) * ease(focus.elapsed / focus.duration);
          if (focus.elapsed >= focus.duration) focus = undefined;
        } else {
          spin += (AUTO_SPIN - spin) * (1 - Math.exp(-delta * 1.4));
          rotation += spin * delta;
        }
      }
    }
    draw();
    notify();
    if (!reduced.matches && !paused) frame = requestAnimationFrame(tick);
  }

  function wake(): void {
    cancelAnimationFrame(frame);
    previous = 0;
    frame = disposed || !active || document.hidden ? 0 : requestAnimationFrame(tick);
    if (!disposed) notify();
  }

  function resize(): void {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    width = Math.max(1, canvas.clientWidth);
    height = Math.max(1, canvas.clientHeight);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw();
    notify();
  }

  function pointerDown(event: PointerEvent): void {
    if (drag.active || (event.pointerType === 'mouse' && event.button !== 0)) return;
    focus = undefined;
    refocus = !network;
    idle = IDLE_DELAY;
    drag.active = true;
    drag.id = event.pointerId;
    drag.x = event.clientX;
    drag.at = performance.now();
    drag.velocity = 0;
    canvas.setPointerCapture(event.pointerId);
    canvas.style.cursor = 'grabbing';
    notify();
  }

  function pointerMove(event: PointerEvent): void {
    if (!drag.active || event.pointerId !== drag.id) return;
    const now = performance.now();
    const step = (event.clientX - drag.x) * Math.PI / Math.max(1, canvas.clientWidth);
    rotation += step;
    drag.velocity += (step / (Math.max(1, now - drag.at) / 1000) - drag.velocity) * 0.35;
    drag.x = event.clientX;
    drag.at = now;
    if (reduced.matches || paused) { draw(); notify(); }
    else if (!frame) wake();
  }

  function pointerHover(event: PointerEvent): void {
    const box = canvas.getBoundingClientRect();
    hover.x = event.clientX - box.left;
    hover.y = event.clientY - box.top;
    hover.target = reduced.matches || paused ? 0 : 1;
  }

  function pointerLeave(): void {
    hover.target = 0;
  }

  function pointerUp(event: PointerEvent): void {
    if (!drag.active || event.pointerId !== drag.id) return;
    drag.active = false;
    idle = reduced.matches ? 0 : IDLE_DELAY;
    drag.id = -1;
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    canvas.style.cursor = 'grab';
    const releasedAtRest = performance.now() - drag.at > 90;
    spin = reduced.matches || paused || releasedAtRest ? 0 : Math.max(-7, Math.min(7, drag.velocity));
    if (!frame) wake();
  }

  function turn(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey || drag.active) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    focus = undefined;
    spin = 0;
    rotation += (event.key === 'ArrowLeft' ? -1 : 1) * Math.PI / 9;
    draw();
    notify();
  }

  function setPaused(value: boolean): void {
    if (disposed || paused === value) return;
    paused = value;
    if (!paused) { wake(); return; }
    cancelAnimationFrame(frame);
    frame = 0;
    previous = 0;
    notify();
  }
  function toggle(event: Event): void {
    const running = (event as CustomEvent<boolean>).detail;
    if (typeof running === 'boolean') setPaused(!running);
  }

  function motionChange(): void {
    focus = undefined;
    if (reduced.matches) {
      sceneIndex = 0; sceneTime = 3.6;
      rotation = -Math.PI / 2 - HUBS[SCENES[0].focus][1] * D2R;
      hover.amount = 0; hover.target = 0;
    } else { sceneIndex = 0; sceneTime = 0; time = 0; enterScene(); }
    wake();
  }

  const resizeObserver = new ResizeObserver(resize);
  const visibilityObserver = new IntersectionObserver(([entry]) => {
    active = entry.isIntersecting;
    wake();
  }, { rootMargin: network ? '0px' : '80px' });
  if (network) {
    canvas.addEventListener('keydown', turn);
    canvas.addEventListener('alpha:motion', toggle);
  }
  if (contained) {
    canvas.style.touchAction = network ? 'pan-y pinch-zoom' : 'pan-y';
    canvas.style.cursor = 'grab';
    canvas.addEventListener('pointerdown', pointerDown);
    canvas.addEventListener('pointermove', pointerMove);
    canvas.addEventListener('pointermove', pointerHover);
    canvas.addEventListener('pointerleave', pointerLeave);
    canvas.addEventListener('pointerup', pointerUp);
    canvas.addEventListener('pointercancel', pointerUp);
    canvas.addEventListener('lostpointercapture', pointerUp);
  }
  resizeObserver.observe(canvas);
  visibilityObserver.observe(canvas);
  reduced.addEventListener('change', motionChange);
  document.addEventListener('visibilitychange', wake);
  if (reduced.matches) { sceneIndex = 0; sceneTime = 3.6; rotation = -Math.PI / 2 - HUBS[SCENES[0].focus][1] * D2R; }
  resize();
  if (!reduced.matches) enterScene();
  wake();

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    frame = 0; focus = undefined;
    sceneListeners.clear(); frameListeners.clear();
    resizeObserver.disconnect();
    visibilityObserver.disconnect();
    reduced.removeEventListener('change', motionChange);
    document.removeEventListener('visibilitychange', wake);
    canvas.removeEventListener('keydown', turn);
    canvas.removeEventListener('alpha:motion', toggle);
    if (!contained) return;
    canvas.removeEventListener('pointerdown', pointerDown);
    canvas.removeEventListener('pointermove', pointerMove);
    canvas.removeEventListener('pointermove', pointerHover);
    canvas.removeEventListener('pointerleave', pointerLeave);
    canvas.removeEventListener('pointerup', pointerUp);
    canvas.removeEventListener('pointercancel', pointerUp);
    canvas.removeEventListener('lostpointercapture', pointerUp);
    if (drag.id !== -1 && canvas.hasPointerCapture(drag.id)) canvas.releasePointerCapture(drag.id);
    canvas.style.touchAction = '';
    canvas.style.cursor = '';
  }

  return Object.assign(dispose, {
    pause() { setPaused(true); },
    resume() { setPaused(false); },
    focusOn,
    getState,
    onSceneChange(listener: (state: GlobeState) => void) {
      if (disposed) return () => {};
      sceneListeners.add(listener); listener(getState());
      return () => { sceneListeners.delete(listener); };
    },
    onFrame(listener: (state: GlobeState) => void) {
      if (disposed) return () => {};
      frameListeners.add(listener); listener(getState());
      return () => { frameListeners.delete(listener); };
    },
  });
}

