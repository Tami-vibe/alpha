// Coordinates match the 1346 × 1168 portrait. The crown, face, jaw and
// collar have separate depth profiles. Keep motion within the frontal view.
import { BufferGeometry, Float32BufferAttribute, Mesh, MeshBasicMaterial,
  Group, DoubleSide, SRGBColorSpace, Texture, Vector3, Quaternion, CircleGeometry,
  AdditiveBlending, CubicBezierCurve3 } from 'three';

const width = 1346, height = 1168;
const profile = [
  // height down the image, center, half width, front depth
  [-40,698,1,1],[-30,698,14,9],[-14,694,96,73],
  [0,691,128,97],[16,688,160,119],[45,676,208,156],[110,665,273,205],
  [212,676,309,260],[302,684,321,282],[410,685,335,274],
  [498,686,316,270],[586,691,252,281],[670,695,217,273],
  [744,693,183,250],[793,696,184,202],[834,690,193,150],
  [909,696,221,139],[974,678,275,133],[1030,685,349,143],
  [1095,684,593,170],[1168,676,670,187],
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
    + 40*bump(6,524,38,118) + 44*bump(6,582,48,38)  // bridge and tip
    + 23*bump(146,531,80,64) - 15*bump(116,437,65,45)
    + 26*bump(7,684,94,61) + 32*bump(8,796,81,48);
  return new Vector3(x-width/2,height/2-y,z);
}

export function createPortrait(image: HTMLCanvasElement) {
  const crown=image.height-height;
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
      uv.push(x/width,1-(y+crown)/image.height);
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

  const bust = surface(80,100,(u,v)=>{
    const x=u*width,y=v*image.height-crown;
    return [point(x,y),x,y];
  });
  // The collar stays aligned with the chest as the skull turns.
  const torsoGeometry=bust.geometry.getAttribute('position');
  const base=torsoGeometry.array.slice();
  const glint=new MeshBasicMaterial({color:0xa7dcff,vertexColors:true,transparent:true,depthWrite:false,blending:AdditiveBlending});
  const ceramicLight=glint.clone();
  ceramicLight.color.setHex(0x4982ff);
  const lens=new CircleGeometry(1,14);
  const falloff=new Float32BufferAttribute(new Float32Array(lens.getAttribute('position').count*4),4);
  falloff.setXYZW(0,1,1,1,1);
  lens.setAttribute('color',falloff);
  // Reflections move along the actual shell seams in the head's local space.
  const amber=ceramicLight.clone();
  amber.color.setHex(0xff6330);
  const seams=[
    new CubicBezierCurve3(point(412,361),point(385,292),point(375,233),point(435,182)),
    new CubicBezierCurve3(point(966,333),point(978,295),point(966,247),point(927,220)),
    new CubicBezierCurve3(point(721,186),point(763,131),point(786,157),point(855,66)),
  ].map((path,i)=>{
    const light=new Mesh(lens,glint), halo=new Mesh(lens,i===0?amber:ceramicLight);
    head.add(light,halo);
    const tangent=new Vector3();
    return (x:number,y:number,power:number)=>{
      light.visible=halo.visible=power>.01;
      if(!light.visible)return;
      const t=Math.min(1,Math.max(0,.5+(i===2?x*2.8-y*2:-y*7)));
      path.getPoint(t,light.position);
      light.position.z+=38;
      halo.position.copy(light.position);
      path.getTangent(t,tangent);
      light.rotation.z=halo.rotation.z=Math.atan2(tangent.y,tangent.x);
      const size=power*(1+(i===0?-x:x)*2);
      light.scale.set(size*44,size*8,1);
      halo.scale.set(size*105,size*65,1);
    };
  });
  // The illuminated ceramic ear caps ride on independent short sliding joints.
  const ears=[1,-1].map(sign=>{
    const cx=sign>0?381:994,cy=sign>0?449:442;
    const cap=surface(44,7,(u,v)=>{
      const angle=u*2*Math.PI, dy=67*v*Math.sin(angle);
      const x=cx+18*v*Math.cos(angle)+sign*.14*dy, y=cy+dy;
      const p=point(x,y);
      p.z+=6;
      return [p,x,y];
    });
    const light=new Mesh(lens,glint),halo=new Mesh(lens,ceramicLight);
    head.add(light,halo);
    return (travel:number)=>{
      cap.position.set(-sign*travel*3,0,travel*5);
      light.visible=halo.visible=travel>.01;
      if(!light.visible)return;
      const angle=travel*2.5-1.25, dy=67*Math.sin(angle);
      light.position.copy(point(cx-18*sign*Math.cos(angle)+sign*.14*dy,cy+dy)).add(cap.position);
      light.position.z+=10;
      light.scale.set(12,24,1);
      light.rotation.z=sign*.14;
      halo.position.copy(light.position);
      halo.position.z+=30;
      halo.scale.set(56,83,1);
      halo.rotation.z=sign*.14;
    };
  });
  const eyes=[1,-1].map(sign=>{
    const cx=sign>0?579:810, cy=sign>0?438:433;
    const globeRadius=79;
    const anchor=point(cx,cy);
    anchor.z+=3-globeRadius;
    // Trace the palpebral opening from outer corner to tear duct.
    function margin(u:number) {
      const x=cx+sign*(u*132-70);
      const arch=Math.pow(Math.sin(Math.PI*u),.86);
      const baseline=cy+6+u*12;
      return {x,top:baseline-26*arch,bottom:baseline+8.5*arch,arch};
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
      const y=top-(1-v)*36*arch+1;
      // Skin stretches above the lash line while the lashes travel together.
      const shut=y+(bottom-top)*Math.min(1,v*1.33);
      return [cornea(x,y,2),x,y,cornea(x,shut,2)];
    });
    // Rotate the eye's sampling direction around the globe center. Its aperture
    // remains registered to the lids, even at the limits of the gaze.
    const uv=eye.geometry.getAttribute('uv');
    const rest=uv.array.slice();
    const sparkle=new Mesh(lens,glint);
    head.add(sparkle);
    const weights=Float32Array.from({length:uv.count},(_,i)=>{
      const x=rest[2*i]*width-cx,y=(1-rest[2*i+1])*image.height-crown-cy;
      const edge=Math.min(1,Math.max(0,(60-Math.abs(x))/21))*Math.min(1,Math.max(0,(23-Math.abs(y))/10));
      return edge*Math.sqrt(Math.max(0,globeRadius**2-x*x-y*y));
    });
    return (blink:number,yaw:number,pitch:number,energy:number)=>{
      lid.morphTargetInfluences![0]=blink;
      const dx=Math.sin(yaw),dy=Math.sin(pitch);
      sparkle.visible=energy>0&&blink<.17;
      if(sparkle.visible){
        sparkle.position.copy(cornea(cx+5+dx*globeRadius,cy-4+dy*globeRadius,2));
        sparkle.scale.set(3+energy*9,3+energy*3,1);
      }
      for(let i=0;i<uv.count;i++){
        uv.setXY(i,rest[2*i]-weights[i]*dx/width,rest[2*i+1]+weights[i]*dy/height);
      }
      uv.needsUpdate=true;
    };
  });
  const joint=new Vector3(), inverse=new Quaternion();
  return {
    head,
    pose(yaw:number,pitch:number,breath:number,blink:number,eyeX:number,eyeY:number,energy:number){
      head.rotation.set(pitch,yaw,-yaw*.17);
      head.position.y=breath;
      // Inverse joint transform below the jaw keeps the shoulders planted.
      inverse.copy(head.quaternion).invert();
      for(let i=0;i<torsoGeometry.count;i++){
        const k=i*3;
        if(base[k+1]>-244)continue;
        const t=Math.min(1,(-base[k+1]-244)/201);
        joint.fromArray(base,k).applyQuaternion(inverse);
        const w=t*t*(3-2*t);
        torsoGeometry.setXYZ(i,base[k]+w*(joint.x-base[k]),base[k+1]+w*(joint.y-base[k+1]),base[k+2]+w*(joint.z-base[k+2]));
      }
      torsoGeometry.needsUpdate=true;
      amber.opacity=glint.opacity=ceramicLight.opacity=.96*energy;
      for(const reflect of seams)reflect(eyeX,eyeY,energy);
      ears[0](energy*(1-Math.max(0,eyeX)*4));
      ears[1](energy*(1+Math.min(0,eyeX)*4));
      for(const move of eyes) move(blink,eyeX,eyeY,energy);
    },
    dispose(){
      for(const mesh of meshes)mesh.geometry.dispose();
      amber.dispose();ceramicLight.dispose();glint.dispose();lens.dispose();material.dispose();texture.dispose();
    }
  };
}
