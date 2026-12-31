import * as THREE from 'three';
import {ROADS,projectX,tangent,junctionAt} from '../game/roadNetwork';
/** A single instanced metal batch and bulb batch replace individual pole draw calls. */
export function createMobileLights(scene:THREE.Scene,night:()=>boolean) {
  const geo=new THREE.BoxGeometry(1,1,1),metal=new THREE.MeshStandardMaterial({color:0x81898d,roughness:.65,metalness:.18}),
    bulb=new THREE.MeshStandardMaterial({color:0xe5e0d3,emissive:0xffdfa2,emissiveIntensity:0});
  const poles=new THREE.InstancedMesh(geo,metal,64),heads=new THREE.InstancedMesh(geo,bulb,32);
  for(const m of [poles,heads]){m.frustumCulled=false;m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(m);}
  const tmp=new THREE.Object3D();
  const put=(m:THREE.InstancedMesh,i:number,x:number,z:number,y:number,w:number,h:number,l:number,origin:number)=>{
    tmp.position.set(projectX(x,z,origin),y,z-origin);tmp.rotation.set(0,tangent(z),0);tmp.scale.set(w,h,l);tmp.updateMatrix();m.setMatrixAt(i,tmp.matrix);
  };
  const sides=[['main',-1],['main',1],['return',1],['service',-1]] as const;
  return (origin:number)=>{
    let np=0,nh=0;const first=Math.floor(origin/60)*60-120;bulb.emissiveIntensity=night()?3.5:0;
    for(let i=0;i<6;i++){const z=first+i*60;for(const [id,side] of sides){
      const r=ROADS[id],j=junctionAt(z);
      if((id==='main'&&side===-1&&j==='service')||(id==='main'&&side===1&&j==='uturn'))continue;
      const x=r.center+side*(r.half+1.4);
      put(poles,np++,x,z,3.5,.15,7,.15,origin);
      put(poles,np++,x-side*.8,z,7,1.6,.1,.15,origin);
      put(heads,nh++,x-side*1.5,z,6.9,.5,.14,.3,origin);
    }}
    poles.count=np;heads.count=nh;poles.instanceMatrix.needsUpdate=heads.instanceMatrix.needsUpdate=true;
  };
}
