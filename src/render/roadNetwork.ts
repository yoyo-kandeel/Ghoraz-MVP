import * as THREE from 'three';
import { ROAD_IDS, ROADS, projectX, junctionAt, tangent, junctionDistance, centerline, roadRenderAnchor, roadTextureEpoch, roadTextureUv } from '../game/roadNetwork';
/** Pooled strips and instances; road, collision bands, connections share one geometry source. */
export function createRoadNetwork(scene:THREE.Scene,asphalt:THREE.MeshStandardMaterial,mobile=false){
  const root=new THREE.Group();scene.add(root);
  const STEP=4,N=mobile?116:180,geometry=new THREE.BufferGeometry();
  const pos=new Float32Array(N*4*4*3),uv=new Float32Array(N*4*4*2),normals=new Float32Array(pos.length);
  const indices:number[]=[];
  for(let i=0;i<N*4;i++){const k=i*4;indices.push(k,k+1,k+2,k+2,k+1,k+3);}
  for(let i=1;i<normals.length;i+=3)normals[i]=1;
  geometry.setAttribute('position',new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('normal',new THREE.BufferAttribute(normals,3));geometry.setIndex(indices);
  const pavement=new THREE.Mesh(geometry,asphalt);pavement.frustumCulled=false;pavement.receiveShadow=true;root.add(pavement);
  const unit=new THREE.BoxGeometry(1,1,1),tmp=new THREE.Object3D();
  const make=(color:number,max:number,metalness=0)=>{
    const mesh=new THREE.InstancedMesh(unit,new THREE.MeshStandardMaterial({color,roughness:.72,metalness}),max);
    mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);root.add(mesh);return mesh;
  };
  const lines=make(0xdedbd1,N*12),edges=make(0xe4b13e,N*6),rails=make(0x838c93,N*6,.65),posts=make(0xa5afb4,N*6,.5),reflectors=make(0xe8ad54,N*6);
  const put=(mesh:THREE.InstancedMesh,i:number,x:number,z:number,y:number,w:number,h:number,l:number,origin:number)=>{
    tmp.position.set(projectX(x,z,origin),y,z-origin);tmp.rotation.set(0,tangent(z),0);tmp.scale.set(w,h,l/Math.cos(tangent(z)));tmp.updateMatrix();mesh.setMatrixAt(i,tmp.matrix);
  };
  const sign=(label:string)=>{
    const canvas=document.createElement('canvas');canvas.width=512;canvas.height=160;const g=canvas.getContext('2d')!;
    g.fillStyle='#106646';g.fillRect(0,0,512,160);g.strokeStyle='#fff';g.lineWidth=5;g.strokeRect(8,8,496,144);g.font='bold 48px Noto Sans Arabic, sans-serif';g.fillStyle='white';g.direction='rtl';g.textAlign='center';g.textBaseline='middle';g.fillText(label,256,80);
    const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;
    const grp=new THREE.Group();const panel=new THREE.Mesh(new THREE.PlaneGeometry(5,1.56),new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide}));panel.position.y=3.6;grp.add(panel);
    const pole=new THREE.Mesh(unit,new THREE.MeshStandardMaterial({color:0x929ca4,metalness:.6,roughness:.4}));pole.scale.set(.15,3.2,.15);pole.position.y=1.6;grp.add(pole);root.add(grp);return grp;
  };
  const signs=[{mesh:sign('↶  دوران للخلف'),offset:205,x:11.5},{mesh:sign('طريق الخدمات  ↱'),offset:580,x:-12.5},{mesh:sign('↶  دوران للخلف'),offset:275,x:12.5}];
  let builtAnchor=NaN;
  return (playerZ:number)=>{
    const origin=roadRenderAnchor(playerZ);
    // Rebase the complete road together rather than regenerating thousands of matrices each frame.
    root.position.set(centerline(origin)-centerline(playerZ),0,origin-playerZ);
    if(origin===builtAnchor)return;
    builtAnchor=origin;
    const epoch=roadTextureEpoch(origin);
    const start=Math.floor(origin/STEP)*STEP-N*STEP/2;let strip=0,iLine=0,iEdge=0,iRail=0,iPost=0,iReflect=0;
    const quad=(lo:number,hi:number,z:number)=>{
      const points=[[lo,z],[lo,z+STEP],[hi,z],[hi,z+STEP]];
      for(let k=0;k<4;k++){const [x,s]=points[k];const i=strip*4+k;pos.set([projectX(x,s,origin),0,s-origin],i*3);uv.set(roadTextureUv(x,s,epoch),i*2);}
      strip++;
    };
    for(let i=0;i<N;i++){
      const z=start+i*STEP,m=z+STEP/2,j=junctionAt(m);
      for(const id of ROAD_IDS){
        const r=ROADS[id];const half=r.half+.8;quad(r.center-half,r.center+half,z);
        for(let lane=1;lane<r.lanes;lane++)if(Math.floor(m/8)%2===0)
          put(lines,iLine++,r.center-r.half+lane*3.6,m,.016,.14,.02,3.8,origin);
        for(const side of [-1,1]){
          const inside=(id==='main'&&side===1||id==='return'&&side===-1)&&j==='uturn'||(id==='main'&&side===-1||id==='service'&&side===1)&&j==='service';
          if(inside)continue;
          const x=r.center+side*(r.half+.15),rail=r.center+side*half;
          put(edges,iEdge++,x,m,.015,.13,.02,STEP+.08,origin);
          put(rails,iRail++,rail,m,.62,.15,.28,STEP+.12,origin);
          if(i%(mobile?3:2)===0){put(posts,iPost++,rail,m,.35,.14,.7,.16,origin);put(reflectors,iReflect++,rail,m,.79,.2,.09,.12,origin);}
        }
      }
      if(j==='uturn')quad(7.99,16.01,z);
      else if(j==='service')quad(-17.61,-7.99,z);
    }
    geometry.setDrawRange(0,strip*6);geometry.attributes.position.needsUpdate=true;geometry.attributes.uv.needsUpdate=true;
    for(const [mesh,count] of [[lines,iLine],[edges,iEdge],[rails,iRail],[posts,iPost],[reflectors,iReflect]] as const){mesh.count=count;mesh.instanceMatrix.needsUpdate=true;}
    for(const s of signs){const z=origin-junctionDistance(origin,s.offset);s.mesh.position.set(projectX(s.x,z,origin),0,z-origin);s.mesh.rotation.y=tangent(z);}
  };
}
