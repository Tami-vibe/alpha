import { initializePage } from '../../shared/layout';
import { initializeSecondaryNavigation } from '../../shared/secondary-navigation';
import './style.css';

initializePage('company');
initializeSecondaryNavigation();

// One original material for three views of the same scan. See /credits/#portrait.
// The moving boundary is evaluated in model space, including on the far cheek.
const vertexShader = `
  varying vec3 n, p, eye;
  void main() {
    n = normalMatrix * normal;
    p = position;
    vec4 view = modelViewMatrix * vec4(position, 1.);
    eye = -view.xyz;
    gl_Position = projectionMatrix * view;
  }`;
const fragmentShader = `
  varying vec3 n, p, eye;
  uniform float split, scale;
  void main() {
    vec3 N = normalize(n), V = normalize(eye);
    vec3 L = normalize(vec3(-.68, .8, .65));
    float diffuse = dot(N, L);
    float rim = pow(1.0 - abs(dot(N,V)), 2.6);
    float shine = pow(max(dot(N,normalize(V+L)),0.),21.);
    float bounce = max(dot(N,normalize(vec3(.8,.3,-.2))),0.);
    vec3 human = mix(vec3(.04,.053,.09), vec3(.9,.92,.95), smoothstep(-.45,.98,diffuse));
    human += shine*.48 + rim*.31 + bounce*.12;
    vec2 uv = gl_FragCoord.xy/scale;
    float grain = fract(sin(dot(floor(uv), vec2(12.9898,78.233)))*43758.5453);
    human += (grain-.5)*.075;
    float lines = abs(fract((p.y+.12*p.z)*29.)-.5);
    float dots = length(fract(uv/3.6)-.5);
    float back = clamp(.12+.76*bounce+.38*shine+.6*rim,.04,1.);
    vec3 digital = mix(vec3(.006,.02,.085), vec3(.08,.24,.98),back);
    digital += (.5+.5*diffuse) * vec3(.2,.4,1.) * (1.-smoothstep(.05,.29,lines));
    digital += vec3(.62,.76,1.)*(1.-smoothstep(.12,.27,dots))*back;
    float edge = p.x + .11*p.y - split;
    vec3 color = mix(human,digital,smoothstep(-.014,.014,edge));
    color = mix(color, vec3(1.,.11,.06), (1.-smoothstep(.008,.023,abs(edge))));
    gl_FragColor = vec4(color,1.);
  }`;

const canvas = document.querySelector<HTMLCanvasElement>('#identity-face')!;
const controls = document.querySelector<HTMLElement>('.identity-controls')!;
const angle = controls.querySelector('input')!;
const modes = controls.querySelectorAll('button');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let lifecycle: AbortController | undefined;

async function mount(signal: AbortSignal) {
  const context = canvas.getContext('webgl2', { alpha:true, antialias:true, powerPreference:'low-power' });
  if (!context) {
    canvas.classList.add('no-gl');
    return;
  }
  const [T, {GLTFLoader}] = await Promise.all([import('three'),import('three/addons/loaders/GLTFLoader.js')]);
  const src = new URL('./portrait.glb', import.meta.url);
  const gltf = await new GLTFLoader().loadAsync(src.href);
  if (signal.aborted) return;
  const mesh = gltf.scene.getObjectByProperty('isMesh', true) as import('three').Mesh;
  const renderer = new T.WebGLRenderer({ canvas, context, alpha:true });
  canvas.classList.remove('no-gl');
  const camera = new T.PerspectiveCamera(29,1,.1,55);
  const scene = new T.Scene();
  const uniforms = { split:{value:reduced.matches ? .42 : 3.9}, scale:{value:1} };
  const material = new T.ShaderMaterial({vertexShader,fragmentShader,uniforms});
  if (!Array.isArray(mesh.material)) mesh.material.dispose();
  mesh.material = material;
  scene.add(mesh);
  let frame = 0, previous = 0, visible = false, target = .42, drag: number | undefined;
  let yaw = angle.valueAsNumber;
  const bounded = (n:number) => Math.min(1,Math.max(n,0));
  function draw(t:number) {
    frame = 0;
    const k = reduced.matches ? 1 : 1 - Math.exp(-Math.min(64,t-previous)/135);
    previous = t;
    const scroll = reduced.matches ? 0 : bounded((72 - canvas.getBoundingClientRect().top) / canvas.clientHeight);
    const turn = angle.valueAsNumber + scroll*42;
    yaw += (turn-yaw)*k;
    const cut = target + (target === .42 ? scroll * 2.25 : 0);
    uniforms.split.value += (cut-uniforms.split.value)*k;
    mesh.rotation.set(-.055, yaw*Math.PI/180,0);
    renderer.render(scene,camera);
    if (Math.abs(cut-uniforms.split.value)>.002 || Math.abs(turn-yaw)>.03) wake();
  }
  function wake() {
    if (!frame && !document.hidden && visible && !signal.aborted) frame = requestAnimationFrame(draw);
  }
  function resize() {
    const width=canvas.clientWidth, height=canvas.clientHeight;
    if (!width || !height) return;
    camera.aspect=width/height;
    camera.position.z=Math.max(15.2, 12/camera.aspect);
    camera.position.y= .56;
    camera.updateProjectionMatrix();
    uniforms.scale.value=Math.min(devicePixelRatio,1.5);
    renderer.setPixelRatio(uniforms.scale.value);
    renderer.setSize(width,height,false);
    wake();
  }
  const viewport = new IntersectionObserver(([entry]) => {
    visible=entry.isIntersecting;
    if (visible) wake();
    else {cancelAnimationFrame(frame);frame=0;}
  });
  const observer = new ResizeObserver(resize);
  observer.observe(canvas); viewport.observe(canvas);
  for (const button of modes) button.addEventListener('click', () => {
    target=[5,.42,-5][Number(button.dataset.surface)];
    modes.forEach(el=>el.setAttribute('aria-pressed',String(el===button)));
    wake();
  }, {signal});
  angle.addEventListener('input',wake,{signal});
  canvas.addEventListener('pointerdown',e=>{
    canvas.setPointerCapture(e.pointerId);
    drag=angle.valueAsNumber-e.clientX*140/canvas.clientWidth;
  },{signal});
  canvas.addEventListener('pointermove',e=>{
    if (drag===undefined) return;
    angle.valueAsNumber=drag+e.clientX*140/canvas.clientWidth;
    wake();
  },{signal});
  canvas.addEventListener('lostpointercapture',()=>{drag=undefined;},{signal});
  document.addEventListener('visibilitychange',wake,{signal});
  window.addEventListener('scroll',wake,{passive:true,signal});
  reduced.addEventListener('change',wake,{signal});
  controls.hidden=false;
  resize();
  signal.addEventListener('abort',()=>{
    controls.hidden=true;
    cancelAnimationFrame(frame);
    observer.disconnect();viewport.disconnect();
    mesh.geometry.dispose();material.dispose();renderer.dispose();
  },{once:true});
}
function start() {
  lifecycle?.abort();
  lifecycle=new AbortController();
  void mount(lifecycle.signal).catch(() => {
    // Keep the identity and reading order available without WebGL.
    canvas.classList.add('no-gl');
  });
}
function stop(){lifecycle?.abort();}
window.addEventListener('pagehide',stop);
window.addEventListener('pageshow',e=>{if(e.persisted)start();});
if (import.meta.hot) import.meta.hot.dispose(stop);
start();
