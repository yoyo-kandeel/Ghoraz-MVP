import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createRoadNetwork } from '../src/render/roadNetwork';
import { projectX, roadRenderAnchor, roadTextureEpoch, roadTextureUv } from '../src/game/roadNetwork';

// Test the actual road mesh and instance buffers without a WebGL context.
const previous=Object.getOwnPropertyDescriptor(globalThis,'document');
const fakeCanvas=()=>({width:0,height:0,getContext:()=>({
  fillRect(){},strokeRect(){},fillText(){},
})});
Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:fakeCanvas}});
try{
  const scene=new THREE.Scene();
  const update=createRoadNetwork(scene,new THREE.MeshStandardMaterial());
  update(100);
  const root=scene.children[0] as THREE.Group;
  const pavement=root.children[0] as THREE.Mesh<THREE.BufferGeometry>;
  const positions=pavement.geometry.attributes.position as THREE.BufferAttribute;
  const uv=pavement.geometry.attributes.uv as THREE.BufferAttribute;
  const line=root.children[1] as THREE.InstancedMesh;
  const before={position:positions.version,uv:uv.version,lines:line.instanceMatrix.version};
  const vertex=new THREE.Vector3().fromBufferAttribute(positions,0);
  const worldZ=vertex.z+roadRenderAnchor(100);
  const roadX=-8;
  const uvBefore=[uv.getX(0),uv.getY(0)];
  update(101.25);root.updateMatrixWorld(true);
  assert.equal(positions.version,before.position,'no geometry upload within chunk');
  assert.equal(uv.version,before.uv,'no UV upload within chunk');
  assert.equal(line.instanceMatrix.version,before.lines,'no instance upload within chunk');
  const point=vertex.clone().applyMatrix4(root.matrixWorld);
  assert.ok(Math.abs(point.x-projectX(roadX,worldZ,101.25))<1e-5);
  assert.ok(Math.abs(point.z-(worldZ-101.25))<1e-5);
  assert.deepEqual([uv.getX(0),uv.getY(0)],uvBefore,'same road point keeps texture coordinates');
  update(120.1);
  assert.ok(positions.version>before.position,'geometry rebuilt only across a chunk boundary');
  for(const origin of [599.9,600.1,-600.1,-599.9]){
    update(origin);
    const anchor=roadRenderAnchor(origin), p=new THREE.Vector3().fromBufferAttribute(positions,0);
    const expected=roadTextureUv(-8,anchor+p.z,roadTextureEpoch(anchor));
    assert.ok(Math.abs(uv.getX(0)-expected[0])<1e-6);
    assert.ok(Math.abs(uv.getY(0)-expected[1])<1e-6);
  }
  console.log('Road render mesh, instance caching and anchored UV tests passed');
} finally{
  if(previous)Object.defineProperty(globalThis,'document',previous);
  else Reflect.deleteProperty(globalThis,'document');
}
