import type { LoadedSprite } from './sprites';
import type { CursorSection } from './types';
interface Layer { key:string; sprite:LoadedSprite|null; profile:CursorSection; opacity:number; target:number }
/** Uses the existing overlay context and frame scheduler; no React state or extra RAF. */
export class ContextualCursor {
  x=0;y=0;vx=0;vy=0;speed=0;targetX=0;targetY=0;lastActivity=-Infinity;
  profile:CursorSection={mode:'off'};section='';private seeded=false;private layers:Layer[]=[];
  constructor(private smoothing=13,private idleDelay=.65){}
  get layerCount(){return this.layers.filter(layer=>layer.opacity>.005).length;}
  get alive(){return this.layers.some(layer=>layer.opacity>.005||layer.target>.005);}
  setProfile(section:string,profile:CursorSection,sprite:LoadedSprite|null){
    const key=`${section}:${profile.sprite??profile.mode}:${profile.color}`;
    this.section=section;this.profile=profile;
    const current=this.layers.find(layer=>layer.key===key&&layer.target===1);
    if(current){current.sprite=sprite;current.profile=profile;return;}
    for(const layer of this.layers)layer.target=0;
    if(profile.mode!=='off'&&profile.mode!=='pixels'){
      let layer=this.layers.find(layer=>layer.key===key);
      if(layer){layer.target=1;layer.profile=profile;layer.sprite=sprite;}
      else this.layers.push({key,profile,sprite,opacity:0,target:1});
      if(this.layers.length>4)this.layers.splice(0,this.layers.length-4);
    }
  }
  move(x:number,y:number,now:number,dt:number){
    const previousX=this.targetX,previousY=this.targetY;
    this.targetX=x;this.targetY=y;
    if(!this.seeded){this.x=x+10;this.y=y+10;this.seeded=true;}
    this.vx=(x-previousX)/Math.max(.008,dt);this.vy=(y-previousY)/Math.max(.008,dt);
    this.speed=Math.min(1400,Math.hypot(this.vx,this.vy));this.lastActivity=now;
  }
  wake(now:number){this.lastActivity=now;}
  hide(){this.profile={mode:'off'};for(const layer of this.layers)layer.target=0;}
  clear(){this.layers=[];this.seeded=false;this.speed=0;this.profile={mode:'off'};this.section='';}
  step(dt:number,now:number){
    const blend=1-Math.exp(-this.smoothing*dt);
    this.x+=(this.targetX+10-this.x)*blend;this.y+=(this.targetY+10-this.y)*blend;
    this.speed*=Math.exp(-dt*5);
    const active=now-this.lastActivity<this.idleDelay;
    for(const layer of this.layers){
      const target=active?layer.target:0;
      layer.opacity+=(target-layer.opacity)*(1-Math.exp(-dt*(target?12:9)));
    }
    this.layers=this.layers.filter(layer=>layer.target>0||layer.opacity>.005);
    // Once idle fades, targets must be zero so the shared RAF can actually sleep.
    if(!active)for(const layer of this.layers)layer.target=0;
  }
  draw(ctx:CanvasRenderingContext2D,time:number,visibility=1){
    for(const layer of this.layers){
      const alpha=layer.opacity*(layer.profile.opacity??.42)*visibility;if(alpha<.003)continue;
      ctx.save();ctx.translate(this.x,this.y);ctx.globalAlpha=alpha;
      if(layer.profile.mode==='flow'){
        ctx.fillStyle=layer.profile.color??'#4776ff';
        for(let i=0;i<7;i++){
          const phase=time*.65+i/7,angle=phase*2.4;
          const x=-i*7,y=Math.sin(angle)*8;
          ctx.globalAlpha=alpha*(1-i/9);ctx.fillRect(x-3,y-3,5,5);
        }
      }else if(layer.sprite){
        const {image,frame}=layer.sprite,size=(layer.profile.size??32)*( .92+.08*layer.opacity);
        const turn=layer.profile.sprite==='arrow'?Math.atan2(this.vy,this.vx||1)*.12:Math.sin(time*.7)*.12;
        ctx.rotate(turn);
        const ratio=frame?frame.height/frame.width:image.naturalHeight/image.naturalWidth;
        if(frame)ctx.drawImage(image,frame.x,frame.y,frame.width,frame.height,-size/2,-size*ratio/2,size,size*ratio);
        else ctx.drawImage(image,-size/2,-size*ratio/2,size,size*ratio);
      }
      ctx.restore();
    }
  }
}
