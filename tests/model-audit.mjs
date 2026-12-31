import assert from 'node:assert/strict';
import { readdirSync,readFileSync } from 'node:fs';
const dir=new URL('../src/assets/models/',import.meta.url);
const files=readdirSync(dir).filter(n=>n.endsWith('.glb'));
assert.equal(files.length,18);
for(const filename of files){
  const b=readFileSync(new URL(filename,dir));
  assert.equal(b.toString('ascii',0,4),'glTF');assert.equal(b.readUInt32LE(4),2);
  assert.equal(b.readUInt32LE(8),b.length);assert.equal(b.toString('ascii',16,20),'JSON');
  const j=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());
  const scene=j.scenes[0],nodes=[];const walk=i=>{const node=j.nodes[i];nodes.push(node);for(const n of node.children??[])walk(n);};scene.nodes.forEach(walk);
  const wheels=nodes.filter(n=>/wheel|tyre|tire/i.test(n.name??'')&&!/steering|arch|well|spare|house|^col_|collision/i.test(n.name??''));
  assert.ok(wheels.length>=4,filename+' missing road-wheel nodes');
  assert.ok(nodes.some(n=>/steer/i.test(n.name??'')),filename+' missing steering wheel');
  assert.ok(j.materials.some(m=>/^(Paint|BodyPaint|Body_Color|Carpaint|Livery_)/i.test(m.name??'')),filename+' missing customizable paint');
  assert.ok(j.materials.some(m=>/Lamp_|Lens|LED/i.test(m.name??'')),filename+' missing lens material');
  console.log(filename,wheels.length+' named road wheels',j.scenes.length+' scenes');
}
console.log('All 18 GLB containers and named customisation targets passed static audit');
