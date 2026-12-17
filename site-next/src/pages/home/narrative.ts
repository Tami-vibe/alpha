import type { ParticleStory } from '../../experiments/particle-morph';
import { heartRound } from '../../experiments/particle-morph/brand-mark';
import { randomSource, sampleShape } from '../../experiments/particle-morph/samplers';

// Parameterize the material once. Each point keeps its strand and depth through reversals.
async function targets(count: number) {
  const src = 'data:image/svg+xml,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 452 522" width="452" height="522"><path d="${heartRound}"/></svg>`);
  const [latinA, heart, identity] = await Promise.all([
    sampleShape({kind:'alpha'}, count), sampleShape({kind:'svg', src}, count), sampleShape({kind:'brand'}, count)
  ]);
  const seed = new Float32Array(count * 3);
  const network = new Float32Array(count * 3);
  const systems = new Float32Array(count * 3);
  const random = randomSource(2026);
  const tau = Math.PI * 2;
  for (let i = 0; i < count; i++) {
    const u = (i * .61803398875) % 1, t = u * tau, v = random(), w = random();
    seed.set([u, v, w], i * 3);
    // Five tilted satellite rings converge on a common, double-wound bus.
    const angle = i % 5 * tau / 5 + .32;
    const radius = v < .34 ? 1.65 + .34 * Math.cos(t) : v < .78 ? 1.65 * u : .59;
    const bend = v < .34 ? .34 * Math.sin(t) : v < .78 ? .23 * Math.sin(t/2) : 0;
    const a = v < .78 ? angle : t;
    network.set([radius*Math.cos(a) - bend*Math.sin(a), radius*Math.sin(a) + bend*Math.cos(a),
      .52*Math.sin(2*a + (v < .34 ? t : 0)) + .25*Math.sin(3*t) + (w-.5)*.09], i*3);

    // One ribbon through a fan of signals, a truss, and a sampled interference wave.
    const band = i % 3, lane = Math.floor(v*11) - 5;
    let x = (band-1)*1.52 + (u-.5)*1.52;
    let y = 0, z = 0;
    if (band === 0) {
      y = lane*.22*(.12+.88*u) + .09*Math.sin(t);
      z = Math.sin(t+lane)*.28;
    } else if (band === 1) {
      const edge = i % 4;
      y = edge === 0 ? (u-.5)*2.2 : lane*.22;
      if (edge === 0) x = lane*.152;
      if (edge === 1) y += .22*(u-.5);
      z = .45*Math.cos(lane*Math.PI);
    } else {
      const peak = Math.exp(-8*(u-.48)**2);
      y = (Math.sin(t*2.5+lane*.13)*.84 + lane*.075)*peak;
      z = lane*.09;
    }
    if (w < .07) { y = 0; z = 0; }
    systems.set([x,y,z],i*3);
  }
  return {latinA, heart, identity, seed, network, systems};
}

const vertexShader = `
attribute vec3 latinA, heart, network, systems, identity, seed;
uniform float progress, opening, mobile, aspect, velocity, pixelRatio, pointerAmount;
uniform vec2 pointer;
varying vec3 vColor;
varying float vAlpha;
const float tau = 6.2831853;
mat2 turn(float angle) {
  float s=sin(angle), c=cos(angle);
  return mat2(c,s,-s,c);
}
float crest(float t) { return 4.*t*(1.-t); }
void main() {
  float clock = 6.*progress;
  float u=seed.x, v=seed.y, w=seed.z;
  float theta=tau*u;
  float delay=.14*(w-.5) + .05*(v-.5);
  float t=clock-delay;
  float start=smoothstep(.03,.98,max(opening,clock*2.)-delay);
  float pair=smoothstep(.64,1.29,t);
  float unfold=smoothstep(1.63,2.28,t);
  float split=smoothstep(2.63,3.16,t-.18*(systems.x/1.52));
  float cycle=smoothstep(3.69,4.30,t);
  float settle=smoothstep(4.64,5.30,t-.09*identity.y);
  float calm=1.-smoothstep(4.65,5.38,clock);
  float impulse=crest(pair)+crest(unfold)+crest(split)+crest(cycle)+crest(settle);
  float drift=impulse*(1.+abs(velocity)*.28)*mix(1.,.65,mobile);
  vec3 dust=(seed-.5)*vec3(8.,6.,6.);
  vec3 p=mix(dust,latinA,start);
  p.xy=turn((v-.5)*crest(start)*1.9)*p.xy;

  // Split along the counter of the actual logo. Two arcs meet at the heart.
  float side=sign(heart.x);
  p=mix(p,heart*vec3(.91,.91,.45),pair);
  p.xy+=crest(pair)*vec2(side*(.75+v*.48),sin(theta)*.34-side*(pair-.5)*2.);
  vec3 links=network;
  links.xy=turn(.11*sin(4.*clock))*links.xy;
  links.yz=turn(.24*sin(clock*3.))*links.yz;
  p=mix(p,links,unfold);
  p.xy=turn(crest(unfold)*(.44+w*.4))*p.xy;
  vec3 paths=systems;
  paths.y*=1.+.17*sin(clock*14.+paths.x*2.)*smoothstep(.76,1.2,abs(paths.x));
  p=mix(p,paths,split);
  p.y+=crest(split)*sin(theta+clock*5.)*.53;

  // A twisting toroidal ribbon, with a moving seam and a non-repeating orbit.
  float orbit=theta+(clock-4.)*2.6;
  float seam=orbit*3.+v*2.4+clock;
  float radius=1.64+.43*cos(seam)+.06*(w-.5);
  vec3 ring=vec3(radius*cos(orbit),radius*sin(orbit),.58*sin(seam));
  ring.yz=turn(.85+.18*sin(clock*4.))*ring.yz;
  ring.xy=turn(.52)*ring.xy;
  p=mix(p,ring,cycle);
  p.xy*=1.-.39*crest(settle);
  p=mix(p,identity*.95,settle);
  p.z+=drift*(sin(theta*2.+clock*4.)+.4*velocity);
  p.xy+=drift*.17*vec2(sin(theta+t*7.),cos(theta+t*5.));
  p.xy+=pointer*pointerAmount*.075*p.z*calm;

  // Contain the sculpture in a dedicated region even on portrait or ultrawide screens.
  float unit=8./projectionMatrix[1][1];
  float scale=mix(min(.96,aspect*.309),min(.43,aspect*.64),mobile);
  p.xy*=unit*scale/2.4;
  p.z*=min(scale*1.2,1.);
  vec2 center=mix(vec2(.48,0.),vec2(0.,-.455),mobile);
  p.xy+=center*vec2(aspect,1.)*unit*(1.-p.z/8.);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  float wave=mix(theta,systems.x*2.6,split*(1.-cycle));
  float signal=pow(max(0.,cos(wave-clock*12.)),16.)*unfold*calm;
  float light=smoothstep(-1.4,1.2,p.z);
  float size=(.95+1.55*w*w+.8*signal)*mix(1.,.84,mobile);
  gl_PointSize=pixelRatio*size*(.78+.52*light);
  vec3 tint=mix(vec3(.26,.48,1.),vec3(1.,.29,.24),step(0.,mix(heart.x,identity.x,settle)));
  vColor=mix(vec3(.87,.93,1.),tint,step(.69,v)*.89+signal*.1);
  vAlpha=(.38+.45*light+.15*signal)*smoothstep(0.,.32+v*.56,start+.06);
  vAlpha*=1.-smoothstep(.42,.64,abs(gl_Position.x/gl_Position.w-center.x)*(1.-mobile));
}`;

export const story: ParticleStory = {
  vertexShader, targets,
  sequence(timeline, articles) {
    articles.forEach((article, i) => {
      if (i) {
        const lines = article.querySelectorAll('h2 span');
        const stagger = i === 3 ? .16 : .04;
        timeline.fromTo(article, {autoAlpha:0}, {autoAlpha:1,duration:.14}, i-.06)
          .fromTo(article.querySelector('small'), {y:6,letterSpacing:'.24em'},
            {y:0,letterSpacing:'.16em',duration:.26}, i-.06)
          .fromTo(lines, {y:16,clipPath:'inset(0 0 100%)',opacity:0},
            {y:0,clipPath:'inset(0 0 0%)',opacity:1,stagger,duration:.27,ease:'power1.out'}, i-.04)
          .fromTo(article.querySelector('p'), {y:8,opacity:0},
            {y:0,opacity:1,duration:.18}, i+.14+stagger*(lines.length-1));
      }
      if (i < articles.length-1) timeline.to(article, {autoAlpha:0,duration:.22}, i+.72);
      else timeline.fromTo(article.querySelector('a'), {autoAlpha:0,y:8}, {autoAlpha:1,y:0,duration:.18}, i+.56);
    });
  }
};
