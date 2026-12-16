/**
 * Pulse — chart components on Chart.js 4 (MIT) with the official datalabels and annotation plugins.
 *
 * Encoding rules (kept consistent so readers learn them once):
 *   - Ink for the measured series, grey for context, brand red for the point the story is about
 *   - Growth reads green and decline reads red, always paired with an arrow and words
 *   - Bars start at zero and grow left to right; key values are labelled on the mark
 *   - Every chart sits in a titled card with an aria-label and a "View data table" fallback
 *
 * Builders return HTML containing a <canvas> slot; mountPulseCharts() creates the
 * Chart.js instance when each slot scrolls into view.
 */

import {
  Chart,
  LineController,
  BarController,
  DoughnutController,
  LineElement,
  PointElement,
  BarElement,
  ArcElement,
  LinearScale,
  CategoryScale,
  Filler,
  Tooltip,
  type ChartConfiguration,
  type ScriptableContext,
  type TooltipItem,
} from 'chart.js';
import ChartDataLabels from 'chartjs-plugin-datalabels';
import annotationPlugin from 'chartjs-plugin-annotation';

Chart.register(LineController, BarController, DoughnutController, LineElement, PointElement, BarElement, ArcElement, LinearScale, CategoryScale, Filler, Tooltip, ChartDataLabels, annotationPlugin);
Chart.defaults.plugins.datalabels = { ...Chart.defaults.plugins.datalabels, display: false };

const PALETTE = {
  ink: '#111111',
  context: '#9aa0a8',
  soft: '#e6e8eb',
  grid: 'rgba(17,17,17,0.07)',
  axis: '#5b6068',
  accent: '#f24646',
  up: '#15803d',
  down: '#c62828',
  pointBorder: '#fff',
};

/** Pull chart inks from Pulse CSS tokens so light/dark toggles recolor every series. */
export function syncChartPalette(root: HTMLElement = document.documentElement): void {
  const styles = getComputedStyle(root.querySelector('.pulse-app') ?? root);
  const read = (name: string, fallback: string) => {
    const value = styles.getPropertyValue(name).trim();
    return value || fallback;
  };
  PALETTE.ink = read('--pulse-chart-ink', PALETTE.ink);
  PALETTE.context = read('--pulse-chart-context', PALETTE.context);
  PALETTE.soft = read('--pulse-chart-soft', PALETTE.soft);
  PALETTE.grid = read('--pulse-chart-grid', PALETTE.grid);
  PALETTE.axis = read('--pulse-chart-axis', PALETTE.axis);
  PALETTE.accent = read('--pulse-accent', PALETTE.accent);
  PALETTE.up = read('--pulse-up', PALETTE.up);
  PALETTE.down = read('--pulse-down', PALETTE.down);
  PALETTE.pointBorder = read('--pulse-chart-point-border', PALETTE.pointBorder);
  Chart.defaults.color = PALETTE.axis;
}

/** Font sizes in px, set per breakpoint before a screen renders. */
const TEXT = { axis: 13, label: 14 };

export function setChartText(axis: number, label: number): void {
  TEXT.axis = axis + 1;
  TEXT.label = label + 1;
}

export type Point = { x: string; y: number; high?: number };
type Format = (n: number) => string;

/* ============================================================
 * Helpers
 * ============================================================ */

function esc(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Escapes a figure and marks its magnitude suffix (M, B, T) for the accent colour. */
export function magnitude(value: string): string {
  return esc(value).replace(/(\d)([MBT])(?![A-Za-z])/g, '$1<span class="pulse-mag">$2</span>');
}

function fontFamily(): string {
  // Chart HTML can be built without a browser (tests, server rendering); the real font is applied when the chart mounts.
  if (typeof getComputedStyle !== 'function' || typeof document === 'undefined') return 'system-ui';
  return getComputedStyle(document.documentElement).getPropertyValue('--font-sans').trim() || 'system-ui';
}

let measureCtx: CanvasRenderingContext2D | null | undefined;

/** Measured width in the page's sans font, so label space is reserved exactly. */
function textWidth(text: string, size: number, weight = 400): number {
  if (measureCtx === undefined) measureCtx = document.createElement('canvas').getContext('2d');
  if (!measureCtx) return text.length * size * 0.62;
  measureCtx.font = `${weight} ${size}px ${fontFamily()}`;
  return measureCtx.measureText(text).width;
}

/** "€365B" + "€373B" → "€365–373B": one unit, one range. */
function rangeText(format: Format, lo: number, hi: number): string {
  return `${format(lo).replace(/[^\d.,]+$/, '')}–${format(hi).replace(/^[^\d.,]+/, '')}`;
}

/** Splits a category label onto two lines when it is wider than its slot. */
function wrapLabel(text: string, size: number, max: number): string | string[] {
  if (textWidth(text, size) <= max || !text.includes(' ')) return text;
  const words = text.split(' ');
  let best: string[] = [text];
  let bestWidth = Infinity;
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const w = Math.max(...lines.map(l => textWidth(l, size)));
    if (w < bestWidth) { best = lines; bestWidth = w; }
  }
  return best;
}

const font = (size: number, weight = 400) => ({ size, weight, family: fontFamily() });

function tooltip(label: (value: number, index: number) => string) {
  return {
    backgroundColor: PALETTE.ink,
    titleColor: '#fff',
    bodyColor: '#fff',
    titleFont: font(TEXT.label, 600),
    bodyFont: font(TEXT.label),
    padding: 10,
    cornerRadius: 10,
    displayColors: false,
    callbacks: { label: (ctx: TooltipItem<'line' | 'bar'>) => label(Number(ctx.parsed[ctx.chart.options.indexAxis === 'y' ? 'x' : 'y']), ctx.dataIndex) },
  };
}

/** Bars and points appear left to right. */
const leftToRight = { delay: (ctx: { type: string; mode: string; dataIndex: number }) => (ctx.type === 'data' && ctx.mode === 'default' ? ctx.dataIndex * 70 : 0) };

/* ============================================================
 * Slots — HTML now, Chart.js instance when visible
 * ============================================================ */

type Build = (width: number) => ChartConfiguration;
/** Builders survive dispose so tab remounts can hydrate existing canvas slots. */
const builds = new Map<string, Build>();
const pending = new Map<string, Build>();
let slotSeq = 0;

function slot(kind: string, height: number, ariaLabel: string, build: Build, toggle = false): string {
  const id = `pulse-chart-${++slotSeq}`;
  builds.set(id, build);
  pending.set(id, build);
  return `${toggle?`<div class="pulse-chart-switch" role="group" aria-label="Historical chart type"><button type="button" data-chart-type="bar" data-chart-target="${id}" aria-pressed="false">Bar</button><button type="button" data-chart-type="line" data-chart-target="${id}" aria-pressed="true">Line</button></div>`:''}<div class="pulse-canvas pulse-canvas--${kind}" style="height:${Math.round(height)}px"><canvas data-chart-slot="${id}" role="img" aria-label="${esc(ariaLabel)}"></canvas></div>`;
}

function resolveBuild(id: string): Build | undefined {
  return pending.get(id) ?? builds.get(id);
}

export function mountPulseCharts(root: HTMLElement): () => void {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  Chart.defaults.font.family = fontFamily();
  Chart.defaults.color = PALETTE.axis;
  Chart.defaults.animation = reduced ? false : { duration: 700, easing: 'easeOutQuart' };
  // Area fills are CanvasGradients, which Chart.js cannot interpolate; stopping such a colour animation mid-way
  // (a re-render destroys the chart) throws "this._fn is not a function". Shapes still animate; colours switch instantly.
  (Chart.defaults.animations as unknown as Record<string, unknown>).colors = false;

  const charts: Chart[] = [];
  const builders = new Map<HTMLCanvasElement, Build>();
  const create = (canvas: HTMLCanvasElement) => {
    const id = canvas.dataset.chartSlot ?? '';
    const build = resolveBuild(id);
    if (!build || Chart.getChart(canvas)) return;
    builders.set(canvas, build);
    pending.delete(id);
    charts.push(new Chart(canvas, build(canvas.parentElement?.clientWidth ?? 300)));
  };
  const hydrate = () => {
    root.querySelectorAll<HTMLCanvasElement>('canvas[data-chart-slot]').forEach(canvas => {
      if (canvas.closest('[hidden]')) return;
      if (Chart.getChart(canvas)) {
        Chart.getChart(canvas)!.resize();
        return;
      }
      create(canvas);
    });
  };
  const observer = new IntersectionObserver(entries => entries.forEach(entry => {
    if (!entry.isIntersecting) return;
    observer.unobserve(entry.target);
    create(entry.target as HTMLCanvasElement);
  }), { rootMargin: '0px 0px 20% 0px' });
  root.querySelectorAll<HTMLCanvasElement>('canvas[data-chart-slot]').forEach(c => observer.observe(c));
  hydrate();

  const switchType=(event:Event)=>{
    const button=(event.target as Element).closest<HTMLButtonElement>('[data-chart-type]');
    if(!button)return;
    const canvas=root.querySelector<HTMLCanvasElement>(`canvas[data-chart-slot="${button.dataset.chartTarget}"]`);
    if(!canvas)return;
    if(!builders.has(canvas))create(canvas);
    const build=builders.get(canvas)??resolveBuild(button.dataset.chartTarget??'');if(!build)return;
    builders.set(canvas,build);
    Chart.getChart(canvas)?.destroy();
    const config=build(canvas.parentElement?.clientWidth??300);
    if(button.dataset.chartType==='bar'){
      config.type='bar';
      config.data.datasets=config.data.datasets.map(d=>({data:d.data,type:'bar' as const,backgroundColor:config.data.labels?.map((_,i)=>i===config.data.labels!.length-1?PALETTE.accent:PALETTE.ink),borderWidth:0,borderRadius:4}));
      if(config.options?.scales){
        const axes=config.options.scales;
        config.options.scales={x:axes.x,y:{type:'linear',beginAtZero:true,ticks:{color:PALETTE.axis,callback:axes.y?.ticks?.callback},grid:{color:PALETTE.grid}}};
      }
    }
    charts.push(new Chart(canvas,config));
    button.parentElement?.querySelectorAll<HTMLButtonElement>('button').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
  };
  root.addEventListener('click',switchType);
  return () => {
    root.removeEventListener('click',switchType);
    observer.disconnect();
    charts.forEach(c => c.destroy());
    // Keep `builds` so existing canvas slots can remount after tab changes.
    for (const id of pending.keys()) if (!root.querySelector(`canvas[data-chart-slot="${id}"]`)) pending.delete(id);
  };
}

/** Create or resize charts in newly visible panels without regenerating HTML. */
export function hydratePulseCharts(root: HTMLElement): void {
  root.querySelectorAll<HTMLCanvasElement>('canvas[data-chart-slot]').forEach(canvas => {
    if (canvas.closest('[hidden]')) return;
    const existing = Chart.getChart(canvas);
    if (existing) { existing.resize(); return; }
    const build = resolveBuild(canvas.dataset.chartSlot ?? '');
    if (!build) return;
    pending.delete(canvas.dataset.chartSlot ?? '');
    new Chart(canvas, build(canvas.parentElement?.clientWidth ?? 300));
  });
}

/* ============================================================
 * LINE — trends over time
 * ============================================================ */

export interface LineChartOptions {
  /** Compact, accessible KPI history using the same Chart.js renderer. */
  historical?: boolean;
  /** Display text for a period ('2026-10' → 'Oct ’26') on the axis and in the hover box; sorting still uses the period. */
  periodLabel?: (period: string) => string;
  sparkline?: boolean;
  connect?: boolean;
  /** One approval per adjacent category pair; null periods remain true gaps. */
  connectedIntervals?: boolean[];
  forecastFrom?: number;
  data: Point[];
  height?: number;
  color?: string;
  /** Full category axis; missing periods stay visible as gaps the line bridges. */
  categories?: string[];
  format: Format;
  /** Axis tick format when ticks need less precision than the labelled values. */
  tickFormat?: Format;
  ariaLabel: string;
}

/** Chronological rank so “Latest” is the newest period, not the last array entry. */
function periodRank(label: string): number {
  const quarter = label.match(/^(\d{4})-Q([1-4])$/i);
  if (quarter) return Number(quarter[1]) * 100 + Number(quarter[2]) * 3;
  const month = label.match(/^(\d{4})-(\d{2})$/);
  if (month) return Number(month[1]) * 100 + Number(month[2]);
  const year = Number(label.slice(0, 4));
  return Number.isFinite(year) ? year * 100 : 0;
}

/** Soft vertical fade under a line, in the series ink, so it works in light and dark themes. */
function areaFill(color: string) {
  return (ctx: ScriptableContext<'line'>) => {
    const { chart } = ctx, area = chart.chartArea;
    const hex = color.match(/^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i);
    if (!area || !hex) return 'rgba(17,17,17,0.05)';
    const rgb = hex.slice(1).map(h => parseInt(h, 16)).join(',');
    const g = chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
    g.addColorStop(0, `rgba(${rgb},0.12)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    return g;
  };
}

export function lineChart(options: LineChartOptions): string {
  const { height = 260, color = PALETTE.ink, categories, format, tickFormat = format, ariaLabel } = options;
  const data = options.historical
    ? options.data.slice().sort((a, b) => periodRank(a.x) - periodRank(b.x) || a.x.localeCompare(b.x))
    : options.data;
  const labels = categories ?? data.map(d => d.x);
  const values = labels.map(l => data.find(d => d.x === l)?.y ?? null);
  const last = data.reduce((best, d, i) => (periodRank(d.x) >= periodRank(data[best].x) ? i : best), 0);
  const peak = data.reduce((best, d, i) => (d.y > data[best].y ? i : best), 0);
  const lastAt = labels.indexOf(data[last].x);

  const callout = (kind: string, i: number, dot: string) =>
    `<div class="pulse-callout"><dt><span class="pulse-callout__dot" style="background:${dot}" aria-hidden="true"></span>${kind} · ${esc(options.periodLabel ? options.periodLabel(data[i].x) : data[i].x)}</dt><dd>${magnitude(format(data[i].y))}</dd></div>`;
  const callouts = `<dl class="pulse-callouts">${callout('Latest', last, PALETTE.accent)}${peak !== last ? callout('Peak', peak, color) : ''}</dl>`;

  return `<div class="pulse-line">${options.sparkline ? '' : callouts}${slot('line', height, ariaLabel, () => ({
    type: 'line',
    data: {
      labels,
      datasets: [{
        data: values,
        showLine: options.connect !== false,
        borderColor: color,
        borderWidth: 2.5,
        spanGaps: false,
        segment: { borderDash: ctx => options.forecastFrom !== undefined && ctx.p1DataIndex >= options.forecastFrom ? [5, 4] : [], borderWidth: ctx => options.connectedIntervals?.[ctx.p0DataIndex] === false ? 0 : 2.5 },
        fill: options.sparkline || options.connect === false ? false : 'start',
        backgroundColor: areaFill(color),
        // Only the latest point is marked; unconnected series keep every point so nothing is implied between them.
        pointRadius: (ctx: ScriptableContext<'line'>) => (ctx.dataIndex === lastAt ? 5 : options.connect === false || options.connectedIntervals?.includes(false) ? 3 : 0),
        pointHoverRadius: 5,
        pointBackgroundColor: (ctx: ScriptableContext<'line'>) => (ctx.dataIndex === lastAt ? PALETTE.accent : color),
        pointBorderColor: '#fff',
        pointBorderWidth: (ctx: ScriptableContext<'line'>) => (ctx.dataIndex === lastAt ? 2 : 0),
        clip: false,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      layout: { padding: { top: 10, right: 10 } },
      scales: {
        x: { display: !options.sparkline, grid: { display: false }, border: { display: false }, ticks: { font: font(Math.min(TEXT.axis, 12)), color: PALETTE.context, maxRotation: 0, autoSkipPadding: 24, maxTicksLimit: 6, ...(options.periodLabel ? { callback: (_: unknown, i: number) => options.periodLabel!(String(labels[i])) } : {}) } },
        y: { display: !options.sparkline, grid: { color: PALETTE.grid }, border: { display: false, dash: [3, 4] }, ticks: { font: font(Math.min(TEXT.axis, 12)), color: PALETTE.context, maxTicksLimit: 4, padding: 10, callback: v => tickFormat(Number(v)) } },
      },
      plugins: { tooltip: { ...tooltip(v => format(v)), ...(options.periodLabel ? { callbacks: { ...tooltip(v => format(v)).callbacks, title: (items: TooltipItem<'line' | 'bar'>[]) => options.periodLabel!(String(labels[items[0]?.dataIndex ?? 0])) } } : {}) } },
    },
  }), options.historical===true && options.connect!==false)}</div>`;
}

/* ============================================================
 * BAR — compare categories (horizontal) or periods (vertical)
 * ============================================================ */

export interface BarChartOptions {
  data: Point[];
  height?: number;
  color?: string;
  colors?: string[];
  horizontal?: boolean;
  reference?: { value: number; label: string };
  format: Format;
  ariaLabel: string;
}

export function barChart(options: BarChartOptions): string {
  const { data, color = PALETTE.ink, colors, horizontal = false, reference, format, ariaLabel } = options;
  const valueText = (d: Point) => (d.high !== undefined ? rangeText(format, d.y, d.high) : format(d.y));
  const maxV = Math.max(...data.map(d => d.high ?? d.y), reference?.value ?? 0);
  const fills = colors ?? data.map(() => color);
  const valueLabels = {
    display: true,
    anchor: 'end' as const,
    align: 'end' as const,
    offset: 6,
    color: PALETTE.ink,
    font: font(TEXT.label, 600),
    formatter: (_: unknown, ctx: { dataIndex: number }) => valueText(data[ctx.dataIndex]),
  };

  if (horizontal) {
    const valueW = Math.max(...data.map(d => textWidth(valueText(d), TEXT.label, 600))) + 14;
    const rowH = Math.max(TEXT.label * 2.9, 40);
    const legend = reference
      ? `<ul class="pulse-legend"><li><span class="pulse-legend__ref" aria-hidden="true"></span>${esc(reference.label)}</li></ul>`
      : '';
    return `${legend}${slot('bar-h', rowH * data.length + 8, ariaLabel, width => ({
      type: 'bar',
      data: {
        labels: data.map(d => wrapLabel(d.x, TEXT.label, width * 0.34)),
        datasets: [{ data: data.map(d => d.y), backgroundColor: fills, borderRadius: 4, barPercentage: 0.72, categoryPercentage: 0.9, datalabels: { ...valueLabels, backgroundColor: 'rgba(255,255,255,0.9)', borderRadius: 3, padding: { left: 3, right: 3, top: 1, bottom: 1 } } }],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        animation: leftToRight,
        layout: { padding: { right: valueW } },
        scales: {
          x: { display: false, beginAtZero: true, max: maxV },
          y: { grid: { display: false }, border: { display: false }, ticks: { font: font(TEXT.label), color: PALETTE.ink, padding: 10 } },
        },
        plugins: {
          tooltip: tooltip((v, i) => `${data[i].x}: ${valueText(data[i])}`),
          annotation: reference
            ? { annotations: { ref: { type: 'line', drawTime: 'beforeDatasetsDraw', scaleID: 'x', value: reference.value, borderColor: PALETTE.axis, borderWidth: 1.5, borderDash: [4, 4] } } }
            : undefined,
        },
      },
    }))}`;
  }

  const hasRange = data.some(d => d.high !== undefined);
  return slot('bar-v', options.height ?? 280, ariaLabel, width => ({
    type: 'bar',
    data: {
      labels: data.map(d => wrapLabel(d.x, TEXT.axis, width / data.length - 12)),
      datasets: [
        {
          data: data.map(d => d.y),
          backgroundColor: fills,
          borderRadius: hasRange ? 0 : 6,
          borderSkipped: 'start',
          maxBarThickness: 96,
          datalabels: { ...valueLabels, display: (ctx: { dataIndex: number }) => data[ctx.dataIndex].high === undefined },
        },
        ...(hasRange ? [{
          data: data.map(d => (d.high !== undefined ? d.high - d.y : 0)),
          backgroundColor: 'rgba(242,70,70,0.28)',
          borderColor: PALETTE.accent,
          borderWidth: 1.5,
          borderRadius: 4,
          maxBarThickness: 96,
          datalabels: { ...valueLabels, display: (ctx: { dataIndex: number }) => data[ctx.dataIndex].high !== undefined },
        }] : []),
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: leftToRight,
      layout: { padding: { top: TEXT.label * 2 } },
      scales: {
        x: { stacked: true, grid: { display: false }, border: { color: PALETTE.soft }, ticks: { font: font(TEXT.axis), color: PALETTE.ink, maxRotation: 0, autoSkip: false } },
        y: { stacked: true, display: false, beginAtZero: true, max: maxV },
      },
      plugins: { tooltip: { ...tooltip((v, i) => valueText(data[i])), filter: item => item.datasetIndex === 0 } },
    },
  }));
}

/* ============================================================
 * DONUT — parts of a whole
 * ============================================================ */

export interface ShareChartOptions {
  data: Array<{ label: string; value: number; color: string }>;
  format: Format;
  ariaLabel: string;
  center: { value: string; label: string };
}

export function shareChart(options: ShareChartOptions): string {
  const { data, format, ariaLabel, center } = options;
  const total = data.reduce((sum, d) => sum + d.value, 0);
  const pctOf = (v: number) => `${Math.round((v / total) * 100)}%`;
  const alreadyPercent = Math.abs(total - 100) < 0.5;
  const legend = data
    .map(d => `<li><span class="pulse-share__swatch" style="background:${d.color}" aria-hidden="true"></span><span class="pulse-share__label">${esc(d.label)}</span><span class="pulse-share__value">${magnitude(format(d.value))}</span><span class="pulse-share__pct">${alreadyPercent ? '' : pctOf(d.value)}</span></li>`)
    .join('');
  const donut = slot('donut', 220, ariaLabel, () => ({
    type: 'doughnut',
    data: { labels: data.map(d => d.label), datasets: [{ data: data.map(d => d.value), backgroundColor: data.map(d => d.color), borderColor: '#fff', borderWidth: 3, hoverOffset: 6 }] },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '70%',
      layout: { padding: 6 },
      plugins: { tooltip: { ...tooltip(v => `${format(v)} · ${pctOf(v)}`), callbacks: { label: ctx => `${format(Number(ctx.parsed))} · ${pctOf(Number(ctx.parsed))}` } } },
    },
  }));
  return `<div class="pulse-share">
    <div class="pulse-donut">${donut}<p class="pulse-donut__center" aria-hidden="true"><span class="pulse-donut__value">${magnitude(center.value)}</span><span class="pulse-donut__label">${esc(center.label)}</span></p></div>
    <ul class="pulse-share__legend">${legend}</ul>
  </div>`;
}

/* ============================================================
 * DUMBBELL — change between two points in time, per category
 * ============================================================ */

export interface DumbbellOptions {
  rows: Array<{ label: string; from: number; to: number }>;
  fromLabel: string;
  toLabel: string;
  highlight?: string;
  format: Format;
  ariaLabel: string;
}

export function dumbbellChart(options: DumbbellOptions): string {
  const { rows, fromLabel, toLabel, highlight, format, ariaLabel } = options;
  const changeOf = (r: { from: number; to: number }) => {
    const c = Math.round((r.to / r.from - 1) * 100);
    return `${c > 0 ? '+' : c < 0 ? '−' : ''}${Math.abs(c)}%`;
  };
  const strong = rows.map(r => r.label === highlight);
  const legend = `<ul class="pulse-legend">
    <li><span class="pulse-legend__dot pulse-legend__dot--hollow" aria-hidden="true"></span>${esc(fromLabel)}</li>
    <li><span class="pulse-legend__dot" aria-hidden="true"></span>${esc(toLabel)}</li>
    <li class="pulse-legend__note">Right: ${esc(toLabel)} and change since ${esc(fromLabel)}</li>
  </ul>`;
  const point = { type: 'line' as const, showLine: false, pointRadius: 7, pointHoverRadius: 8, clip: false as const };
  const rowH = Math.max(TEXT.label * 3.4, 52);
  const maxV = Math.max(...rows.flatMap(r => [r.from, r.to]));
  const names = rows.map((r, i) => `<li${strong[i] ? ' class="is-strong"' : ''}>${esc(r.label)}</li>`).join('');
  const values = rows
    .map(r => `<li><strong>${magnitude(format(r.to))}</strong><span data-direction="${r.to >= r.from ? 'up' : 'down'}">${changeOf(r)}</span></li>`)
    .join('');

  // Names and values are HTML columns on the same fixed row height as the plot, so text never clips.
  return `<div class="pulse-dumbbell">${legend}<div class="pulse-dumbbell__grid" style="--row:${Math.round(rowH)}px">
    <ul class="pulse-dumbbell__names" aria-hidden="true">${names}</ul>
    ${slot('dumbbell', rowH * rows.length, ariaLabel, () => ({
    type: 'bar',
    data: {
      labels: rows.map(r => r.label),
      datasets: [
        { data: rows.map(r => [Math.min(r.from, r.to), Math.max(r.from, r.to)]), backgroundColor: strong.map(s => (s ? PALETTE.accent : '#c3c7cc')), barThickness: 4, borderRadius: 2, borderSkipped: false },
        { ...point, label: fromLabel, data: rows.map(r => r.from), pointBackgroundColor: PALETTE.pointBorder, pointBorderColor: PALETTE.context, pointBorderWidth: 2.5 },
        { ...point, label: toLabel, data: rows.map(r => r.to), pointBackgroundColor: strong.map(s => (s ? PALETTE.accent : PALETTE.ink)), pointBorderColor: PALETTE.pointBorder, pointBorderWidth: 2 },
      ],
    } as ChartConfiguration['data'],
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      animation: leftToRight,
      interaction: { mode: 'index', intersect: false, axis: 'y' },
      layout: { padding: { left: 10, right: 10 } },
      scales: {
        x: { display: false, beginAtZero: true, max: maxV * 1.04 },
        y: { display: false },
      },
      plugins: {
        tooltip: {
          ...tooltip(v => format(v)),
          filter: item => item.datasetIndex > 0,
          callbacks: { label: ctx => `${ctx.dataset.label}: ${format(Number(ctx.parsed.x))}` },
        },
      },
    },
  }))}
    <ul class="pulse-dumbbell__values" aria-hidden="true">${values}</ul>
  </div></div>`;
}

/* ============================================================
 * MICROCHARTS — compact visuals inside KPI tiles
 * ============================================================ */

const microOptions = {
  responsive: true,
  maintainAspectRatio: false,
  layout: { padding: { top: 6, right: 6, bottom: 2, left: 2 } },
  interaction: { mode: 'index' as const, intersect: false },
};

function rangeCaption(first: string, last: string): string {
  return `<span class="pulse-micro__range" aria-hidden="true"><span>${esc(first)}</span><span>${esc(last)}</span></span>`;
}

/** Trend line with the latest point marked; labels give the time span. */
export function microLine(options: { data: Point[]; categories?: string[]; format: Format; ariaLabel: string }): string {
  const { data, categories, format, ariaLabel } = options;
  const labels = categories ?? data.map(d => d.x);
  const values = labels.map(l => data.find(d => d.x === l)?.y ?? null);
  const lastAt = labels.indexOf(data[data.length - 1].x);
  return `<div class="pulse-micro">${slot('micro', 56, ariaLabel, () => ({
    type: 'line',
    data: {
      labels,
      datasets: [{
        data: values,
        spanGaps: true,
        borderColor: PALETTE.ink,
        borderWidth: 2,
        fill: 'start',
        backgroundColor: 'rgba(17,17,17,0.06)',
        pointRadius: (ctx: ScriptableContext<'line'>) => (ctx.dataIndex === lastAt ? 4 : 0),
        pointHoverRadius: 4,
        pointBackgroundColor: PALETTE.accent,
        pointBorderColor: '#fff',
        pointBorderWidth: 1.5,
        clip: false,
      }],
    },
    options: { ...microOptions, scales: { x: { display: false }, y: { display: false, grace: '12%' } }, plugins: { tooltip: tooltip(v => format(v)) } },
  }))}${rangeCaption(data[0].x, data[data.length - 1].x)}</div>`;
}

/** Period bars, latest bar in the accent; a forecast range shows as a lighter cap. */
export function microBars(options: { data: Point[]; format: Format; ariaLabel: string }): string {
  const { data, format, ariaLabel } = options;
  const last = data.length - 1;
  const hasRange = data.some(d => d.high !== undefined);
  return `<div class="pulse-micro">${slot('micro', 56, ariaLabel, () => ({
    type: 'bar',
    data: {
      labels: data.map(d => d.x),
      datasets: [
        { data: data.map(d => d.y), backgroundColor: data.map((_, i) => (i === last ? PALETTE.accent : '#c9cdd3')), borderRadius: hasRange ? 0 : 3, borderSkipped: 'start', barPercentage: 0.7 },
        ...(hasRange ? [{ data: data.map(d => (d.high !== undefined ? d.high - d.y : 0)), backgroundColor: 'rgba(242,70,70,0.3)', borderRadius: 3, barPercentage: 0.7 }] : []),
      ],
    },
    options: {
      ...microOptions,
      animation: leftToRight,
      scales: { x: { display: false, stacked: true }, y: { display: false, stacked: true, beginAtZero: true } },
      plugins: { tooltip: { ...tooltip((v, i) => (data[i].high !== undefined ? rangeText(format, data[i].y, data[i].high) : format(data[i].y))), filter: item => item.datasetIndex === 0 } },
    },
  }))}${rangeCaption(data[0].x, data[last].x)}</div>`;
}

/** Half-circle gauge for a share of a whole (0–100%). */
export function microGauge(options: { value: number; ariaLabel: string }): string {
  const { value, ariaLabel } = options;
  return `<div class="pulse-micro pulse-micro--gauge">${slot('gauge', 72, ariaLabel, () => ({
    type: 'doughnut',
    data: { datasets: [{ data: [value, 100 - value], backgroundColor: [PALETTE.accent, PALETTE.soft], borderWidth: 0, borderRadius: 4 }] },
    options: { responsive: true, maintainAspectRatio: false, rotation: -90, circumference: 180, cutout: '74%', events: [], plugins: { tooltip: { enabled: false } } },
  }))}${rangeCaption('0%', '100%')}</div>`;
}

/* ============================================================
 * KPI TILE
 * ============================================================ */

export interface KpiTileOptions {
  label: string;
  value: string;
  change?: string;
  changeDirection?: 'up' | 'down' | 'flat';
  chart?: string;
  source?: string;
  href?: string;
  /** Pre-built, decorative geography mark shown before the label. */
  flag?: string;
}

/** Direction is shown with an arrow and words as well as colour. */
export function kpiTile(options: KpiTileOptions): string {
  const { label, value, change, changeDirection = 'flat', chart, source, href, flag = '' } = options;
  const arrow = changeDirection === 'up' ? '↑' : changeDirection === 'down' ? '↓' : '→';
  const tag = href ? 'a' : 'article';
  return `
<${tag} class="pulse-kpi"${href ? ` href="${esc(href)}"` : ''}>
  <span class="pulse-kpi__label">${flag}${esc(label)}</span>
  <span class="pulse-kpi__value">${magnitude(value)}</span>
  ${change ? `<span class="pulse-kpi__change" data-direction="${changeDirection}"><span class="pulse-kpi__arrow" aria-hidden="true">${arrow}</span>${esc(change)}</span>` : ''}
  ${chart ? `<div class="pulse-kpi__chart">${chart}</div>` : ''}
  ${source ? `<span class="pulse-kpi__source">${esc(source)}</span>` : ''}
</${tag}>`;
}

/* ============================================================
 * TOOLTIP — shared element for glossary terms.
 * Hover, keyboard focus and tap all work; Escape dismisses (WCAG 1.4.13).
 * ============================================================ */

export function wirePulseTooltips(root: HTMLElement): () => void {
  const tip = document.createElement('div');
  tip.className = 'pulse-tip';
  tip.id = 'pulse-tip';
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  document.body.appendChild(tip);

  let current: Element | null = null;
  const show = (target: Element) => {
    const text = (target as HTMLElement).dataset.tip;
    if (!text) return;
    current = target;
    tip.textContent = text;
    tip.hidden = false;
    const rect = target.getBoundingClientRect();
    const w = tip.offsetWidth;
    const h = tip.offsetHeight;
    const left = Math.min(Math.max(8, rect.left + rect.width / 2 - w / 2), window.innerWidth - w - 8);
    const above = rect.top - h - 10;
    tip.style.left = `${left}px`;
    tip.style.top = `${above > 80 ? above : rect.bottom + 10}px`;
  };
  const hide = () => { tip.hidden = true; current = null; };
  const onScroll = () => { if (current && current === document.activeElement) show(current); else hide(); };
  const targetOf = (event: Event) => (event.target as Element | null)?.closest?.('[data-tip]') ?? null;

  const onOver = (e: Event) => { const t = targetOf(e); if (t) show(t); };
  const onOut = (e: Event) => { if (targetOf(e)) hide(); };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') hide(); };

  root.addEventListener('pointerover', onOver);
  root.addEventListener('pointerout', onOut);
  root.addEventListener('focusin', onOver);
  root.addEventListener('focusout', onOut);
  document.addEventListener('keydown', onKey);
  window.addEventListener('scroll', onScroll, { passive: true, capture: true });

  return () => {
    root.removeEventListener('pointerover', onOver);
    root.removeEventListener('pointerout', onOut);
    root.removeEventListener('focusin', onOver);
    root.removeEventListener('focusout', onOut);
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('scroll', onScroll, { capture: true });
    tip.remove();
  };
}

export const CHART_COLORS = PALETTE;
