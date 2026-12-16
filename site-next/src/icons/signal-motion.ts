/** Gapped native squares with one red cell following the exterior outline. */
type Cell={x:number;y:number;width?:number;height?:number};
const grids=new Map<string,Cell[]>();
const routes=new Map<string,number[]>();
function sourceCells(markup:string):Cell[]{
 const cached=grids.get(markup);if(cached)return cached;
 const svg=new DOMParser().parseFromString(markup,'image/svg+xml'),ctx=document.createElement('canvas').getContext('2d')!,cells:Cell[]=[];
 const paths=[...svg.querySelectorAll('path,polygon,rect')].flatMap(node=>{
  let path:Path2D;
  if(node.tagName==='path')path=new Path2D(node.getAttribute('d')!);
  else if(node.tagName==='polygon'){const points=node.getAttribute('points')!.trim().split(/[\s,]+/).map(Number);path=new Path2D();path.moveTo(points[0],points[1]);for(let i=2;i<points.length;i+=2)path.lineTo(points[i],points[i+1]);path.closePath();}
  else{const x=Number(node.getAttribute('x')),y=Number(node.getAttribute('y')),width=Number(node.getAttribute('width')),height=Number(node.getAttribute('height'));if(![x,y,width,height].every(Number.isInteger)){cells.push({x,y,width,height});return [];}path=new Path2D();path.rect(x,y,width,height);}
  return [{path,rule:node.getAttribute('fill-rule')==='evenodd'?'evenodd':'nonzero'} as const];
 });
 for(let y=0;y<24;y++)for(let x=0;x<24;x++)if(paths.some(p=>ctx.isPointInPath(p.path,x+.5,y+.5,p.rule)))cells.push({x,y});
 // Match the original Alpha document: 1.7-unit squares at a 2-unit pitch.
 // Preserve archived Alpha cells verbatim; group finer official cells on that lattice.
 if(!cells.some(c=>c.width)&&!markup.includes('data-alpha-preserve-grid="true"')){
  const blocks=new Map<string,Cell>();
  for(const c of cells){const col=Math.max(0,Math.min(10,Math.floor((c.x-1)/2))),row=Math.max(0,Math.min(10,Math.floor((c.y-1)/2)));blocks.set(`${col},${row}`,{x:1+col*2,y:1+row*2,width:1.7,height:1.7});}
  const matched=[...blocks.values()];grids.set(markup,matched);return matched;
 }
 grids.set(markup,cells);return cells;
}
/** Trace exposed, clockwise boundary edges. Interior text strokes never join the chase. */
function outlineRoute(cells:Cell[],key:string):number[]{
 const cached=routes.get(key);if(cached)return cached;
 const owner=new Map<string,number>();
 cells.forEach((c,i)=>{for(let y=Math.floor(c.y);y<Math.ceil(c.y+(c.height??1));y++)for(let x=Math.floor(c.x);x<Math.ceil(c.x+(c.width??1));x++)owner.set(`${x},${y}`,i);});
 const outside=new Set<string>(['-1,-1']),queue:[number,number][]=[[-1,-1]];
 for(let i=0;i<queue.length;i++){const[x,y]=queue[i];for(const[dx,dy]of[[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,ny=y+dy,k=`${nx},${ny}`;if(nx< -1||nx>24||ny< -1||ny>24||owner.has(k)||outside.has(k))continue;outside.add(k);queue.push([nx,ny]);}}
 type Edge={x:number;y:number;end:string;direction:number;cell:number;used:boolean};
 const edges:Edge[]=[],from=new Map<string,Edge[]>();
 const add=(x:number,y:number,ex:number,ey:number,direction:number,cell:number)=>{const edge={x,y,end:`${ex},${ey}`,direction,cell,used:false};edges.push(edge);const k=`${x},${y}`;from.set(k,[...(from.get(k)??[]),edge]);};
 for(const[k,cell]of owner){const[x,y]=k.split(',').map(Number);if(outside.has(`${x},${y-1}`))add(x,y,x+1,y,0,cell);if(outside.has(`${x+1},${y}`))add(x+1,y,x+1,y+1,1,cell);if(outside.has(`${x},${y+1}`))add(x+1,y+1,x,y+1,2,cell);if(outside.has(`${x-1},${y}`))add(x,y+1,x,y,3,cell);}
 edges.sort((a,b)=>a.y-b.y||a.x-b.x||a.direction-b.direction);
 const route:number[]=[],seen=new Set<number>();
 for(const first of edges){if(first.used)continue;let edge:Edge|undefined=first;while(edge&&!edge.used){edge.used=true;if(!seen.has(edge.cell)){route.push(edge.cell);seen.add(edge.cell);}const direction:number=edge.direction;edge=(from.get(edge.end)??[]).filter(e=>!e.used).sort((a,b):number=>{const priority=(d:number):number=>[1,0,3,2].indexOf((d-direction+4)%4);return priority(a.direction)-priority(b.direction);})[0];}}
 if(!route.length&&cells.length)route.push(0);routes.set(key,route);return route;
}
export function signalMotionLabel(_name:string,source='pixel'):string{return source==='line'?'Sequential stroke pulse':'Single-pixel outline chase';}
/** Cell treatments echoing the logo studies: square field, small dots, terminal symbols. */
export const pixelStyles={square:'Squares',dot:'Dots',terminal:'Terminal #',binary:'Terminal 01'} as const;
export type PixelStyle=keyof typeof pixelStyles;
export function withSignalMotion(markup:string,name:string,studio=false,source='pixel',style:PixelStyle='square'):string {
 if(source==='line'){
  if(!studio)return markup;const doc=new DOMParser().parseFromString(markup,'image/svg+xml');doc.querySelectorAll('path,line,polyline,polygon,circle,ellipse,rect').forEach((node,index)=>{node.setAttribute('data-alpha-line-pulse','');node.setAttribute('style',`--signal-delay:${((index%6)*.18-2.8).toFixed(2)}s;--signal-cycle:2.8s;--signal-phase:${(((index%6)*.18-2.8)/2.8).toFixed(6)}`);});return new XMLSerializer().serializeToString(doc.documentElement);
 }
 // Remove detached signal squares; retain and normalize the original real accent cell.
 const clean=markup.replace(/<rect\b[^>]*data-alpha-signal[^>]*\/>/g,'').replace(/\sdata-pixel-accent="[^"]*"/g,'').replace(/fill="var\(--icon-accent,[^"]*\)"/g,'fill="currentColor"');
 const cells=sourceCells(clean),route=outlineRoute(cells,clean),count=route.length,order=new Map(route.map((cell,i)=>[cell,i]));
 const duration=Math.max(2.4,count*.075),window=100/Math.max(count,1),keyframe=`alpha-outline-cell-${count}`;
 // Equal duty and phase spacing means only one native square is red at a time.
 const keyframes=`<style>@keyframes ${keyframe}{0%,${(window*.96).toFixed(5)}%{fill:#f24646}${(window*.98).toFixed(5)}%,100%{fill:currentColor}}</style>`;
 // Every treatment keeps the same cell positions and outline order; only the mark drawn in each cell changes.
 const glyphs=style==='terminal'?'#':style==='binary'?'01':'',round=(n:number)=>+n.toFixed(3);
 const geometry=cells.map((c,i)=>{const native=Boolean(c.width),inset=native?0:.075,w=c.width??.85,h=c.height??.85,x=c.x+inset,y=c.y+inset,index=order.get(i);
  const motion=index===undefined?'':` data-alpha-accent-cell="outline" data-outline-step="${index}" style="--signal-keyframe:${keyframe};--signal-cycle:${duration}s;--signal-delay:${((index/count-1)*duration).toFixed(6)}s;--signal-phase:${(index/count-1).toFixed(6)}"`;
  if(style==='dot')return `<circle cx="${round(x+w/2)}" cy="${round(y+h/2)}" r="${round(w*.36)}"${motion}/>`;
  if(glyphs)return `<text x="${round(x+w/2)}" y="${round(y+h/2)}" dy=".36em" text-anchor="middle" font-size="${round(w*1.4)}"${motion}>${glyphs[Math.round((c.x+c.y)/(native?2:1))%glyphs.length]}</text>`;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}"${motion}/>`;}).join('');
 return clean.replace(/(<svg[^>]*>)[\s\S]*<\/svg>/,`$1${keyframes}<g data-alpha-signal-motion="outline" data-outline-cells="${count}" data-pixel-style="${style}"${glyphs?' font-family="Geist Mono,ui-monospace,monospace" font-weight="700"':''}>${geometry}</g></svg>`);
}
