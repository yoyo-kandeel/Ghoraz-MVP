import * as THREE from 'three';
import {registerSpec} from '../game/specs';
import {physicsFor} from '../game/vehicleProfiles';

interface LiteAsset {len:number;wid:number;height:number;positions:string;colors:string;indices:string;triangles:number}
let assets:Record<string,LiteAsset>={};
let loading:Promise<void>|undefined;
export function loadTrafficLite(registerAll:boolean){
  return loading??=fetch(import.meta.env.BASE_URL+'traffic-lite.json').then(async r=>{
    if(!r.ok)throw Error('Traffic geometry '+r.status);
    assets=await r.json() as Record<string,LiteAsset>;
    if(registerAll)for(const [id,a] of Object.entries(assets))registerSpec({id,len:a.len,wid:a.wid,mass:physicsFor(id).massKg/1000});
  }).catch(e=>console.warn('Using fallback traffic graphics',e));
}
const bytes=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
export function trafficGeometry(id:string){
  const a=assets[id];if(!a)return null;
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(bytes(a.positions).buffer),3));
  g.setAttribute('color',new THREE.BufferAttribute(bytes(a.colors),3,true));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(a.indices).buffer),1));
  g.computeVertexNormals();g.computeBoundingSphere();
  return {geometry:g,asset:a};
}
