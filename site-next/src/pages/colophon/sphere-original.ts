// Original a4 WebGL geometry, shaders, connections and animation mathematics.
import * as THREE from 'three';
const { BufferGeometry: St, BufferAttribute: Lt, Points: Pu, ShaderMaterial: Ha, LineSegments: ja, IcosahedronGeometry: Pd, EdgesGeometry: Vh, Vector3: F, Group: Io, Mesh: $n, PlaneGeometry: El, WebGLRenderer: ap, Scene: zc, PerspectiveCamera: ma, Vector2: Se, AdditiveBlending: Gc }: any = THREE;
const I0: any = `
uniform float uTime;
uniform float uWave;
uniform float uMix;
uniform float uBreath;
uniform vec3 uFocus;
uniform float uFocusAmp;
float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float vnoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float a = hash13(i), b = hash13(i + vec3(1, 0, 0));
  float c = hash13(i + vec3(0, 1, 0)), d = hash13(i + vec3(1, 1, 0));
  float e = hash13(i + vec3(0, 0, 1)), g = hash13(i + vec3(1, 0, 1));
  float h = hash13(i + vec3(0, 1, 1)), k = hash13(i + vec3(1, 1, 1));
  return mix(mix(mix(a, b, u.x), mix(c, d, u.x), u.y),
             mix(mix(e, g, u.x), mix(h, k, u.x), u.y), u.z);
}
// Thin flowing filaments in world space (independent of rotation).
float energyField(vec3 wn) {
  float t = uTime * 0.6;
  vec3 w = vec3(vnoise(wn * 1.3 + vec3(0.0, 0.0, t * 0.07)),
                vnoise(wn * 1.3 + vec3(7.1, 0.0, -t * 0.05)),
                vnoise(wn * 1.3 + vec3(3.7, t * 0.06, 0.0)));
  vec3 q = wn * 2.2 + vec3(t * 0.21, -t * 0.13, t * 0.17) + (w - 0.5) * 1.2;
  float n1 = abs(vnoise(q) - 0.5);
  float line = 1.0 - smoothstep(0.0, 0.05, n1);
  float region = smoothstep(0.5, 0.74,
    vnoise(wn * 1.1 + vec3(-t * 0.09, t * 0.06, 4.0 + t * 0.05)));
  return line * region;
}
// A soft light point gliding over the surface (or following the pointer).
float focusLight(vec3 wn) {
  float c = dot(wn, uFocus);
  return (pow(smoothstep(0.82, 1.0, c), 2.0) + smoothstep(0.45, 1.0, c) * 0.3) * uFocusAmp;
}
// Pink-red light travelling around the silhouette, in view space.
float rimPink(vec3 vn) {
  float rim = pow(1.0 - abs(vn.z), 1.8);
  float ang = atan(vn.y, vn.x);
  float phi = uTime * 0.32 + 0.9 * sin(uTime * 0.11);
  float d = abs(mod(ang - phi + 3.14159, 6.28318) - 3.14159);
  float phi2 = -uTime * 0.19 + 2.6;
  float d2 = abs(mod(ang - phi2 + 3.14159, 6.28318) - 3.14159);
  return rim * (exp(-d * d * 1.0) + 0.5 * exp(-d2 * d2 * 2.2));
}
// Skeleton node position: the same jitter for every line that meets there.
vec3 skel(vec3 p) {
  vec3 j = p + (vec3(hash13(p * 13.1), hash13(p * 7.7 + 3.1), hash13(p * 5.3 + 9.2)) - 0.5) * 0.16;
  return normalize(j) * (1.13 + (hash13(p * 3.7 + 1.3) - 0.5) * 0.09);
}
// The outer net: breathes with the ball and expands into the network.
vec3 cagePlace(vec3 pos, out vec3 wn, out vec3 vn) {
  vec3 q = skel(pos);
  vec3 n = normalize(q);
  wn = normalize(mat3(modelMatrix) * n);
  vn = normalize(mat3(modelViewMatrix) * n);
  return q * (1.0 + 0.014 * uBreath) * (1.0 + uMix * 2.8);
}
// Electric charge: strong near the light point, plus rings of charge that
// spread outward from it across the surface.
float charge(vec3 wn) {
  float c = dot(wn, uFocus);
  float d = acos(clamp(c, -1.0, 1.0));
  float R1 = fract(uTime * 0.17) * 3.4;
  float R2 = fract(uTime * 0.17 + 0.5) * 3.4;
  float ring = exp(-pow((d - R1) * 4.0, 2.0)) * (1.0 - R1 / 3.4)
             + exp(-pow((d - R2) * 4.0, 2.0)) * (1.0 - R2 / 3.4);
  float near = pow(smoothstep(0.55, 1.0, c), 1.3);
  return clamp(near * uFocusAmp + ring * 0.6, 0.0, 1.5);
}
// A colour band sweeping across the sphere: cyan, blue, violet, magenta.
vec3 wavePalette(float ph) {
  ph = fract(ph) * 4.0;
  vec3 c0 = vec3(0.3, 0.9, 1.0), c1 = vec3(0.35, 0.5, 1.0);
  vec3 c2 = vec3(0.64, 0.42, 1.0), c3 = vec3(1.0, 0.42, 0.86);
  float f = smoothstep(0.0, 1.0, fract(ph));
  return ph < 1.0 ? mix(c0, c1, f) : ph < 2.0 ? mix(c1, c2, f) : ph < 3.0 ? mix(c2, c3, f) : mix(c3, c0, f);
}
vec3 colorWave(vec3 wn) {
  vec3 dir = normalize(vec3(cos(uTime * 0.07), 0.35 * sin(uTime * 0.05), sin(uTime * 0.07)));
  return wavePalette(dot(wn, dir) * 0.8 + vnoise(wn * 1.4 + uTime * 0.05) * 0.4 - uTime * 0.09);
}
vec3 place(vec3 pos, vec3 seed, out vec3 wn, out vec3 vn, out float E, out float F) {
  float t = uTime;
  float rad = length(pos);
  vec3 n = pos / rad;
  float dust = step(1.025, rad);
  float def = (vnoise(n * 1.5 + vec3(0.0, t * 0.05, t * 0.035)) - 0.5) * 0.07
            + (vnoise(n * 3.2 - vec3(t * 0.07, 0.0, t * 0.05)) - 0.5) * 0.025;
  wn = normalize(mat3(modelMatrix) * n);
  vn = normalize(mat3(modelViewMatrix) * n);
  E = energyField(wn) * 0.6 * clamp(uWave, 0.0, 1.5);
  F = focusLight(wn);
  float r = rad * (1.0 + uWave * def + 0.014 * uBreath) + F * 0.015;
  vec3 tang = normalize(cross(n, vec3(0.0, 1.0, 0.3)));
  vec3 p = n * r + tang * dust * (vnoise(n * 4.0 + t * 0.12) - 0.5) * 0.06;
  vec3 t1 = normalize(cross(n, vec3(0.0, 1.0, 0.0)) + vec3(1e-4));
  vec3 t2 = cross(n, t1);
  vec2 fl = vec2(vnoise(n * 2.0 + vec3(0.0, 0.0, t * 0.08)), vnoise(n * 2.0 + vec3(5.2, 0.0, t * 0.07))) - 0.5;
  p += (t1 * fl.x + t2 * fl.y) * 0.12 * (0.5 + 0.5 * uWave);
  return p * (1.0 + uMix * (1.2 + seed.y * 2.4));
}
`;
const VW: any = I0 + `
attribute vec3 seed;
uniform float uSize;
uniform vec2 uPointer;
uniform float uPointerOn;
uniform float uAspect;
uniform float uDepth;
varying vec3 vColor;
varying float vAlpha;
varying float vGlow;
void main() {
  vec3 wn, vn; float E, F;
  vec3 p = place(position, seed, wn, vn, E, F);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float f = vn.z;
  float front = smoothstep(-0.8, 0.9, f);
  vec2 dd = (gl_Position.xy / gl_Position.w - uPointer) * vec2(uAspect, 1.0);
  float glow = uPointerOn * exp(-dot(dd, dd) * 16.0) * front;
  float pink = rimPink(vn);
  vec3 base = seed.y < 0.55 ? vec3(0.8, 0.86, 1.0)
    : seed.y < 0.8 ? vec3(0.55, 0.68, 1.0)
    : seed.y < 0.92 ? vec3(0.45, 0.86, 1.0) : vec3(0.72, 0.56, 1.0);
  vec3 pinkCol = mix(vec3(1.0, 0.45, 0.3), vec3(1.0, 0.32, 0.55), seed.z);
  // Light drifts across the surface in slow coherent patches, not per dot.
  float shimmer = 0.6 + 0.8 * vnoise(wn * 2.4 + vec3(0.0, uTime * 0.11, uTime * 0.08));
  float tw = 0.9 + 0.1 * sin(uTime * (0.6 + seed.z * 1.4) + seed.x * 6.2832);
  float lit = clamp(E + F, 0.0, 1.5);
  vec3 tinted = mix(base, colorWave(wn), 0.7);
  vColor = mix(tinted, pinkCol, clamp(pink * 1.4, 0.0, 1.0)) + vec3(0.85, 0.93, 1.0) * (lit * 0.9 + glow);
  float rim = pow(1.0 - abs(f), 2.0);
  float rad = length(position);
  float inner = step(rad, 0.975);
  float dust = step(1.025, rad);
  float fade = 1.0 - smoothstep(0.45, 0.95, uMix);
  float shell = (0.46 + 0.12 * front) * (1.0 + 2.8 * rim) * (1.0 - 0.4 * inner);
  vAlpha = (shell * shimmer * (0.85 + 0.15 * uBreath) + pink * 0.9 + lit * 0.6 + glow * 0.4) * tw * fade;
  vGlow = clamp(lit * 0.7 + pink * 0.6 + glow * 0.5, 0.0, 1.0);
  float big = pow(seed.x, 5.0);
  vAlpha += big * 0.35 * fade;
  gl_PointSize = uSize * (0.6 + 1.9 * big + pink * 0.6 + lit * 0.6 + glow * 0.8)
    * (1.0 - 0.45 * dust) * (uDepth / -mv.z);
}
`;
const GW: any = `
varying vec3 vColor;
varying float vAlpha;
varying float vGlow;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = dot(c, c) * 4.0;
  float a = (exp(-d * 18.0) + (0.16 + 0.5 * vGlow) * exp(-d * 3.0)) * vAlpha;
  if (a < 0.003) discard;
  gl_FragColor = vec4(vColor, a);
}
`;
const OL: any = `
attribute float along;
attribute float seg;
varying vec3 vColor;
varying float vAlpha;
varying float vAlong;
varying float vSeg;
varying float vCharge;
`;
const qW: any = I0 + OL + `
attribute vec3 seed;
void main() {
  vec3 wn, vn; float E, F;
  vec3 p = place(position, seed, wn, vn, E, F);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  float front = smoothstep(-0.4, 1.0, vn.z);
  float fade = 1.0 - smoothstep(0.15, 0.6, uMix);
  vColor = mix(colorWave(wn) * 0.6, vec3(0.92, 0.96, 1.0), clamp(E, 0.0, 1.0));
  vAlpha = (0.025 * front + E * (0.3 + 0.7 * front) * 0.6) * fade;
  vCharge = charge(wn) * (0.3 + 0.7 * front) * fade;
  vAlong = along;
  vSeg = seg;
}
`;
const WW: any = I0 + OL + `
uniform float uBright;
void main() {
  vec3 wn, vn;
  vec3 p = cagePlace(position, wn, vn);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  float front = smoothstep(-0.6, 1.0, vn.z);
  float pink = rimPink(vn);
  float fade = 1.0 - smoothstep(0.55, 1.0, uMix);
  vColor = mix(vec3(0.82, 0.85, 0.95), vec3(1.0, 0.55, 0.45), clamp(pink * 1.2, 0.0, 1.0));
  vAlpha = uBright * (0.05 + 0.17 * front + pink * 0.12) * fade;
  vCharge = uBright * charge(wn) * (0.25 + 0.75 * front) * fade;
  vAlong = along;
  vSeg = seg;
}
`;
const XW: any = I0 + OL + `
attribute vec3 center;
void main() {
  vec3 wn, vn;
  vec3 p = cagePlace(position, wn, vn);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  vec3 cw = normalize(mat3(modelMatrix) * center);
  float front = smoothstep(-0.2, 1.0, normalize(mat3(modelViewMatrix) * center).z);
  // Only a few stars at a time, so each figure reads on its own: the ones
  // right under the light, plus some that the travelling charge passes.
  float under = smoothstep(0.9, 0.985, dot(cw, uFocus)) * uFocusAmp;
  float picked = step(hash13(center * 31.7), 0.3);
  float act = max(under, picked * smoothstep(0.45, 0.95, charge(cw) - under));
  vColor = mix(colorWave(cw), vec3(0.9, 0.95, 1.0), 0.45);
  vAlpha = 0.0;
  vCharge = 1.7 * act * front * (1.0 - smoothstep(0.55, 1.0, uMix));
  vAlong = along;
  vSeg = seg;
}
`;
const R0: any = `
uniform float uTime;
varying vec3 vColor;
varying float vAlpha;
varying float vAlong;
varying float vSeg;
varying float vCharge;
void main() {
  float sp = 0.5 + vSeg * 0.9;
  float h1 = fract(uTime * sp + vSeg * 13.1);
  float h2 = fract(-uTime * sp * 0.7 + vSeg * 5.7);
  float p1 = exp(-pow((vAlong - h1) * 9.0, 2.0));
  float p2 = exp(-pow((vAlong - h2) * 12.0, 2.0));
  float flick = 0.8 + 0.2 * sin(uTime * 23.0 + vSeg * 91.0);
  float current = (p1 + 0.6 * p2) * flick;
  float a = vAlpha + vCharge * (0.3 + 1.2 * current);
  vec3 col = mix(vColor, vec3(0.85, 0.95, 1.0), clamp(vCharge * current, 0.0, 1.0));
  gl_FragColor = vec4(col, a);
}
`;
const JN: any = I0 + OL + `
uniform vec2 uNetFocus;
attribute vec2 seed;
// Charge spreading from the light point as rings, plus a glow under it.
float netCharge(vec2 p) {
  float d = distance(p, uNetFocus);
  float R1 = fract(uTime * 0.16) * 9.0;
  float R2 = fract(uTime * 0.16 + 0.5) * 9.0;
  float ring = exp(-pow((d - R1) * 1.6, 2.0)) * (1.0 - R1 / 9.0)
             + exp(-pow((d - R2) * 1.6, 2.0)) * (1.0 - R2 / 9.0);
  return clamp(exp(-d * d * 0.8) * uFocusAmp + ring * 0.8, 0.0, 1.5);
}
vec3 netWave(vec2 p) {
  vec2 dir = vec2(cos(uTime * 0.05), sin(uTime * 0.05));
  return wavePalette(dot(p, dir) * 0.12 + vnoise(vec3(p * 0.25, uTime * 0.05)) * 0.4 - uTime * 0.09);
}
// Nodes drift like cells, the whole sheet breathes, and each charge ring
// pushes the tissue outward a little as it passes.
vec3 drift(vec3 p) {
  vec2 q = p.xy;
  q += 0.22 * (vec2(vnoise(vec3(seed * 17.0, uTime * 0.09)),
                    vnoise(vec3(seed * 17.0 + 5.3, uTime * 0.08))) - 0.5);
  q *= 1.0 + 0.018 * uBreath;
  vec2 away = q - uNetFocus;
  float d = length(away) + 1e-4;
  float R = fract(uTime * 0.16) * 9.0;
  q += away / d * exp(-pow((d - R) * 1.6, 2.0)) * 0.07 * (1.0 - R / 9.0);
  return vec3(q, p.z);
}
`;
const YW: any = JN + `
void main() {
  vec3 p = drift(position);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  vColor = netWave(p.xy);
  vAlpha = (0.09 + 0.14 * vnoise(vec3(p.xy * 0.3, uTime * 0.12))) * uMix;
  vCharge = netCharge(p.xy) * uMix;
  vAlong = along;
  vSeg = seg;
}
`;
const jW: any = JN + `
attribute vec2 center;
void main() {
  vec3 p = drift(position);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  float d = distance(center, uNetFocus);
  float under = exp(-d * d * 3.2) * uFocusAmp;
  float picked = step(hash13(vec3(center * 3.1, 7.0)), 0.22);
  float act = max(under, picked * smoothstep(0.35, 0.9, netCharge(center) - under));
  vColor = mix(netWave(center), vec3(0.9, 0.95, 1.0), 0.45);
  vAlpha = 0.0;
  vCharge = 1.7 * act * uMix;
  vAlong = along;
  vSeg = seg;
}
`;
const QW: any = JN + `
uniform float uSize;
varying float vBeat;
void main() {
  vec3 p = drift(position);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  float beat = pow(vnoise(vec3(seed * 9.0, uTime * 0.25)), 3.0);
  float c = netCharge(p.xy);
  vColor = mix(netWave(p.xy), vec3(0.92, 0.97, 1.0), clamp(c, 0.0, 1.0));
  vBeat = uMix * (0.1 + 0.45 * beat + 0.8 * c);
  vAlpha = 0.0; vCharge = 0.0; vAlong = 0.0; vSeg = 0.0;
  gl_PointSize = uSize * (0.6 + 1.2 * beat + 1.6 * c);
}
`;
const ZW: any = `
varying vec3 vColor;
varying float vBeat;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = dot(c, c) * 4.0;
  float a = (exp(-d * 18.0) + 0.25 * exp(-d * 3.0)) * vBeat;
  if (a < 0.003) discard;
  gl_FragColor = vec4(vColor, a);
}
`;
const KW: any = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}
`;
const JW: any = `
uniform float uBreath;
uniform float uMix;
varying vec2 vUv;
void main() {
  float d = length(vUv - 0.5) * 2.0;
  float a = pow(max(0.0, 1.0 - d), 2.2) * 0.16 * (0.75 + 0.25 * uBreath) * (1.0 - uMix);
  gl_FragColor = vec4(mix(vec3(0.6, 0.45, 1.0), vec3(0.3, 0.4, 1.0), d), a);
}
`;
const Nr: any = (n: any) => {
    let e: any = Math.sin(n * 127.1 + 78.233) * 43758.5453;
    return e - Math.floor(e);
};
const Vd: any = (n: any, e: any, t: any) => new Ha({ uniforms: n, vertexShader: e, fragmentShader: t, transparent: !0, depthWrite: !1, depthTest: !1, blending: Gc });
function $N(n: any, e: any) {
    let t: any = new Float32Array(n * 3), a: any = new Float32Array(n * 3), i: any = Math.round(n * .7);
    for (let s: any = 0; s < n; s++) {
        let c: any, f: any, d: any, p: any;
        if (s < i) {
            f = 1 - 2 * (s + .5) / i;
            let h: any = s * Math.PI * (3 - Math.sqrt(5)), m: any = Math.sqrt(Math.max(0, 1 - f * f));
            [c, d] = [Math.cos(h) * m, Math.sin(h) * m];
            c += (Nr(s + 41) - .5) * .035;
            f += (Nr(s + 43) - .5) * .035;
            d += (Nr(s + 47) - .5) * .035;
            let v: any = Math.hypot(c, f, d);
            [c, f, d] = [c / v, f / v, d / v];
            p = 1 + (Nr(s + 11) - .5) * .024;
        }
        else {
            f = Nr(s + 17) * 2 - 1;
            let h: any = Nr(s + 19) * Math.PI * 2, m: any = Math.sqrt(1 - f * f);
            [c, d] = [Math.cos(h) * m, Math.sin(h) * m];
            p = s < i + n * .18 ? .88 + Nr(s + 5) * .09 : 1.03 + Nr(s + 5) * .09;
        }
        t.set([c * p, f * p, d * p], s * 3);
        a.set([Nr(s + 13), Nr(s + 7), Nr(s + 29)], s * 3);
    }
    let r: any = new St;
    r.setAttribute("position", new Lt(t, 3));
    r.setAttribute("seed", new Lt(a, 3));
    let o: any = new Pu(r, Vd(e, VW, GW));
    return o.frustumCulled = !1, o;
}
function e4(n: any, e: any, t: any) {
    let a: any = n.geometry.getAttribute("position").array, i: any = n.geometry.getAttribute("seed").array, r: any = [];
    for (let _: any = 0; _ < a.length / 3; _++) {
        let M: any = Math.hypot(a[_ * 3], a[_ * 3 + 1], a[_ * 3 + 2]);
        Math.abs(M - 1) < .02 && r.push(_);
    }
    let o: any = Math.min(1, t / r.length), s: any = r.filter((_: any) => Nr(_ + 71) < o), c: any = .11, f: any = (_: any, M: any = 0, L: any = 0, I: any = 0) => `${Math.floor(a[_ * 3] / c) + M},${Math.floor(a[_ * 3 + 1] / c) + L},${Math.floor(a[_ * 3 + 2] / c) + I}`, d: any = new Map;
    for (let _ of s)
        d.set(f(_), [...d.get(f(_)) ?? [], _]);
    let p: any = new Set, h: any = [], m: any = [], v: any = [], x: any = [], b: any = (_: any, M: any) => (a[_ * 3] - a[M * 3]) ** 2 + (a[_ * 3 + 1] - a[M * 3 + 1]) ** 2 + (a[_ * 3 + 2] - a[M * 3 + 2]) ** 2;
    for (let _ of s) {
        let M: any = [];
        for (let L: any = -1; L <= 1; L++)
            for (let I: any = -1; I <= 1; I++)
                for (let R: any = -1; R <= 1; R++)
                    for (let P of d.get(f(_, L, I, R)) ?? []) {
                        let T: any = b(_, P);
                        P !== _ && T < c * c && M.push([P, T]);
                    }
        M.sort((L: any, I: any) => L[1] - I[1]);
        for (let [L] of M.slice(0, 2)) {
            let I: any = _ < L ? `${_}:${L}` : `${L}:${_}`;
            if (p.has(I))
                continue;
            p.add(I);
            let R: any = Nr(p.size + 911);
            for (let [P, T] of [_, L].entries())
                h.push(a[T * 3], a[T * 3 + 1], a[T * 3 + 2]), m.push(i[T * 3], i[T * 3 + 1], i[T * 3 + 2]), v.push(P), x.push(R);
        }
    }
    let g: any = new St;
    g.setAttribute("position", new Lt(new Float32Array(h), 3));
    g.setAttribute("seed", new Lt(new Float32Array(m), 3));
    g.setAttribute("along", new Lt(new Float32Array(v), 1));
    g.setAttribute("seg", new Lt(new Float32Array(x), 1));
    let S: any = new ja(g, Vd(e, qW, R0));
    return S.frustumCulled = !1, S;
}
function t4(n: any, e: any) {
    let t: any = n.getAttribute("position").count, a: any = new Float32Array(t), i: any = new Float32Array(t);
    for (let r: any = 0; r < t; r += 2)
        a[r + 1] = 1, i[r] = i[r + 1] = Nr(r + e);
    n.setAttribute("along", new Lt(a, 1));
    n.setAttribute("seg", new Lt(i, 1));
}
function $W(n: any, e: any, t: any) {
    let a: any = new Pd(1, n), i: any = new Vh(a, 1);
    a.dispose();
    t4(i, 17);
    let r: any = new ja(i, Vd({ ...e, uBright: { value: t } }, WW, R0));
    return r.frustumCulled = !1, r;
}
function eX(n: any, e: any) {
    let t: any = new Pd(1, n), a: any = t.getAttribute("position").array;
    t.dispose();
    let i: any = new Map, r: any = [], o: any = (h: any) => {
        let m: any = `${a[h].toFixed(4)},${a[h + 1].toFixed(4)},${a[h + 2].toFixed(4)}`;
        return i.has(m) || (i.set(m, r.length), r.push(new F(a[h], a[h + 1], a[h + 2]))), i.get(m);
    }, s: any = new Map;
    for (let h: any = 0; h < a.length; h += 9) {
        let m: any = [o(h), o(h + 3), o(h + 6)];
        for (let v of m)
            for (let x of m)
                v !== x && s.set(v, (s.get(v) ?? new Set).add(x));
    }
    let c: any = [], f: any = [];
    r.forEach((h: any, m: any) => {
        let v: any = new F().crossVectors(h, Math.abs(h.y) < .9 ? new F(0, 1, 0) : new F(1, 0, 0)).normalize(), x: any = new F().crossVectors(h, v), b: any = [...s.get(m) ?? []].map((S: any) => {
            let _: any = r[S].clone().sub(h);
            return [S, Math.atan2(_.dot(x), _.dot(v))];
        }).sort((S: any, _: any) => S[1] - _[1]).map(([S]: any) => r[S]), g: any = b.length;
        if (!(g !== 5 && g !== 6))
            for (let S: any = 0; S < g; S++) {
                let _: any = b[S], M: any = b[(S + 2) % g];
                c.push(_.x, _.y, _.z, M.x, M.y, M.z);
                f.push(h.x, h.y, h.z, h.x, h.y, h.z);
            }
    });
    let d: any = new St;
    d.setAttribute("position", new Lt(new Float32Array(c), 3));
    d.setAttribute("center", new Lt(new Float32Array(f), 3));
    t4(d, 53);
    let p: any = new ja(d, Vd(e, XW, R0));
    return p.frustumCulled = !1, p;
}
function tX(n: any) {
    let i: any = .62 * Math.sqrt(3) / 2, r: any = (b: any, g: any) => [(b - 22 / 2) * .62 + (g % 2 ? .62 / 2 : 0), (g - 14 / 2) * i], o: any = (b: any, g: any) => g * 23 + b, s: any = (b: any) => [Nr(b + 3), Nr(b + 4)], c: any = (b: any, g: any) => {
        let S: any = g % 2;
        return [[b + 1, g], [b + S, g + 1], [b - 1 + S, g + 1], [b - 1, g], [b - 1 + S, g - 1], [b + S, g - 1]].filter(([_, M]: any) => _ >= 0 && _ <= 22 && M >= 0 && M <= 14);
    }, f: any = { pos: [], seed: [] }, d: any = { pos: [], seed: [], center: [] }, p: any = { pos: [], seed: [] }, h: any = (b: any, g: any, S: any) => {
        let [_, M] = [o(g[0], g[1]), o(S[0], S[1])], [L, I] = [r(g[0], g[1]), r(S[0], S[1])];
        b.pos.push(L[0], L[1], -2, I[0], I[1], -2);
        b.seed.push(...s(_), ...s(M));
    };
    for (let b: any = 0; b <= 14; b++)
        for (let g: any = 0; g <= 22; g++) {
            let S: any = r(g, b);
            p.pos.push(S[0], S[1], -2);
            p.seed.push(...s(o(g, b)));
            let _: any = c(g, b);
            for (let M of _)
                (M[1] > b || M[1] === b && M[0] > g) && h(f, [g, b], M);
            if (_.length === 6)
                for (let M: any = 0; M < 6; M++)
                    h(d, _[M], _[(M + 2) % 6]), d.center.push(S[0], S[1], S[0], S[1]);
        }
    let m: any = (b: any, g: any) => {
        let S: any = new St;
        return S.setAttribute("position", new Lt(new Float32Array(b.pos), 3)), S.setAttribute("seed", new Lt(new Float32Array(b.seed), 2)), g && t4(S, g), S;
    }, v: any = m(d, 71);
    v.setAttribute("center", new Lt(new Float32Array(d.center), 2));
    let x: any = new Io;
    for (let b of [new ja(m(f, 31), Vd(n, YW, R0)), new ja(v, Vd(n, jW, R0)), new Pu(m(p, 0), Vd(n, QW, ZW))])
        b.frustumCulled = !1, x.add(b);
    return x;
}
function nX(n: any) {
    let e: any = new $n(new El(3.4, 3.4), Vd(n, KW, JW));
    return e.frustumCulled = !1, e;
}
const aX: any = (n: any) => -(Math.cos(Math.PI * n) - 1) / 2;
const ofe: any = (n: any) => n < .5 ? 4 * n ** 3 : 1 - (-2 * n + 2) ** 3 / 2;
const iX: any = (n: any, e: any) => {
    let t: any = n / e % 1;
    return t < .4 ? aX(t / .4) : 1 - aX((t - .4) / .6);
};
function rX(n: any, e: any) {
    let t: any = new ap({ canvas: n, antialias: !0, alpha: !0, powerPreference: "high-performance" });
    t.setClearColor(0, 0);
    let a: any = new zc, i: any = new ma(40, 1, .1, 50), r: any = { uTime: { value: 0 }, uWave: { value: .6 }, uMix: { value: 0 }, uSize: { value: 7 }, uPointer: { value: new Se(9, 9) }, uPointerOn: { value: 0 }, uAspect: { value: 1 }, uRingW: { value: .06 }, uDepth: { value: 4.1 }, uBreath: { value: 0 }, uFocus: { value: new F(0, 0, 1) }, uFocusAmp: { value: .8 }, uNetFocus: { value: new Se(0, 0) } }, o: any = new Io, s: any = (m: any) => Math.round(m * .38), c: any = $N(e, r), f: any = e4(c, r, s(e));
    o.add(c, f);
    let d: any = new Io;
    d.add($W(2, r, 1), eX(2, r));
    a.add(tX(r), nX(r), o, d);
    let p: any = { angle: 0, mix: 0, sx: 0, sy: 0 }, h: any = new F;
    return { setCount(m: any) {
            for (let v of [c, f])
                o.remove(v), v.geometry.dispose(), v.material.dispose();
            c = $N(m, r);
            f = e4(c, r, s(m));
            o.add(c, f);
        }, resize(m: any, v: any, x: any) {
            t.setPixelRatio(x);
            t.setSize(m, v, !1);
            i.aspect = m / v;
            let b: any = 2 * Math.tan(i.fov * Math.PI / 360);
            i.position.z = Math.max(2.15 / (.7 * b), 2.15 / (.8 * b * (m / v)));
            r.uDepth.value = i.position.z;
            i.updateProjectionMatrix();
            r.uAspect.value = m / v;
            r.uSize.value = 5 * x * Math.min(1.2, Math.max(.6, v / 560));
        }, frame(m: any, v: any, x: any, b: any = !1) {
            let g: any = v.network ? 1 : 0, S: any = r.uTime.value;
            p.angle += m * 2e-4 * v.speed * (1 + .35 * Math.sin(S * .13) + .2 * Math.sin(S * .37 + 1));
            let _: any = g - p.mix;
            p.mix = b ? g : p.mix + Math.sign(_) * Math.min(Math.abs(_), m / 1600);
            let M: any = Math.min(1, m * .004);
            p.sx += ((x.on ? x.x : 0) - p.sx) * M;
            p.sy += ((x.on ? x.y : 0) - p.sy) * M;
            r.uTime.value += m * .001;
            r.uWave.value = v.wave;
            r.uMix.value = ofe(p.mix);
            r.uBreath.value = iX(S, 8.5);
            let L: any = .9 * Math.sin(S * .083) + .5 * Math.sin(S * .047 + 1.7), I: any = .45 * Math.sin(S * .061 + .6) + .25 * Math.sin(S * .029 + 2.2);
            if (h.set(Math.sin(L) * Math.cos(I), Math.sin(I), Math.cos(L) * Math.cos(I)), x.on) {
                let B: any = x.x * 2 * i.aspect / .7, H: any = -x.y * 2 / .7;
                h.set(B, H, Math.sqrt(Math.max(.04, 1 - B * B - H * H))).normalize();
            }
            r.uFocus.value.lerp(h, Math.min(1, m * .0025)).normalize();
            r.uFocusAmp.value = .55 + .45 * iX(S + 3, 11);
            let R: any = (i.position.z + 2) * Math.tan(i.fov * Math.PI / 360), P: any = R * i.aspect, T: any = x.on ? x.x * 2 * P : P * (.55 * Math.sin(S * .071) + .2 * Math.sin(S * .13 + 1)), E: any = x.on ? -x.y * 2 * R : R * (.5 * Math.sin(S * .093 + 1.1) + .2 * Math.sin(S * .041)), N: any = r.uNetFocus.value;
            N.set(N.x + (T - N.x) * Math.min(1, m * .0025), N.y + (E - N.y) * Math.min(1, m * .0025));
            r.uPointer.value.set(x.x * 2, -x.y * 2);
            r.uPointerOn.value += ((x.on ? 1 : 0) - r.uPointerOn.value) * M;
            o.rotation.set(-.3 + .08 * Math.sin(S * .09) + p.sy * .35, p.angle + p.sx * .6, .12 + .05 * Math.sin(S * .23 + 2));
            d.rotation.set(o.rotation.x * .8, p.angle * .62 + p.sx * .4, -.06 + .04 * Math.sin(S * .17));
            t.render(a, i);
        }, dispose() {
            a.traverse((m: any) => {
                (m instanceof $n || m instanceof Pu || m instanceof ja) && (m.geometry.dispose(), m.material.dispose());
            });
            t.dispose();
        } };
}
const oX: any = (n: any) => Math.round((window.matchMedia("(max-width: 639px)").matches ? 2e3 : 4500) * n);
const sfe: any = "radial-gradient(ellipse 70% 45% at 50% 108%, rgba(39,57,210,.38), transparent 70%), #010106";
export { rX, oX, sfe };
