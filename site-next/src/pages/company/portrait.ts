// Coordinates match the 1254 px original texture. The crown, face, jaw and
// collar have separate depth profiles. Keep motion within the frontal view.
import { BufferGeometry, Float32BufferAttribute, Mesh, MeshBasicMaterial,
  Group, DoubleSide, SRGBColorSpace, Texture, Vector3 } from 'three';

const side = 1254;
const half = side / 2;
const profile = [
  // height down the image, center, half width, front depth
  [0,627,4,8],[12,627,60,50],[45,625,155,126],[106,624,234,194],
  [211,624,303,257],[302,624,323,279],[411,624,331,268],
  [484,625,332,258],[570,627,302,274],[652,627,255,270],
  [753,627,222,257],[810,627,192,245],[883,627,190,217],
  [921,627,186,166],[985,627,218,126],[1080,627,321,116],
  [1140,627,513,128],[1200,627,661,156],[1254,627,711,191],
];
function point(x:number, y:number) {
  const end = profile.findIndex(row=>row[0]>=y);
  const a = profile[Math.max(0,end-1)], b = profile[end];
  const t = (y-a[0])/(b[0]-a[0]||1);
  const at = (col:number)=>a[col]+(b[col]-a[col])*t;
  const dx = x-at(1);
  const radius = Math.min(1,Math.abs(dx)/at(2));
  const bump = (cx:number, cy:number, w:number, h:number)=>
    Math.exp(-(((Math.abs(dx)-cx)/w)**2+((y-cy)/h)**2));
  const z = at(3)*Math.sqrt(1-radius*radius*.96)
    + 49*bump(8,585,42,126) + 44*bump(7,641,51,39)  // bridge and tip
    + 25*bump(150,566,77,67) - 12*bump(124,470,65,47)
    + 25*bump(10,753,97,64) + 31*bump(7,864,87,53);
  return new Vector3(x-half,half-y,z);
}

export function createPortrait(image: HTMLImageElement) {
  const texture = new Texture(image);
  texture.colorSpace=SRGBColorSpace;
  texture.needsUpdate=true;
  const material=new MeshBasicMaterial({map:texture,side:DoubleSide});
  const head=new Group();
  const meshes:Mesh[]=[];
  // Each surface owns its UVs. The upper lids articulate independently over
  // the convex eye surfaces, with the lashes attached to the moving edge.
  type Sample = (u:number,v:number)=>[Vector3,number,number,Vector3?];
  function surface(cols:number, rows:number, sample:Sample) {
    const positions:number[]=[],uv:number[]=[],indices:number[]=[],closed:number[]=[];
    for (let j=0;j<=rows;j++) for (let i=0;i<=cols;i++) {
      const [p,x,y,lid]=sample(i/cols,j/rows);
      positions.push(p.x,p.y,p.z);
      if(lid)closed.push(lid.x,lid.y,lid.z);
      uv.push(x/side,1-y/side);
      if(i<cols && j<rows) {
        const a=j*(cols+1)+i,b=a+cols+1;
        indices.push(a,b,a+1,a+1,b,b+1);
      }
    }
    const shape = new BufferGeometry();
    shape.setAttribute('position',new Float32BufferAttribute(positions,3));
    shape.setAttribute('uv',new Float32BufferAttribute(uv,2));
    if(closed.length) shape.morphAttributes.position=[new Float32BufferAttribute(closed,3)];
    shape.setIndex(indices);
    const mesh=new Mesh(shape,material);
    head.add(mesh); meshes.push(mesh);
    return mesh;
  }

  const bust = surface(70,90,(u,v)=>{
    const x=u*side,y=v*side;
    return [point(x,y),x,y];
  });
  // The collar stays aligned with the chest as the skull turns.
  const torsoGeometry=bust.geometry.getAttribute('position');
  const base=torsoGeometry.array.slice();
  const eyes=[1,-1].map(sign=>{
    const cx=sign>0?507:756, cy=475;
    const globeRadius=80;
    const anchor=point(cx,cy);
    anchor.z+=3-globeRadius;
    // Trace the palpebral opening from outer corner to tear duct.
    function margin(u:number) {
      const x=cx+sign*(u*110-54);
      const arch=Math.pow(Math.sin(Math.PI*u),.86);
      const baseline=482+u*15+(sign===1?1:0);
      return {x,top:baseline-28.7*arch,bottom:baseline+9.5*arch,arch};
    }
    function cornea(x:number,y:number,offset:number) {
      const p=point(x,y);
      const depth=anchor.z+Math.sqrt(Math.max(0,globeRadius**2-(x-cx)**2-(y-cy)**2));
      p.z=Math.max(p.z+2,depth)+offset;
      return p;
    }
    const eye=surface(38,16,(u,v)=>{
      const {x,top,bottom}=margin(u);
      const y=top+(bottom-top)*v;
      return [cornea(x,y,0),x,y];
    });
    const lid=surface(40,16,(u,v)=>{
      const {x,top,bottom,arch}=margin(u);
      const y=top-(1-v)*23*arch+1;
      const shut=y+(bottom-top)*v*arch**.25;
      return [cornea(x,y,2),x,y,cornea(x,shut,2)];
    });
    // Rotate the eye's sampling direction around the globe center. Its aperture
    // remains registered to the lids, even at the limits of the gaze.
    const uv=eye.geometry.getAttribute('uv');
    const rest=uv.array.slice();
    const gaze=new Vector3();
    return (blink:number,yaw:number,pitch:number)=>{
      lid.morphTargetInfluences![0]=blink;
      for(let i=0;i<uv.count;i++){
        const x=rest[2*i]*side-cx,y=(1-rest[2*i+1])*side-cy;
        const weight=Math.min(1,Math.max(0,(50-Math.abs(x))/19)) * Math.min(1,Math.max(0,(25-Math.abs(y))/11));
        gaze.set(x,y,Math.sqrt(globeRadius**2-x*x-y*y));
        gaze.applyAxisAngle(up,-yaw*weight).applyAxisAngle(right,pitch*weight);
        uv.setXY(i,(cx+gaze.x)/side,1-(cy+gaze.y)/side);
      }
      uv.needsUpdate=true;
    };
  });
  const up=new Vector3(0,1,0),right=new Vector3(1,0,0);
  const joint=new Vector3();
  return {
    head,
    pose(yaw:number,pitch:number,breath:number,blink:number,eyeX:number,eyeY:number){
      head.rotation.set(pitch,yaw,0);
      head.position.y=breath;
      // Inverse joint transform below the jaw keeps the shoulders planted.
      const inverse=head.quaternion.clone().invert();
      for(let i=0;i<torsoGeometry.count;i++){
        const k=i*3;
        if(base[k+1]>-189)continue;
        const t=Math.min(1,(-base[k+1]-189)/290);
        joint.fromArray(base,k).applyQuaternion(inverse);
        const w=t*t*(3-2*t);
        torsoGeometry.setXYZ(i,base[k]+w*(joint.x-base[k]),base[k+1]+w*(joint.y-base[k+1]),base[k+2]+w*(joint.z-base[k+2]));
      }
      torsoGeometry.needsUpdate=true;
      for(const move of eyes) move(blink,eyeX,eyeY);
    },
    dispose(){
      for(const mesh of meshes)mesh.geometry.dispose();
      material.dispose(); texture.dispose();
    }
  };
}
