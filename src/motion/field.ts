/** Sparse, bounded cell pool. No permanent grid, background fill or full-screen cell scan. */
interface Cell { key: string; x: number; y: number; energy: number; phase: number; color: string }
export class SignalField {
  private cells=new Map<string,Cell>();
  private spare:Cell[]=[];
  constructor(readonly cellSize=8,readonly capacity=150){}
  get activeCount(){return this.cells.size;}
  clear(){for(const cell of this.cells.values())this.spare.push(cell);this.cells.clear();}
  excite(x:number,y:number,radius:number,strength:number,color:string){
    const size=this.cellSize,left=Math.floor((x-radius)/size),right=Math.ceil((x+radius)/size);
    const top=Math.floor((y-radius)/size),bottom=Math.ceil((y+radius)/size);
    for(let row=top;row<=bottom;row++)for(let col=left;col<=right;col++){
      const cx=(col+.5)*size,cy=(row+.5)*size,distance=Math.hypot(cx-x,cy-y);
      if(distance>radius)continue;
      const seed=Math.sin(col*127.1+row*311.7)*43758.5453,phase=seed-Math.floor(seed);
      if(phase>.42)continue; // Deliberate negative space, stable as the pointer moves.
      const energy=Math.pow(1-distance/radius,1.5)*strength;
      if(energy<.035)continue;
      const key=`${col}:${row}`;let cell=this.cells.get(key);
      if(!cell){
        if(this.cells.size>=this.capacity){const oldest=this.cells.keys().next().value!;const recycled=this.cells.get(oldest)!;this.cells.delete(oldest);this.spare.push(recycled);}
        cell=this.spare.pop()??{key:'',x:0,y:0,energy:0,phase:0,color:''};
        Object.assign(cell,{key,x:col*size,y:row*size,energy:0,phase,color});this.cells.set(key,cell);
      }
      cell.energy=Math.max(cell.energy,energy);cell.color=color;
    }
  }
  step(dt:number){
    for(const [key,cell] of this.cells){cell.energy*=Math.exp(-dt*4.4);if(cell.energy<.014){this.cells.delete(key);this.spare.push(cell);}}
  }
  draw(ctx:CanvasRenderingContext2D,seconds:number){
    for(const cell of this.cells.values()){
      // Distinct low-frequency oscillators, gently gated rather than strobing at random.
      const wave=.5+.5*Math.sin(seconds*(2.1+cell.phase*2.7)+cell.phase*21);
      const gate=.5+.5*Math.sin(seconds*1.7-cell.phase*17);
      ctx.globalAlpha=cell.energy*(.12+.12*wave)*(.65+.35*gate);
      ctx.fillStyle=cell.color;
      const inset=1+cell.phase*.6;
      ctx.fillRect(cell.x+inset,cell.y+inset,this.cellSize-inset*2,this.cellSize-inset*2);
    }
    ctx.globalAlpha=1;
  }
}
