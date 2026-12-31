import * as THREE from 'three';
import { roadTextureEpoch } from '../game/roadNetwork';
import { fetchImage, type StartupProgress } from '../ui/loading';

export function random(seed: number) {
  return () => ((seed = Math.imul(seed, 1664525) + 1013904223 | 0) >>> 0) / 4294967296;
}

// All channels have deterministic, usable fallbacks while the local CC0 maps load.
export function surface(name: 'asphalt_02' | 'aerial_sand', repeat: [number, number], anisotropy = 8, startup?: StartupProgress, mobile=false) {
  const sand = name === 'aerial_sand';
  const size = 128, rand = random(sand ? 124 : 72);
  const colors = new Uint8Array(size*size*4), normals = new Uint8Array(colors.length), rough = new Uint8Array(colors.length);
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const i=(y*size+x)*4, n=(rand()-.5)*35 + (sand ? Math.sin(x*.45+Math.sin(y*.1))*8 : 0);
    const base = sand ? [178,145,103] : [89,86,81];
    colors.set([...base.map(v=>v+n),255],i);
    normals.set([128+n*.55,128+(rand()-.5)*18,250,255],i);
    const r=205+rand()*40; rough.set([r,r,r,255],i);
  }
  const configure = (t: THREE.Texture, color: boolean) => {
    t.wrapS=t.wrapT=THREE.RepeatWrapping; t.repeat.set(...repeat);
    t.anisotropy=anisotropy; t.colorSpace=color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return t;
  };
  const data = (a: Uint8Array<ArrayBuffer>, color: boolean) => {
    const t=new THREE.DataTexture(a,size,size);
    t.magFilter=THREE.LinearFilter; t.minFilter=THREE.LinearMipmapLinearFilter; t.generateMipmaps=true; t.needsUpdate=true;
    return configure(t,color);
  };
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff, map:data(colors,true), normalMap:mobile?null:data(normals,false), roughnessMap:mobile?null:data(rough,false),
    roughness: .98, normalScale:new THREE.Vector2(sand?.38:.52,sand?.38:.52),
  });
  const loader = new THREE.TextureLoader();
  const channels = [['diff','map'],['nor_gl','normalMap'],['rough','roughnessMap']] as const;
  const ready = Promise.all(channels.filter(([,key])=>!mobile||key==='map').map(async ([suffix,key]) => {
    const file = name+'_'+suffix+'.jpg';
    const url = import.meta.env.BASE_URL+'realistic/'+file;
    const task = async (report: (loaded:number,total?:number)=>void) => {
      const blob = await fetchImage(url, report);
      const objectUrl = URL.createObjectURL(blob);
      try { return await loader.loadAsync(objectUrl); }
      finally { URL.revokeObjectURL(objectUrl); }
    };
    try {
      const texture = await (startup ? startup.track(file, task) : task(() => {}));
      const old = material[key]!;
      if(mobile && texture.image.width>1024){
        const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=Math.max(1,Math.round(texture.image.height*1024/texture.image.width));
        canvas.getContext('2d')!.drawImage(texture.image,0,0,canvas.width,canvas.height);
        texture.image=canvas;texture.needsUpdate=true;
      }
      configure(texture,key==='map'); texture.offset.copy(old.offset);
      material[key]=texture; material.needsUpdate=true; old.dispose();
    } catch { console.warn('خامة احتياطية: '+name+'/'+suffix); }
  }));
  // Layer wide variations on top of the scanned micro texture. They scroll with world distance.
  const travel={value:0};
  if(!mobile) material.onBeforeCompile=s=>{
    s.uniforms.terrainTravel=travel;
    s.vertexShader=s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 groundPosition;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n'+(sand?'groundPosition=(modelMatrix*vec4(position,1.0)).xyz;':'groundPosition=vec3(uv.x*16.,0.,uv.y*600.);'));
    s.fragmentShader=s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 groundPosition; uniform float terrainTravel;
      float hsh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hsh(i),hsh(i+vec2(1,0)),f.x),mix(hsh(i+vec2(0,1)),hsh(i+vec2(1,1)),f.x),f.y);}
    `).replace('#include <map_fragment>', `#include <map_fragment>
      vec2 p=groundPosition.xz+vec2(0.,terrainTravel);
      float variation=n2(p*.11)*.65+n2(p*.032)*.35;
      diffuseColor.rgb*=mix(.72,1.16,variation);
      ${sand ? '' : 'float wheelMarks=pow(max(0.,cos((p.x-0.76)*1.74533)),12.); diffuseColor.rgb*=1.-wheelMarks*.13;'}
    `);
  };
  material.customProgramCacheKey=()=>name;
  return {material, ready, update(z:number, metersPerTile:number, scrollMaps=true) {
    travel.value=sand?z%100000:roadTextureEpoch(z);
    if (sand && scrollMaps) for (const key of ['map','normalMap','roughnessMap'] as const) material[key]!.offset.y=-(z/metersPerTile)%1;
  }};
}
