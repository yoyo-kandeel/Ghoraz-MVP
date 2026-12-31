import * as THREE from 'three';
import { random, surface } from './surfaces';
import type { StartupProgress } from '../ui/loading';

const TAU = Math.PI * 2;
const PERIOD=300;
function elevation(x:number,z:number) {
  const edge=THREE.MathUtils.smoothstep(Math.abs(x), 63, 112);
  const ridge=3.2+2.8*Math.sin(x*.051+TAU*z/PERIOD)+1.9*Math.sin(x*.096-TAU*2*z/PERIOD)+.9*Math.sin(x*.22+TAU*3*z/PERIOD);
  return -.12+edge*Math.max(0,ridge);
}

/** Continuous desert corridor; repeatable terrain with planted rocks and layered silhouettes. */
export function createDesert(startup?: StartupProgress,mobile=false) {
  const ground=surface('aerial_sand',[100,225],mobile?2:8,startup,mobile);
  const group=new THREE.Group();
  const geo=new THREE.PlaneGeometry(400,900,mobile?48:140,mobile?90:300).rotateX(-Math.PI/2);
  const p=geo.attributes.position;
  for(let i=0;i<p.count;i++) p.setY(i,elevation(p.getX(i),p.getZ(i)));
  geo.computeVertexNormals();
  const terrain=new THREE.Mesh(geo,ground.material); terrain.receiveShadow=true; group.add(terrain);

  const rand=random(9921), dummy=new THREE.Object3D();
  const stones=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,mobile?0:1),
    new THREE.MeshStandardMaterial({color:0xc0a281,roughness:.98,flatShading:true}),270);
  for(let i=0;i<90;i++){
    const sign=rand()>.5?1:-1, x=sign*(65+rand()*35);
    const z=-150+rand()*300, s=.08+rand()**3*.8;
    const sx=.8+rand(),sy=.4+rand()*.55,sz=.8+rand(),yaw=rand()*TAU;
    const color=new THREE.Color().setHSL(.085+rand()*.035,.18+rand()*.13,.36+rand()*.24);
    for(let k=0;k<3;k++){
      dummy.position.set(x,elevation(x,z)+s*sy*.5,z+(k-1)*300);
      dummy.scale.set(s*sx,s*sy,s*sz);dummy.rotation.set(.1,yaw,.12);dummy.updateMatrix();
      stones.setMatrixAt(i*3+k,dummy.matrix);stones.setColorAt(i*3+k,color);
    }
  }
  stones.receiveShadow=true; if(!mobile)group.add(stones);

  // Mountain silhouettes live well outside the driveable corridor and stay at the horizon.
  const distant=new THREE.Group();
  for(let layer=0;layer<2;layer++){
    const g=new THREE.BufferGeometry(), positions:number[]=[], indices:number[]=[];
    const n=90, radius=layer===0?270:355;
    for(let i=0;i<=n;i++){
      const theta=i/n*TAU;
      const h=7+layer*7+5*Math.sin(theta*5+layer*2)+3*Math.sin(theta*13)+1.5*Math.sin(theta*27+layer);
      positions.push(Math.cos(theta)*radius,-1,Math.sin(theta)*radius,Math.cos(theta)*radius,h,Math.sin(theta)*radius);
      if(i<n){const a=i*2;indices.push(a,a+1,a+2,a+1,a+3,a+2);}
    }
    g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();
    distant.add(new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:layer?0xb2a59d:0x9f8978,side:THREE.DoubleSide})));
  }
  return {group,distant,ready:ground.ready,update(z:number){group.position.z=150-THREE.MathUtils.euclideanModulo(z,PERIOD); ground.update(z,4,false);}};
}
