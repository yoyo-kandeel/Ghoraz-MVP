import * as THREE from 'three';
import type { CarTuningConfig } from '../game/config/garageTuningSpec';
import type { CarSpec } from '../game/specs';
import type { WheelRig } from './wheels';

export function createCustomization(car:THREE.Group) {
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;const g=canvas.getContext('2d')!;
  const grad=g.createRadialGradient(64,64,5,64,64,64);grad.addColorStop(0,'rgba(255,255,255,.8)');grad.addColorStop(.55,'rgba(255,255,255,.4)');grad.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=grad;g.fillRect(0,0,128,128);
  const glowMat=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(canvas),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
  const glow=new THREE.Mesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),glowMat);glow.position.y=.025;glow.visible=false;car.add(glow);
  const exhaust=new THREE.Group();car.add(exhaust);
  const pipeMat=new THREE.MeshStandardMaterial({color:0x9da3aa,metalness:.9,roughness:.23});
  const pipeGeo=new THREE.CylinderGeometry(.095,.095,.27,16,1,true).rotateX(Math.PI/2);
  for(const side of [-1,1]){const pipe=new THREE.Mesh(pipeGeo,pipeMat);pipe.position.x=side*.57;exhaust.add(pipe);}
  let previousModel:THREE.Object3D|null=null,key='',extras:THREE.Group[]=[];
  let materials:{mesh:THREE.Mesh;original:THREE.Material;copy:THREE.MeshStandardMaterial;kind:'paint'|'rim'}[]=[];
  const clear=()=>{for(const item of materials){if(item.mesh.material===item.copy)item.mesh.material=item.original;item.copy.dispose();}materials=[];
    for(const group of extras){group.removeFromParent();group.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();(o.material as THREE.Material).dispose();}});}extras=[];};
  function apply(t:CarTuningConfig,spec:CarSpec){
    const model=car.userData.model as THREE.Object3D|null;
    const nextKey=JSON.stringify(t)+':'+spec.id;
    if(previousModel===model&&key===nextKey)return;
    clear();previousModel=model;key=nextKey;
    const paintPattern=/^(Paint|BodyPaint|Body_Color|Carpaint|Livery_)/i,rimPattern=/^(Rim|Alloy)/i;
    model?.traverse(o=>{if(!(o instanceof THREE.Mesh)||Array.isArray(o.material)||!(o.material instanceof THREE.MeshStandardMaterial))return;
      const original=o.material,kind=paintPattern.test(original.name)?'paint':rimPattern.test(original.name)?'rim':null;
      if(!kind || (kind==='paint'&&!t.paintHex&&t.paintFinish==='metallic') || (kind==='rim'&&t.rimStyleId==='stock_5spoke'&&t.rimHex==='#b9c1c8'))return;const copy=original.clone();if(kind==='paint'){if(t.paintHex)copy.color.set(t.paintHex);copy.metalness=t.paintFinish==='matte'?.15:t.paintFinish==='gloss'?.35:.68;copy.roughness=t.paintFinish==='matte'?.72:.25;}else if(t.rimStyleId!=='stock_5spoke'||t.rimHex!=='#b9c1c8')copy.color.set(t.rimHex);
      o.material=copy;materials.push({mesh:o,original,copy,kind});});
    if(t.rimStyleId!=='stock_5spoke'){
      for(const w of (car.userData.wheels as WheelRig[]|undefined)??[]){
        const group=new THREE.Group(),side=Math.sign(w.steer.position.x)||1,r=w.radius*.57;
        group.position.x=side*w.radius*.38;w.spin.add(group);extras.push(group);
        const mat=()=>new THREE.MeshStandardMaterial({color:t.rimHex,metalness:.85,roughness:.25});
        const disc=new THREE.Mesh(new THREE.CylinderGeometry(r,r,.028,24).rotateZ(Math.PI/2),new THREE.MeshStandardMaterial({color:0x25292c,roughness:.56}));group.add(disc);
        const spokes=t.rimStyleId==='mesh_pro'?12:t.rimStyleId==='drift_dish'?6:4;
        for(let i=0;i<spokes;i++){const angle=i*Math.PI*2/spokes,bar=new THREE.Mesh(new THREE.BoxGeometry(.035,.065,r*.8),mat());bar.position.set(side*.024,Math.sin(angle)*r*.48,Math.cos(angle)*r*.48);bar.rotation.x=-angle;group.add(bar);}
      }
    }
    glow.visible=Boolean(t.underglowHex);if(t.underglowHex)glowMat.color.set(t.underglowHex);
    glow.scale.set(spec.wid*2.1,1,spec.len*1.35);exhaust.visible=t.exhaustProfile!=='stock';exhaust.position.set(0,.32,-spec.len*.48);exhaust.scale.set(spec.wid/1.9,1,1);
  }
  return (t:CarTuningConfig,spec:CarSpec,speed:number,drift:boolean,time:number)=>{
    apply(t,spec);glowMat.opacity=t.neonMode==='breathing'?.45+.25*Math.sin(time*2):t.neonMode==='reactive'?.35+Math.min(.6,speed/220+(drift?.25:0)):.66;
  };
}
