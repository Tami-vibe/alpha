// Original u4/VL noise, tiles, transitions and wave mathematics.
const qd: any = { cmp: { key: "cmp", label: ">/<", name: "Greater and less than", t: ">", f: "<", tc: "#0000ff", fc: "#ffffff", scale: .0022 }, plus: { key: "plus", label: "+/-", name: "Plus and minus", t: "+", f: "-", tc: "#ff0000", fc: "#000000", scale: .0065 }, bin: { key: "bin", label: "0/1", name: "Zero and one", t: "1", f: "0", tc: "#ffffff", fc: "#000000", scale: .016 } };
const Yc = ["cmp", "plus", "bin"];
const UL = (n: any) => n < 600 ? 22 : n < 1400 ? 28 : 32;
function pfe(n: any) {
    let e = n >>> 0;
    return () => {
        e = e + 1831565813 >>> 0;
        let t = Math.imul(e ^ e >>> 15, e | 1);
        return t ^= t + Math.imul(t ^ t >>> 7, t | 61), ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
}
const s4 = (n: any) => n * n * n * (n * (n * 6 - 15) + 10);
const rp = (n: any, e: any, t: any) => e + n * (t - e);
function Xd(n: any, e: any, t: any, a: any) {
    let i = n & 15, r = i < 8 ? e : t, o = i < 4 ? t : i === 12 || i === 14 ? e : a;
    return (i & 1 ? -r : r) + (i & 2 ? -o : o);
}
function cX(n: any) {
    let e = pfe(n), t = Array.from({ length: 256 }, (r: any, o: any) => o);
    for (let r = 255; r > 0; r--) {
        let o = Math.floor(e() * (r + 1));
        [t[r], t[o]] = [t[o], t[r]];
    }
    let a = new Uint8Array(512);
    for (let r = 0; r < 512; r++)
        a[r] = t[r & 255];
    let i = (r: any, o: any, s: any) => {
        let c = Math.floor(r) & 255, f = Math.floor(o) & 255, d = Math.floor(s) & 255;
        r -= Math.floor(r), o -= Math.floor(o), s -= Math.floor(s);
        let p = s4(r), h = s4(o), m = s4(s), v = a[c] + f, x = a[v] + d, b = a[v + 1] + d, g = a[c + 1] + f, S = a[g] + d, _ = a[g + 1] + d;
        return rp(m, rp(h, rp(p, Xd(a[x], r, o, s), Xd(a[S], r - 1, o, s)), rp(p, Xd(a[b], r, o - 1, s), Xd(a[_], r - 1, o - 1, s))), rp(h, rp(p, Xd(a[x + 1], r, o, s - 1), Xd(a[S + 1], r - 1, o, s - 1)), rp(p, Xd(a[b + 1], r, o - 1, s - 1), Xd(a[_ + 1], r - 1, o - 1, s - 1))));
    };
    return (r: any, o: any, s: any) => {
        let c = 0, f = .5, d = 1;
        for (let h = 0; h < 4; h++)
            c += f * i(r * d, o * d, s * d), f *= .5, d *= 2;
        let p = .5 + c * .82;
        return p < 0 ? 0 : p > 1 ? 1 : p;
    };
}
const mfe = .9;
const gfe = 2200;
const vfe = 1150;
const yfe = (n: any) => n < .5 ? 4 * n ** 3 : 1 - (-2 * n + 2) ** 3 / 2;
const xfe = (n: any, e: any) => {
    let t = Math.sin(n * 12.9898 + e * 78.233) * 43758.5453;
    return t - Math.floor(t);
};
const VL = class {
    constructor(e: any, t: any, a: any, i: any = .6, r: any = 7) {
        this.canvas = e;
        let o = e.getContext("2d", { alpha: !1 });
        if (!o)
            throw new Error("2D canvas unavailable");
        this.ctx = o, this.noise = cX(r), this.mode = qd[t], this.cell = a, this.speed = i, this.t = 0, this.resize();
    }
    canvas: any;
    ctx: any;
    noise: any;
    tiles: any = new Map;
    nextTile: any = 0;
    drawn: any = new Int32Array(0);
    dpr: any = 1;
    w: any = 1;
    h: any = 1;
    cell: any;
    cp: any = 1;
    cols: any = 1;
    rows: any = 1;
    ox: any = 0;
    oy: any = 0;
    prev: any = null;
    sweepStart: any = 0;
    mix: any = 1;
    ripples: any = [];
    mode: any;
    t: any;
    speed: any;
    frozen: any = !1;
    font: any = "monospace";
    resize() {
        let e = this.canvas.getBoundingClientRect();
        this.dpr = Math.min(window.devicePixelRatio || 1, 2), this.w = Math.max(1, e.width), this.h = Math.max(1, e.height), this.canvas.width = Math.round(this.w * this.dpr), this.canvas.height = Math.round(this.h * this.dpr), this.grid();
    }
    setCell(e: any) {
        let t = Math.max(8, Math.round(e));
        t !== this.cell && (this.cell = t, this.grid());
    }
    grid() {
        this.cp = Math.max(2, Math.round(this.cell * this.dpr));
        let e = this.cp / this.dpr;
        this.cols = Math.max(1, Math.ceil(this.w / e)), this.rows = Math.max(1, Math.ceil(this.h / e)), this.ox = Math.floor((this.canvas.width - this.cols * this.cp) / 2), this.oy = Math.floor((this.canvas.height - this.rows * this.cp) / 2), this.drawn = new Int32Array(this.cols * this.rows).fill(-1), this.tiles.size > 60 && this.tiles.clear();
    }
    restyle() {
        this.tiles.clear(), this.drawn.fill(-1);
    }
    tile(e: any, t: any) {
        let a = `${e.key}${t ? 1 : 0}${this.cp}`, i = this.tiles.get(a);
        if (i)
            return i;
        let r = Object.assign(document.createElement("canvas"), { tileId: ++this.nextTile });
        r.width = r.height = this.cp;
        let o = r.getContext("2d");
        return o && (o.fillStyle = t ? e.tc : e.fc, o.fillRect(0, 0, this.cp, this.cp), o.fillStyle = t ? e.fc : e.tc, o.font = `500 ${this.cp * .62}px ${this.font}`, o.textAlign = "center", o.textBaseline = "middle", o.fillText(t ? e.t : e.f, this.cp / 2, this.cp * .53)), this.tiles.set(a, r), r;
    }
    setMode(e: any, t: any, a: any = !1) {
        e !== this.mode.key && (this.prev = a ? null : this.mode, this.mode = qd[e], this.mix = a ? 1 : 0, this.sweepStart = t);
    }
    ripple(e: any, t: any, a: any) {
        this.ripples.push({ x: e, y: t, t0: a }), this.ripples.length > 6 && this.ripples.shift();
    }
    get idle() {
        return this.frozen && !this.prev && this.ripples.length === 0;
    }
    frame(e: any, t: any) {
        this.frozen || (this.t += e * this.speed), this.prev && (this.mix = yfe(Math.min(1, (t - this.sweepStart) / vfe)), this.mix >= 1 && (this.prev = null)), this.ripples = this.ripples.filter((c: any) => t - c.t0 < gfe);
        let a = this.cp / this.dpr, i = a * 1.4, r = this.ripples.map((c: any) => ({ x: c.x, y: c.y, rad: (t - c.t0) * mfe })), o = this.ox / this.dpr, s = this.oy / this.dpr;
        for (let c = 0; c < this.rows; c++) {
            let f = s + (c + .5) * a;
            for (let d = 0; d < this.cols; d++) {
                let p = o + (d + .5) * a, h = this.mode;
                this.prev && (d / this.cols * .55 + c / this.rows * .45 + xfe(d, c) * .18) / 1.18 > this.mix && (h = this.prev);
                let m = this.noise(p * h.scale, f * h.scale, this.t) > .5;
                for (let b of r)
                    Math.abs(Math.hypot(p - b.x, f - b.y) - b.rad) < i && (m = !m);
                let v = this.tile(h, m), x = c * this.cols + d;
                this.drawn[x] !== v.tileId && (this.ctx.drawImage(v, this.ox + d * this.cp, this.oy + c * this.cp), this.drawn[x] = v.tileId);
            }
        }
    }
};
const l4 = 150;
const fX = 1800;
const bfe = (n: any) => n >= 1 ? 1 : 1 - 2 ** (-10 * n);
export { VL, qd, Yc, UL, l4, fX, bfe };
