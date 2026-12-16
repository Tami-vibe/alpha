import type { ExplosionPreset } from './types';
import type { LoadedSprite } from './sprites';
export const presets: Record<string, ExplosionPreset> = {
  precise: { quantity: 14, force: 190, gravity: 340, drag: 1.9, duration: 1.15, size: [10, 24], spread: Math.PI * 2, direction: -Math.PI / 2, rotation: 3.4, trails: 2 },
  bloom: { quantity: 24, force: 260, gravity: 280, drag: 1.4, duration: 1.6, size: [12, 30], spread: Math.PI * 2, direction: -Math.PI / 2, rotation: 4.5, trails: 2 },
  directional: { quantity: 12, force: 260, gravity: 400, drag: 1.5, duration: 1.2, size: [10, 22], spread: Math.PI * .7, direction: -Math.PI / 2, rotation: 3, trails: 1 },
};
interface Particle {
  active: boolean; x: number; y: number; vx: number; vy: number;
  age: number; duration: number; size: number; angle: number; spin: number;
  gravity: number; drag: number; trails: number; sprite: LoadedSprite | null;
}
export function positionAt(p: Pick<Particle, 'x'|'y'|'vx'|'vy'|'drag'|'gravity'>, age: number): [number, number] {
  const travel = p.drag > .001 ? (1 - Math.exp(-p.drag * age)) / p.drag : age;
  return [p.x + p.vx * travel, p.y + p.vy * travel + .5 * p.gravity * age * age];
}
export class ParticlePool {
  readonly particles: Particle[];
  private cursor = 0;
  constructor(capacity = 160, private random = Math.random) {
    this.particles = Array.from({length: Math.max(1, Math.min(512, capacity))}, () => ({active:false,x:0,y:0,vx:0,vy:0,age:0,duration:1,size:0,angle:0,spin:0,gravity:0,drag:0,trails:0,sprite:null}));
  }
  get activeCount() { let count=0; for (const p of this.particles) if(p.active) count++; return count; }
  clear() { for (const p of this.particles) { p.active=false; p.sprite=null; } }
  burst(x: number, y: number, sprites: readonly LoadedSprite[], preset: ExplosionPreset) {
    if (!sprites.length || !Number.isFinite(x+y)) return;
    const random=this.random;
    for(let i=0;i<Math.min(this.particles.length,preset.quantity);i++) {
      const p=this.particles[this.cursor]; this.cursor=(this.cursor+1)%this.particles.length;
      const angle=preset.direction+(random()-.5)*preset.spread;
      const speed=preset.force*(.45+random()*.75);
      Object.assign(p,{active:true,x,y,vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed-40,age:0,
        duration:Math.max(.1,preset.duration*(.75+random()*.5)),size:preset.size[0]+random()*(preset.size[1]-preset.size[0]),
        // A preset without rotation stays upright.
        angle:preset.rotation?random()*Math.PI*2:0,spin:(random()-.5)*preset.rotation*2,
        gravity:preset.gravity,drag:preset.drag,trails:Math.min(3,Math.max(0,Math.floor(preset.trails))),sprite:sprites[Math.floor(random()*sprites.length)]});
    }
  }
  step(dt: number) {
    for(const p of this.particles) if(p.active) {p.age+=dt;if(p.age>=p.duration) {p.active=false;p.sprite=null;}}
  }
  draw(ctx: CanvasRenderingContext2D) {
    for(const p of this.particles) {
      if(!p.active || !p.sprite) continue;
      const progress=p.age/p.duration,fade=1-Math.pow(Math.max(0,(progress-.45)/.55),2);
      const scale=(.3+.7*(1-Math.pow(1-Math.min(1,progress*10),3)))*(1-.35*progress);
      for(let trail=p.trails;trail>=0;trail--) {
        const age=Math.max(0,p.age-trail*.025),drag=p.drag;
        const travel=drag>.001?(1-Math.exp(-drag*age))/drag:age;
        const x=p.x+p.vx*travel,y=p.y+p.vy*travel+.5*p.gravity*age*age;
        const size=p.size*scale;
        ctx.save();ctx.translate(x,y);ctx.rotate(p.angle+p.spin*age);
        ctx.globalAlpha=fade*(trail===0?1:.065/trail);
        const {image,frame}=p.sprite;
        const ratio=frame?frame.height/frame.width:image.naturalHeight/image.naturalWidth;
        if(frame)ctx.drawImage(image,frame.x,frame.y,frame.width,frame.height,-size/2,-size*ratio/2,size,size*ratio);
        else ctx.drawImage(image,-size/2,-size*ratio/2,size,size*ratio);
        ctx.restore();
      }
    }
  }
}
