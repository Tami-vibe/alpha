// Mathematical drawing callbacks recovered from assets/app/legacy-app.js.
// Formulas, palettes, counts and absolute animation time retain the original values.
export type Draw = (context: CanvasRenderingContext2D, width: number, height: number, time: number) => void;
const Nae = ['#4776ff', '#9b5cff', '#35e0e8'];
const Oae = new Set([1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377, 610]);
const Cae = ['#4776ff', '#35e0e8', '#9b5cff'];
const h9 = ['#f5f7fa', '#35e0e8', '#4776ff', '#9b5cff', '#22307a'];
const Tae = ['#4776ff', '#9b5cff', '#f24646'], m9 = [.7, .5];
const g9 = () => ({ x: Math.random(), y: Math.random(), life: 60 + Math.random() * 240 });
const _ae = ['#35e0e8', '#4776ff', '#9b5cff'], f9 = 2400;
const r9 = ['#4776ff', '#9b5cff', '#35e0e8', '#f24646'];
const { cos: J2, PI: $2 } = Math;
const bD = (n: any, e: any, t: any, a: any) => {
    let i = e * n / 4;
    return (Math.abs(Math.cos(i)) ** a + Math.abs(Math.sin(i)) ** a) ** (-1 / t);
};
export function phyllotaxis(value: number): Draw {
    const n = value, e = 1100;
    return (i: any, r: any, o: any, s: any) => {
        let c = s / 1e3, f = Math.hypot(r, o) / 2;
        i.clearRect(0, 0, r, o);
        for (let d = 1; d < e; d++) {
            let p = d * n * Math.PI / 180 + c * .03, h = f * Math.sqrt(d / e), m = .5 + .5 * Math.sin(d * .04 - c * 1.2), v = Oae.has(d);
            i.fillStyle = v ? "#f24646" : Nae[d % 3];
            i.globalAlpha = .35 + .65 * m;
            i.beginPath();
            let [x, b] = [r / 2 + Math.cos(p) * h, o / 2 + Math.sin(p) * h];
            i.arc(x, b, v ? 5 : 1.2 + 2.2 * m, 0, 7);
            i.fill();
        }
        i.globalAlpha = 1;
    };
}
export function attractor(value: number): Draw {
    const n = value, e = 26000;
    return (i: any, r: any, o: any, s: any) => {
        let c = s / 9e3, f = 1.6 + .2 * Math.cos(c * .7), [d, p] = [1 + .3 * Math.sin(c * .5), .7], h = Math.min(r, o) / 5.2, [m, v] = [.1, .1];
        i.clearRect(0, 0, r, o);
        i.globalAlpha = .5;
        for (let x = 0; x < e; x++) {
            let b = Math.sin(n * v) + d * Math.cos(n * m);
            v = Math.sin(f * m) + p * Math.cos(f * v);
            m = b;
            i.fillStyle = Cae[x % 3];
            i.fillRect(r / 2 + m * h, o / 2 + v * h, 1, 1);
        }
        i.globalAlpha = 1;
    };
}
export function harmonograph(value: number): Draw {
    const n = value, e = .012;
    return (i: any, r: any, o: any, s: any) => {
        let c = s / 5e3, f = Math.min(r, o) * .42;
        i.clearRect(0, 0, r, o);
        i.lineWidth = 1;
        _ae.forEach((d: any, p: any) => {
            i.strokeStyle = d;
            i.beginPath();
            let h = p * f9 / 3;
            for (let m = h; m <= h + f9 / 3; m++) {
                let v = m * .05, x = Math.exp(-e * v), b = Math.sin(n * v + c) * x, g = Math.sin(v + c * .3) * x;
                i.lineTo(r / 2 + b * f, o / 2 + g * f);
            }
            i.stroke();
        });
    };
}
export function superformula(value: number): Draw {
    const n = value, e = 9;
    return (i: any, r: any, o: any, s: any) => {
        let c = s / 3e3, [f, d] = [.6 + .3 * Math.sin(c), 1.7 + .6 * Math.cos(c * .7)], p = Math.max(bD(0, n, f, d), bD(Math.PI / n, n, f, d)), h = Math.min(r, o) * .44 / p;
        i.clearRect(0, 0, r, o);
        for (let m = 1; m <= e; m++) {
            let v = c * .15 * (m % 2 ? 1 : -1) + m * .12;
            i.strokeStyle = r9[m % r9.length];
            i.globalAlpha = .25 + .75 * m / e;
            i.beginPath();
            for (let x = 0; x <= 360; x++) {
                let b = x * Math.PI / 180, g = bD(b, n, f, d) * h * m / e, S = b + v;
                i.lineTo(r / 2 + Math.cos(S) * g, o / 2 + Math.sin(S) * g);
            }
            i.stroke();
        }
        i.globalAlpha = 1;
    };
}
export function chladni(value: number): Draw {
    const n = value, e = 10;
    return (i: any, r: any, o: any, s: any) => {
        let c = n + 2 + Math.sin(s / 6e3), [f, d] = [Math.ceil(r / e), Math.ceil(o / e)];
        i.clearRect(0, 0, r, o);
        for (let p = 0; p < f * d; p++) {
            let [h, m] = [p % f, Math.floor(p / f)], v = h / f * 2 - 1, x = (m / d * 2 - 1) * (o / r), b = J2(n * $2 * v) * J2(c * $2 * x), g = J2(c * $2 * v) * J2(n * $2 * x), S = Math.floor(Math.abs(b - g) * 16);
            S >= h9.length || (i.fillStyle = h9[S], i.fillRect(h * e, m * e, e - 1, e - 1));
        }
    };
}
export function flow(value: number): Draw {
    const n = 1400, e = value;
    let i = Array.from({ length: n }, g9);
    return (r: any, o: any, s: any, c: any) => {
        let f = c / 4e3;
        r.clearRect(0, 0, o, s);
        r.lineWidth = 1.3;
        i.forEach((d: any) => {
            let [p, h] = [m9[0] - d.x, m9[1] - d.y], m = Math.hypot(p, h), v = Math.sin(d.x * 6 + f) * Math.cos(d.y * 5 - f) * 3.14, x = Math.cos(v) * .0016 + p * e, b = Math.sin(v) * .0016 + h * e;
            r.strokeStyle = Tae[m < .12 ? 2 : m < .3 ? 1 : 0];
            r.globalAlpha = .35 + Math.min(.65, m * 1.6);
            r.beginPath();
            r.moveTo((d.x - x * 14) * o, (d.y - b * 14) * s);
            r.lineTo((d.x += x) * o, (d.y += b) * s);
            r.stroke();
            (m < .012 || --d.life < 0) && Object.assign(d, g9());
        });
        r.globalAlpha = 1;
    };
}
function Bae(n: any, e: any, t: any) {
    let a = Math.sin(n * .07 + t * .5 + 1.7 * Math.sin(e * .09 - t * .31)), i = Math.sin(e * .11 - t * .4 + 1.3 * Math.sin(n * .05 + t * .23));
    return .5 + .25 * a + .25 * i;
}
function Fae(n: any, e: any, t: any, width: any) {
    let a = new Uint8Array(e * t), i = document.createElement("canvas"), r = i.getContext("2d");
    if (!r || !n)
        return a;
    [i.width, i.height] = [e, t];
    let o = width < 560 ? n.split(" ") : n === "Alpha Digital Company" ? ["Alpha Digital", "Company"] : [n], s = getComputedStyle(document.body).fontFamily;
    r.font = `700 100px ${s}`;
    let c = Math.max(...o.map((p: any) => r.measureText(p).width)), f = Math.min(t * .82 / o.length, e * 90 / c);
    r.font = `700 ${f}px ${s}`;
    r.textBaseline = "middle";
    r.textAlign = "center";
    o.forEach((p: any, h: any) => {
        let m = t / 2 + (h - (o.length - 1) / 2) * f * .95;
        r.fillText(p, e / 2, m);
    });
    let d = r.getImageData(0, 0, e, t).data;
    return a.forEach((p: any, h: any) => a[h] = d[h * 4 + 3] > 110 ? 1 : 0), a;
}
const Uae = ["#141a3a", "#22307a", "#4776ff", "#9b5cff", "#f24646"];
function x9(n: any, e: any = .56) {
    let cols = 0, rows = 0, mask = new Uint8Array(0), heat = new Float32Array(0), lastTime = 0;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const hash = (cell: any, tick: any) => {
        const value = Math.sin(cell * 127.1 + tick * 311.7) * 43758.5453;
        return value - Math.floor(value);
    };
    const pointer = (event: any, cellSize: any) => {
        if (still)
            return;
        const bounds = event.currentTarget.getBoundingClientRect();
        const px = (event.clientX - bounds.left) / cellSize, py = (event.clientY - bounds.top) / cellSize;
        const radius = n ? 18 : 4;
        for (let y = Math.max(0, Math.floor(py - radius)); y < Math.min(rows, Math.ceil(py + radius)); y++) {
            for (let x = Math.max(0, Math.floor(px - radius)); x < Math.min(cols, Math.ceil(px + radius)); x++) {
                const distance = Math.hypot(x - px, y - py);
                if (distance >= radius)
                    continue;
                const index = y * cols + x;
                heat[index] = Math.max(heat[index], Math.pow(1 - distance / radius, 1.5) * .85);
            }
        }
    };
    return (ctx: any, width: any, height: any, time: any) => {
        const cell = width < 640 ? 3 : 4, newCols = Math.ceil(width / cell), newRows = Math.ceil(height / cell);
        if (newCols !== cols || newRows !== rows) {
            cols = newCols;
            rows = newRows;
            mask = Fae(n, cols, rows, width);
            heat = new Float32Array(cols * rows);
            ctx.canvas.onpointermove = (event: any) => pointer(event, cell);
            ctx.canvas.onpointerdown = (event: any) => pointer(event, cell);
        }
        const seconds = time / 1000, dt = lastTime ? Math.min((time - lastTime) / 1000, .1) : 1 / 24;
        lastTime = time;
        const decay = Math.exp(-dt * 3.2), tick = Math.floor(seconds * 2);
        ctx.clearRect(0, 0, width, height);
        for (let index = 0; index < heat.length; index++) {
            const x = index % cols, y = Math.floor(index / cols), energy = heat[index];
            const field = Bae(x, y, seconds) * .8 + y / rows * .3;
            const ramp = Math.floor((field + energy - e) * 11);
            ctx.fillStyle = Uae[Math.min(4, ramp)] ?? "#ffffff08";
            if (mask[index] === 1) {
                // Slow travelling light, with sparse boolean changes restricted to glyph cells.
                const wave = .5 + .5 * Math.sin(x * .055 + y * .09 - seconds * .65);
                const signal = hash(index, tick);
                const hover = Math.min(1, energy * 1.6);
                ctx.fillStyle = hover > .18 ? (signal < .32 ? "#ddd6ff" : "#dcecff") : "#f5f7fa";
                ctx.globalAlpha = still ? 1 : ((.94 + .06 * wave) * (signal < .012 ? .72 : 1));
                if (!still && hover > .18 && signal < .09)
                    ctx.globalAlpha *= 1 - hover * .65;
            }
            ctx.fillRect(x * cell, y * cell, cell - .5, cell - .5);
            ctx.globalAlpha = 1;
            heat[index] = energy * decay;
        }
    };
}
export function pixels(value: number): Draw {
    return x9("", value);
}

