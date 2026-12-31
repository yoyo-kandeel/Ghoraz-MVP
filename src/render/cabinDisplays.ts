import * as THREE from 'three';
import type { CarSpec } from '../game/specs';
import type { DrivetrainFrame } from '../game/drivetrain';

export interface InstrumentFrame {
  speed: number; drive: DrivetrainFrame; signal: number; hazard: boolean;
  brake: boolean; drifting: boolean; night: boolean; limit: number;
}
type Quality = 'low'|'auto'|'high';

/** Compact live cabin fixtures. The render targets show the same road and traffic scene,
 * from rear-facing cameras; mirrors are horizontally flipped, not static art. */
export function createCabinDisplays(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  const root = new THREE.Group(); root.visible=false; scene.add(root);
  const frameMat = new THREE.MeshBasicMaterial({color:0x151b20,depthTest:false,depthWrite:false});
  const edgeMat = new THREE.MeshBasicMaterial({color:0x616b73,depthTest:false,depthWrite:false});
  const plane = new THREE.PlaneGeometry(1,1);
  function panel(parent:THREE.Object3D, mat:THREE.Material, w:number,h:number,z:number,order:number) {
    const mesh=new THREE.Mesh(plane,mat);mesh.position.z=z;mesh.scale.set(w,h,1);mesh.renderOrder=order;parent.add(mesh);return mesh;
  }
  const descriptors=[{side:0,w:320,h:100},{side:-1,w:176,h:108},{side:1,w:176,h:108}];
  const mirrors=descriptors.map(({side,w,h})=>{
    const target=new THREE.WebGLRenderTarget(w,h,{depthBuffer:true,stencilBuffer:false});
    target.texture.generateMipmaps=false;
    // Mirror reversal is done in the mesh UVs to keep the render target reusable.
    const geometry=new THREE.PlaneGeometry(1,1);
    const uv=geometry.attributes.uv;for(let i=0;i<uv.count;i++)uv.setX(i,1-uv.getX(i));
    const mount=new THREE.Group();root.add(mount);
    panel(mount,edgeMat,1.04,1.09,-.004,100);
    panel(mount,frameMat,1.017,1.055,-.002,101);
    const glass=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({map:target.texture,color:0xe1e7ed,depthTest:false,depthWrite:false}));
    glass.renderOrder=102;mount.add(glass);
    return {side,target,mount,camera:new THREE.PerspectiveCamera(side===0?49:62,w/h,.12,220)};
  });
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=280;
  const ctx=canvas.getContext('2d')!, texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
  const cluster=new THREE.Group();root.add(cluster);
  panel(cluster,edgeMat,1.02,1.055,-.004,100);
  panel(cluster,frameMat,1.01,1.035,-.002,101);
  panel(cluster,new THREE.MeshBasicMaterial({map:texture,depthTest:false,depthWrite:false,toneMapped:false}),1,1,0,102);
  let lastPaint=-Infinity,lastMirror=-Infinity,index=0,wasActive=false,quality:Quality='auto';
  const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
  function instrument(f:InstrumentFrame,now:number){
    if(now-lastPaint<65)return;lastPaint=now;
    ctx.fillStyle='#0b1016';ctx.fillRect(0,0,768,280);
    const shade=ctx.createLinearGradient(0,0,0,280);shade.addColorStop(0,'#263039');shade.addColorStop(.23,'#10161c');shade.addColorStop(1,'#090d12');
    ctx.fillStyle=shade;ctx.fillRect(0,0,768,280);
    function gauge(x:number,y:number,r:number,value:number,max:number,label:string,accent:string,steps:number){
      const start=Math.PI*.75,span=Math.PI*1.5;
      ctx.strokeStyle='#343f48';ctx.lineWidth=12;ctx.beginPath();ctx.arc(x,y,r,start,start+span);ctx.stroke();
      ctx.strokeStyle=accent;ctx.lineWidth=9;ctx.beginPath();ctx.arc(x,y,r,start,start+span*clamp(value/max,0,1));ctx.stroke();
      for(let n=0;n<=steps;n++){const a=start+span*n/steps;ctx.strokeStyle='#d3d9dc';ctx.lineWidth=n%2?2:3;ctx.beginPath();ctx.moveTo(x+Math.cos(a)*(r-19),y+Math.sin(a)*(r-19));ctx.lineTo(x+Math.cos(a)*(r-10),y+Math.sin(a)*(r-10));ctx.stroke();}
      ctx.textAlign='center';ctx.fillStyle='#f5f7fa';ctx.font='bold 56px system-ui';ctx.fillText(String(Math.round(value)),x,y+10);
      ctx.fillStyle='#a7b4bf';ctx.font='20px system-ui';ctx.fillText(label,x,y+42);
    }
    gauge(200,141,107,f.speed,Math.max(120,f.limit),'km/h','#ffb800',12);
    gauge(568,141,107,f.drive.rpm,7000,'RPM','#ff4d00',14);
    ctx.textAlign='center';ctx.fillStyle='#f8fafc';ctx.font='bold 56px system-ui';ctx.fillText(f.drive.gear<0?'R':'D'+f.drive.gear,384,150);
    ctx.font='16px system-ui';ctx.fillStyle='#a7b4bf';ctx.fillText('BOOST',384,184);
    ctx.fillStyle='#34414a';ctx.fillRect(332,196,104,7);ctx.fillStyle='#ff4d00';ctx.fillRect(332,196,104*clamp(f.drive.boost,0,1),7);
    const blink=Math.floor(now/350)%2===0;
    ctx.font='bold 30px system-ui';
    ctx.fillStyle=blink&&(f.hazard||f.signal===1)?'#27e38f':'#414e56';ctx.fillText('◀',334,63);
    ctx.fillStyle=blink&&(f.hazard||f.signal===-1)?'#27e38f':'#414e56';ctx.fillText('▶',434,63);
    ctx.font='bold 16px system-ui';ctx.fillStyle=f.brake?'#ff6655':f.drifting?'#ffb800':'#8c9aa5';ctx.fillText(f.brake?'BRAKE':f.drifting?'DRIFT':f.night?'LIGHTS':'READY',384,238);
    texture.needsUpdate=true;
  }
  function update(active:boolean, car:THREE.Object3D, spec:CarSpec, camera:THREE.PerspectiveCamera, f:InstrumentFrame, now:number){
    root.visible=active;if(!active){wasActive=false;return;}
    root.position.copy(camera.position);root.quaternion.copy(camera.quaternion);
    // Screen-safe physical fixtures at fixed distance from the eye; adapt to the vertical FOV/aspect.
    const halfH=Math.tan(THREE.MathUtils.degToRad(camera.fov/2)),halfW=halfH*camera.aspect;
    const centerW=Math.min(halfW*.55,.49),sideW=Math.min(halfW*.38,.30),clusterW=Math.min(halfW*1.15,.76);
    for(const m of mirrors){
      const w=m.side===0?centerW:sideW,h=w*(m.side===0?.32:.56);
      m.mount.scale.set(w,h,1);
      m.mount.position.set(m.side===0?0:m.side*(halfW-w*.57),m.side===0?halfH-h*.64:halfH*.28,-1);
    }
    const clusterH=clusterW*280/768;cluster.scale.set(clusterW,clusterH,1);
    cluster.position.set(0,-halfH+clusterH*.61,-1);
    instrument(f,now);
    // Refresh one view per interval, with no post effects or recursive reflections.
    // Low tier keeps all three live at a lower refresh rate.
    const interval=quality==='high'?48:quality==='low'?190:100;
    if(!wasActive){index=0;lastMirror=-Infinity;}wasActive=true;
    if(now-lastMirror<interval)return;
    lastMirror=now;
    const m=mirrors[index++%mirrors.length];
    car.updateMatrixWorld(true);
    const eye=car.localToWorld(new THREE.Vector3(m.side*spec.wid*.58,Math.max(.9,camera.position.y-.10),m.side===0?-spec.len*.55:spec.len*.12));
    const look=car.localToWorld(new THREE.Vector3(m.side*(spec.wid*.58+8),Math.max(.65,camera.position.y-.65),-45));
    m.camera.position.copy(eye);m.camera.lookAt(look);
    const old=renderer.getRenderTarget(),oldCar=car.visible,shadows=renderer.shadowMap.autoUpdate;
    root.visible=false;car.visible=false;renderer.shadowMap.autoUpdate=false;
    try{renderer.setRenderTarget(m.target);renderer.clear();renderer.render(scene,m.camera);}
    finally{renderer.setRenderTarget(old);renderer.shadowMap.autoUpdate=shadows;car.visible=oldCar;root.visible=true;}
  }
  return {update,setQuality:(q:Quality)=>{quality=q;}};
}
