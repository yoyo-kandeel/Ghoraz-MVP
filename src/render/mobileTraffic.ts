import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {simpleBody,simpleCabin,simpleRoof} from './carModel';
import type { TrafficCar } from '../game/traffic';
import {projectX,tangent} from '../game/roadNetwork';
import {trafficGeometry} from './trafficLite';

/** One batch per surface for the entire mobile traffic fleet. Physics is unchanged.
 * Separate car/bus/truck silhouettes, head/tail lamps, wheels and instant turn signals. */
export function createMobileTraffic(scene:THREE.Scene) {
  const MAX=64;
  const box=new RoundedBoxGeometry(1,1,1,1,.075);
  const smallBox=new THREE.BoxGeometry(1,1,1);
  const tire=new THREE.CylinderGeometry(.5,.5,1,10).rotateZ(Math.PI/2);
  const make=(geo:THREE.BufferGeometry,mat:THREE.Material,n:number)=>{
    const m=new THREE.InstancedMesh(geo,mat,n);m.count=0;m.frustumCulled=false;m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(m);return m;
  };
  const matte=(color:number)=>new THREE.MeshStandardMaterial({color,roughness:.67,metalness:.08});
  const body=make(box,matte(0xffffff),MAX*3), glass=make(box,matte(0x293d4a),MAX*2),carBody=make(simpleBody,matte(0xffffff),MAX),carGlass=make(simpleCabin,matte(0x293d4a),MAX),carRoof=make(simpleRoof,matte(0xffffff),MAX),wheels=make(tire,matte(0x17191c),MAX*4),
    lights=make(smallBox,new THREE.MeshBasicMaterial({color:0xffffff}),MAX*4),trim=make(smallBox,matte(0x30343a),MAX*2);
  const realModels=new Map<string,{mesh:THREE.InstancedMesh;len:number;height:number}>();
  const actualMaterial=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.62,metalness:.1,side:THREE.DoubleSide});
  const colors=[0x9c3333,0x335fa0,0xdeddd8,0x396c57,0x8594a4,0xc8a465];
  const dummy=new THREE.Object3D(),color=new THREE.Color();
  function add(mesh:THREE.InstancedMesh,x:number,y:number,z:number,yaw:number,ox:number,oz:number,w:number,h:number,l:number,c?:number){
    const i=mesh.count++;const sin=Math.sin(yaw),cos=Math.cos(yaw);
    dummy.position.set(x+ox*cos+oz*sin,y,z-ox*sin+oz*cos);dummy.rotation.set(0,yaw,0);dummy.scale.set(w,h,l);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);if(c!==undefined)mesh.setColorAt(i,color.setHex(c));
  }
  return (cars:TrafficCar[],px:number,pz:number,alpha:number)=>{
    for(const m of [body,glass,carBody,carGlass,carRoof,wheels,lights,trim])m.count=0;
    for(const {mesh} of realModels.values())mesh.count=0;
    let n=0;
    for(const c of cars){
      if(n>=MAX)break;
      const z=c.pz+(c.z-c.pz)*alpha,p=c.px+(c.x-c.px)*alpha,rel=z-pz;
      const distance=Math.hypot(p-px,rel);if(distance>165)continue;
      if(distance<65&&['camel','motorcycle','tuk-tuk'].includes(c.spec.id))continue;
      const x=projectX(p,z,pz),yaw=c.pyaw+Math.atan2(Math.sin(c.yaw-c.pyaw),Math.cos(c.yaw-c.pyaw))*alpha+tangent(z);
      const {len:L,wid:W,mass}=c.spec,big=mass>5,van=!big&&(c.spec.id.includes('van')||c.spec.id.includes('pickup')),bus=c.spec.id.includes('bus');
      const h=big?(bus?2.9:2.5):van?1.55:.85,top=big?(bus?.75:1.05):van?.55:.49,cc=colors[(parseInt(c.id.slice(1),10)||n)%colors.length];
      let actual=realModels.get(c.spec.id);
      if(!actual){const derived=trafficGeometry(c.spec.id);if(derived){
        actual={mesh:make(derived.geometry,actualMaterial,MAX),len:derived.asset.len,height:derived.asset.height};
        realModels.set(c.spec.id,actual);
      }}
      if(actual){
        const k=L/actual.len;
        add(actual.mesh,x,0,rel,yaw,0,0,k,k,k);
        // Retain the mesh's own lamp shapes; small overlays only for active signals/braking.
        for(const side of [-1,1]){
          const blink=Math.floor(performance.now()/350)%2===0&&(c.signal===side||c.crashed);
          if(blink||c.braking)add(lights,x,actual.height*k*.39,rel,yaw,side*W*.34,-L*.49,W*.11,.07,.035,blink?0xffb000:0xff4433);
          if(blink)add(lights,x,actual.height*k*.39,rel,yaw,side*W*.34,L*.49,W*.10,.07,.035,0xffb000);
        }
        n++;continue;
      }
      if(!big&&!van){
        add(carBody,x,0,rel,yaw,0,0,W/1.86,1,L/4.4,cc);
        add(carGlass,x,0,rel,yaw,0,0,W/1.86,1,L/4.4);
        add(carRoof,x,0,rel,yaw,0,0,W/1.86,1,L/4.4,cc);
      }else if(big&&!bus){
        // Separate cab and cargo box; accurate width/length and dark windscreen.
        add(body,x,.45+h*.45,rel,yaw,0,-L*.13,W*.92,h*.9,L*.67,cc);
        add(body,x,.45+h*.48,rel,yaw,0,L*.34,W*.88,h*.96,L*.27,cc);
        add(glass,x,.45+h*.68,rel,yaw,0,L*.37,W*.87,h*.36,L*.22);
      }else{
        add(body,x,.42+h/2,rel,yaw,0,0,W*.93,h,L*.95,cc);
        add(glass,x,.43+h*.72,rel,yaw,0,0,W*.95,h*.31,L*.85);
        add(body,x,.43+h*.94,rel,yaw,0,0,W*.96,h*.16,L*.96,cc);
      }
      add(trim,x,.48,rel,yaw,0,L*.48,W*.94,.17,.10);add(trim,x,.48,rel,yaw,0,-L*.48,W*.94,.17,.10);
      const radius=big?.48:van?.38:.33;
      for(const side of [-1,1]){
        for(const end of [-1,1])add(wheels,x,radius,rel,yaw,side*W*.43,end*L*.30,W*.15,radius*2,radius*2);
        const blink=Math.floor(performance.now()/350)%2===0&&(c.signal===side||c.crashed);
        add(lights,x,.45+h*.56,rel,yaw,side*W*.33,-L*.48,W*.23,.095,.045,blink?0xffb000:c.braking?0xff4433:0xa83228);
        add(lights,x,.45+h*.51,rel,yaw,side*W*.33,L*.48,W*.23,.095,.045,blink?0xffb000:0xfff0cd);
      }
      n++;
    }
    for(const {mesh} of realModels.values()){mesh.instanceMatrix.needsUpdate=true;mesh.visible=mesh.count>0;}
    for(const m of [body,glass,carBody,carGlass,carRoof,wheels,lights,trim]){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}
  };
}
