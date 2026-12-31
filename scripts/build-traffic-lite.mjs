// Build inexpensive, shape-faithful traffic meshes from the project's own GLBs.
// The assets remain the source of truth. No texture or full GLB is fetched for mobile NPCs.
import fs from 'node:fs';
import path from 'node:path';
import {Matrix4,Vector3,Quaternion,Box3} from 'three';
const dir='src/assets/models',output={};
const vec=new Vector3(),rotation=new Quaternion(),one=new Vector3(1,1,1),zero=new Vector3();
const base64=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength).toString('base64');
for(const filename of fs.readdirSync(dir).filter(f=>f.endsWith('.glb')).sort()){
  const file=fs.readFileSync(path.join(dir,filename)), jsonLength=file.readUInt32LE(12);
  const j=JSON.parse(file.subarray(20,20+jsonLength)), bin=file.subarray(28+jsonLength);
  function reader(index){
    const a=j.accessors[index],v=j.bufferViews[a.bufferView],size={5121:1,5123:2,5125:4,5126:4}[a.componentType];
    if(!size||a.sparse)throw Error('Unsupported GLB accessor: '+filename);
    const n=a.type==='VEC3'?3:1,stride=v.byteStride??size*n,offset=(v.byteOffset??0)+(a.byteOffset??0);
    const method={5121:'readUInt8',5123:'readUInt16LE',5125:'readUInt32LE',5126:'readFloatLE'}[a.componentType];
    return {count:a.count,get:(i,k=0)=>bin[method](offset+i*stride+k*size)};
  }
  function walk(scene,visit){
    const traverse=(i,parent)=>{
      const n=j.nodes[i],local=n.matrix?new Matrix4().fromArray(n.matrix):
        new Matrix4().compose(n.translation?new Vector3(...n.translation):zero,n.rotation?new Quaternion(...n.rotation):rotation,n.scale?new Vector3(...n.scale):one);
      const matrix=parent.clone().multiply(local);
      if(n.mesh!==undefined)for(const p of j.meshes[n.mesh].primitives)if((p.mode??4)===4)visit(p,matrix,n.name??'');
      for(const c of n.children??[])traverse(c,matrix);
    };
    for(const i of scene.nodes)traverse(i,new Matrix4());
  }
  const bounds=new Box3();
  walk(j.scenes[0],(p,m)=>{const r=reader(p.attributes.POSITION);for(let i=0;i<r.count;i++)bounds.expandByPoint(vec.set(r.get(i,0),r.get(i,1),r.get(i,2)).applyMatrix4(m));});
  const size=bounds.getSize(new Vector3()),center=bounds.getCenter(new Vector3());
  if(size.z<2||size.z>14||size.x>3.4||size.x>size.z)throw Error('Unexpected vehicle dimensions: '+filename+' '+size.toArray());
  const scene=j.scenes.find(s=>s.name==='LOD2')??j.scenes[0],grid=Math.max(.18,size.z/36);
  const points=[],colors=[],indices=[],clusters=new Map(),triangles=new Set();
  walk(scene,(p,m,name)=>{
    // Interior details have no useful contribution behind the opaque mobile windows.
    if(/seat|pedal|dashboard|steering|instrument|carpet|headliner|interior/i.test(name))return;
    const mat=j.materials[p.material]??{},mn=mat.name??'';
    let color=mat.pbrMetallicRoughness?.baseColorFactor?.slice(0,3)??[.28,.30,.32];
    if(/glass|window|windscreen/i.test(mn))color=[.06,.09,.12];
    if(/rubber|tyre|tire/i.test(mn))color=[.024,.024,.027];
    if(/lens.*red|lamp.*red|tail.*red/i.test(mn))color=[.68,.025,.015];
    const rgb=color.map(v=>Math.round(Math.min(1,Math.max(0,v))*255)),r=reader(p.attributes.POSITION),remap=new Uint32Array(r.count);
    for(let i=0;i<r.count;i++){
      vec.set(r.get(i,0),r.get(i,1),r.get(i,2)).applyMatrix4(m).sub(center);vec.y+=center.y-bounds.min.y;
      const key=[rgb.join(','),Math.round(vec.x/grid),Math.round(vec.y/grid),Math.round(vec.z/grid)].join(':');
      let id=clusters.get(key);
      if(id===undefined){id=points.length/3;clusters.set(key,id);points.push(vec.x,vec.y,vec.z);colors.push(...rgb);}
      remap[i]=id;
    }
    const ix=p.indices===undefined?{count:r.count,get:i=>i}:reader(p.indices);
    for(let i=0;i+2<ix.count;i+=3){
      const a=remap[ix.get(i)],b=remap[ix.get(i+1)],c=remap[ix.get(i+2)];
      if(a===b||a===c||b===c)continue;
      const k=[a,b,c].sort((x,y)=>x-y).join(',');if(triangles.has(k))continue;triangles.add(k);indices.push(a,b,c);
    }
  });
  if(points.length/3>65535||indices.length<300)throw Error('Invalid lightweight mesh '+filename);
  const id=filename.slice(0,-4);
  output[id]={len:size.z,wid:size.x,height:size.y,positions:base64(new Float32Array(points)),colors:base64(new Uint8Array(colors)),indices:base64(new Uint16Array(indices)),triangles:indices.length/3};
  console.log(id,size.toArray().map(x=>x.toFixed(2)).join('×'),indices.length/3+' triangles');
}
fs.writeFileSync('public/traffic-lite.json',JSON.stringify(output));
console.log('Traffic asset:',Math.round(fs.statSync('public/traffic-lite.json').size/1024),'KiB');
