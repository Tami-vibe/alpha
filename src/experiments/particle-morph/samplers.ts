import { logoOuter, heartRound } from './brand-mark';

/** Normalized source geometry. Sampling happens on configuration changes, never per frame. */
export type MorphShape =
  | { kind: 'alpha' }
  | { kind: 'brand' }
  | { kind: 'greek' }
  | { kind: 'text'; text: string; font?: string }
  | { kind: 'svg'; src: string }
  | { kind: 'mesh'; geometry: MeshGeometry };
interface MeshGeometry {
  attributes: { position: { count: number; getX(i:number):number; getY(i:number):number; getZ(i:number):number } };
  index?: { count: number; getX(i:number):number } | null;
}
export function randomSource(seed=731) {
  return ()=>{seed|=0;seed=seed+0x6d2b79f5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
}
function normalize(points:Float32Array) {
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<points.length;i++){const axis=i%3;min[axis]=Math.min(min[axis],points[i]);max[axis]=Math.max(max[axis],points[i]);}
  const scale=4.2/Math.max(...max.map((v,i)=>v-min[i]),.001);
  for(let i=0;i<points.length;i++)points[i]=(points[i]-(min[i%3]+max[i%3])*.5)*scale;
  return points;
}
/** Surface-area weighted sampling, accepting indexed or non-indexed Three BufferGeometry. */
export function sampleMesh(geometry:MeshGeometry,count:number):Float32Array {
  const p=geometry.attributes.position,index=geometry.index,triangles=Math.floor((index?.count??p.count)/3);
  const areas=new Float64Array(triangles),random=randomSource();let total=0;
  const vertex=(i:number)=>index?index.getX(i):i;
  for(let i=0;i<triangles;i++){
    const a=vertex(i*3),b=vertex(i*3+1),c=vertex(i*3+2);
    const ux=p.getX(b)-p.getX(a),uy=p.getY(b)-p.getY(a),uz=p.getZ(b)-p.getZ(a);
    const vx=p.getX(c)-p.getX(a),vy=p.getY(c)-p.getY(a),vz=p.getZ(c)-p.getZ(a);
    total+=Math.hypot(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx)*.5;areas[i]=total;
  }
  if(!total)throw Error('The source mesh needs non-degenerate triangles.');
  const points=new Float32Array(count*3);
  for(let i=0;i<count;i++){
    const target=random()*total;let lo=0,hi=triangles-1;
    while(lo<hi){const mid=(lo+hi)>>>1;if(areas[mid]<target)lo=mid+1;else hi=mid;}
    const a=vertex(lo*3),b=vertex(lo*3+1),c=vertex(lo*3+2),u=Math.sqrt(random()),v=random();
    points[i*3]=p.getX(a)*(1-u)+p.getX(b)*u*(1-v)+p.getX(c)*u*v;
    points[i*3+1]=p.getY(a)*(1-u)+p.getY(b)*u*(1-v)+p.getY(c)*u*v;
    points[i*3+2]=p.getZ(a)*(1-u)+p.getZ(b)*u*(1-v)+p.getZ(c)*u*v;
  }
  return normalize(points);
}
export async function sampleShape(shape:MorphShape,count:number):Promise<Float32Array> {
  if(shape.kind==='mesh')return sampleMesh(shape.geometry,count);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('Shape sampling needs Canvas 2D.');
  ctx.fillStyle='#fff';
  if(shape.kind==='brand'){
    // Use the Identity vector itself, not a reconstruction of the crown/heart.
    ctx.save();const scale=440/521.66;
    ctx.translate(256-452.1*scale/2,256-521.66*scale/2);ctx.scale(scale,scale);
    ctx.fill(new Path2D(logoOuter+heartRound),'evenodd');ctx.restore();
  }else if(shape.kind==='greek'){
    // U+03B1 is the Greek lowercase alpha, with a loop and crossing right-hand stroke.
    // A mathematical serif face distinguishes it from a single-storey Latin 'a'.
    ctx.font="italic 430px 'Times New Roman', serif";
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('α',256,256);
  }else if(shape.kind==='alpha'){
    // A geometric, extruded Alpha initial: outer silhouette, counter, and crossbar.
    const outline=new Path2D('M 62 452 L 216 60 L 296 60 L 450 452 L 356 452 L 320 353 L 190 353 L 154 452 Z M 220 272 L 290 272 L 255 173 Z');
    ctx.fill(outline,'evenodd');
  }else if(shape.kind==='text'){
    const text=shape.text.trim().slice(0,16)||'A';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font=`600 300px ${shape.font??'Arial'}`;const size=Math.min(360,440/ctx.measureText(text).width*300);
    ctx.font=`600 ${size}px ${shape.font??'Arial'}`;ctx.fillText(text,256,270);
  }else{
    const image=new Image();image.crossOrigin='anonymous';
    await new Promise<void>((resolve,reject)=>{image.onload=()=>resolve();image.onerror=()=>reject(Error('The SVG/image source could not be loaded.'));image.src=shape.src;});
    const ratio=Math.min(440/image.width,440/image.height);ctx.drawImage(image,256-image.width*ratio/2,256-image.height*ratio/2,image.width*ratio,image.height*ratio);
  }
  const pixels=ctx.getImageData(0,0,512,512).data,candidates:number[]=[],contour:number[]=[];
  const filled=(x:number,y:number)=>x>=0&&x<512&&y>=0&&y<512&&pixels[(y*512+x)*4+3]>128;
  for(let y=0;y<512;y+=2)for(let x=0;x<512;x+=2)if(filled(x,y)){
    candidates.push(x,y);
    // This detects the outer silhouette AND inner cutout from the same fill mask.
    if(shape.kind==='brand'&&(!filled(x-2,y)||!filled(x+2,y)||!filled(x,y-2)||!filled(x,y+2)))contour.push(x,y);
  }
  if(!candidates.length)throw Error('The source shape has no visible pixels.');
  const points=new Float32Array(count*3),random=randomSource();
  for(let i=0;i<count;i++){
    // Keep most particles in the solid mass; reserve 20% to sharpen the emblem's edges.
    const pool=shape.kind==='brand'&&i%5===0&&contour.length?contour:candidates;
    const pixel=Math.floor(random()*pool.length/2)*2;
    const jitter=shape.kind==='brand'?.5:random()*2;
    points[i*3]=(pool[pixel]+jitter-256)/100;
    points[i*3+1]=(256-pool[pixel+1]-jitter)/100;
    points[i*3+2]=(shape.kind==='brand'||shape.kind==='greek')?(random()-.5)*.10:(random()<.7?(random()<.5?-.22:.22):(random()-.5)*.44);
  }
  return normalize(points);
}
export function sampleNarrativeTargets(count:number){
  const scatter=new Float32Array(count*3),random=randomSource(915);
  for(let i=0;i<count;i++){
    scatter[i*3]=(random()-.5)*20;scatter[i*3+1]=(random()-.5)*13;scatter[i*3+2]=(random()-.5)*18;
  }
  // A non-radial volume: near fly-bys plus a much wider, deep background.
  // These immutable world coordinates are recycled behind the near plane by the shader.
  const warpField=new Float32Array(count*3),warpRandom=randomSource(867);
  for(let i=0;i<count;i++){
    const width=i%10<2?3:i%10<5?10:70;
    warpField[i*3]=(warpRandom()-.5)*width*2;
    warpField[i*3+1]=(warpRandom()-.5)*width*2;
    warpField[i*3+2]=-warpRandom()*420;
  }
  return {scatter,warpField};
}
