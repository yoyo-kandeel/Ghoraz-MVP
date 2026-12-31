import * as THREE from 'three';
import type { TrafficCar } from '../game/traffic';
/** Lightweight original meshes for the new traffic types. */
export function createSpecialTraffic(id:string){
  const root=new THREE.Group(), body=new THREE.Group();root.add(body);
  const owned:THREE.Material[]=[];
  const standard=(color:number)=>{const m=new THREE.MeshStandardMaterial({color,roughness:.7});owned.push(m);return m;};
  const black=standard(0x202126),metal=standard(0x93999a),paint=standard(id==='tuk-tuk'?0xe4b838:0x28445c),skin=standard(0x9d7955),cloth=standard(0x445566);
  const front=new THREE.MeshStandardMaterial({color:0xffefcf,emissive:0xffedbd,emissiveIntensity:1.4});
  const rear=new THREE.MeshStandardMaterial({color:0xc72223,emissive:0xee1010,emissiveIntensity:.5});
  const amber=[-1,1].map(()=>new THREE.MeshStandardMaterial({color:0xaf6510,emissive:0xffa200,emissiveIntensity:0}));
  const box=(p:THREE.Object3D,m:THREE.Material,x:number,y:number,z:number,w:number,h:number,l:number)=>{
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,l),m);mesh.position.set(x,y,z);p.add(mesh);return mesh;
  };
  const ellipsoid=(p:THREE.Object3D,m:THREE.Material,x:number,y:number,z:number,w:number,h:number,l:number)=>{
    const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,12,8),m);mesh.position.set(x,y,z);mesh.scale.set(w,h,l);p.add(mesh);return mesh;
  };
  const wheels:THREE.Group[]=[],legs:THREE.Group[]=[];
  function wheel(x:number,z:number,r:number){
    const pivot=new THREE.Group();pivot.position.set(x,r,z);root.add(pivot);wheels.push(pivot);
    const tyre=new THREE.Mesh(new THREE.CylinderGeometry(r,r,.13,16).rotateZ(Math.PI/2),black);pivot.add(tyre);
    const rim=new THREE.Mesh(new THREE.CylinderGeometry(r*.58,r*.58,.145,12).rotateZ(Math.PI/2),metal);pivot.add(rim);
  }
  if(id==='camel'){
    const fur=standard(0xb98d5c),dark=standard(0x725139);
    ellipsoid(body,fur,0,1.22,-.15,.39,.50,.85);ellipsoid(body,fur,0,1.69,-.27,.36,.46,.49);
    const neck=ellipsoid(body,fur,0,1.65,.54,.19,.57,.20);neck.rotation.x=.65;
    ellipsoid(body,fur,0,2.05,.84,.19,.21,.33);ellipsoid(body,dark,0,2.02,1.08,.15,.12,.15);
    for(const x of [-.23,.23])for(const z of [-.67,.55]){
      const leg=new THREE.Group();leg.position.set(x,1.08,z);body.add(leg);legs.push(leg);
      box(leg,fur,0,-.51,0,.13,1,.15);box(leg,dark,0,-1.02,.02,.18,.12,.24);
    }
  }else if(id==='tuk-tuk'){
    wheel(0,.93,.28);wheel(-.46,-.78,.28);wheel(.46,-.78,.28);
    box(body,paint,0,.59,-.12,1.15,.63,1.85);box(body,black,0,1.68,-.22,1.23,.12,1.85);
    box(body,paint,0,.97,-1.07,1.2,.72,.14);for(const x of [-.52,.52]){box(body,black,x,1.25,.65,.07,.84,.08);box(body,black,x,1.25,-1,.07,.84,.08);}
    box(body,black,0,1.04,.13,.72,.25,.32);ellipsoid(body,cloth,0,1.25,.38,.21,.28,.18);ellipsoid(body,skin,0,1.58,.42,.14,.15,.14);
    box(body,front,0,.88,1.13,.28,.17,.07);
  }else{
    wheel(0,.72,.30);wheel(0,-.72,.30);ellipsoid(body,paint,0,.72,.18,.26,.24,.5);
    box(body,black,0,.83,-.32,.32,.12,.57);box(body,metal,0,.63,0,.20,.10,1.45);
    ellipsoid(body,cloth,0,1.19,-.18,.25,.40,.23);ellipsoid(body,black,0,1.63,.08,.21,.22,.22);
    const bar=box(body,metal,0,1.02,.55,.65,.06,.07);bar.rotation.x=.1;
    box(body,front,0,.90,.82,.25,.13,.08);
  }
  if(id!=='camel'){for(const x of [-1,1]){box(body,rear,x*(id==='tuk-tuk'?.43:.12),.69,id==='tuk-tuk'?-1.18:-.92,.12,.12,.05);box(body,amber[x===-1?0:1],x*(id==='tuk-tuk'?.55:.29),.75,id==='tuk-tuk'?-1.15:-.69,.10,.09,.05);}}
  return {root,update(c:TrafficCar){const blink=Math.floor(performance.now()/350)%2===0;
    for(const w of wheels)w.rotation.x=(c.travelled/.29)%(2*Math.PI);
    for(const [i,l] of legs.entries())l.rotation.x=Math.sin(c.travelled*4+i*Math.PI/2)*.23;
    rear.emissiveIntensity=c.braking?2:.5;
    amber.forEach((m,i)=>m.emissiveIntensity=blink&&(c.signal===(i===0?-1:1)||c.crashed||c.event==='broken'||c.event==='wrong')?3:0);
  },dispose(){root.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();});for(const m of [...owned,front,rear,...amber])m.dispose();}};
}
