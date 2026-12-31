import * as THREE from 'three';
import { gameViewport,mobilePixelRatio,watchViewport } from '../ui/device';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

const speedBlur = {
  uniforms: { tDiffuse: { value: null }, strength: { value: 0 } },
  vertexShader: `varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float strength; varying vec2 vUv;
    void main() {
      vec2 dir = vUv - vec2(0.5, 0.55);
      float s = strength * smoothstep(0.15, 0.6, length(dir)); // النص يفضل حاد
      vec4 sum = vec4(0.0);
      for (int i = 0; i < 8; i++) sum += texture2D(tDiffuse, vUv - dir * s * float(i) / 8.0);
      gl_FragColor = sum / 8.0;
    }`,
};

export function createEffects(
  renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, roadWidth: number, mobile=false,
) {
  // GPU Particles: الحركة كلها في الـ vertex shader
  const pos = new Float32Array(350 * 3);
  for (let i = 0; i < pos.length; i += 3) {
    pos.set([(Math.random() - 0.5) * 30, Math.random() * .65, Math.random() * 90], i);
  }
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dust = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: { travel: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float travel;
      void main() {
        vec3 p = position;
        p.z = mod(p.z - travel, 90.0) - 6.0;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp(40.0 / -mv.z, 1.0, 5.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `void main() {
      float a = 1.0 - length(gl_PointCoord - 0.5) * 2.0;
      gl_FragColor = vec4(1.0, 0.75, 0.45, max(a, 0.0) * 0.06);
    }`,
  }));
  dust.frustumCulled = false;
  scene.add(dust);

  // Mobile renders directly: no off-screen bloom/blur/color buffers or extra full-screen passes.
  if(mobile){
    dust.visible=false;
    let mode:'auto'|'high'|'low'='auto', budget=600000, last=performance.now(), mean=16.7, frames=0,lastAdjust=last;
    const resize=()=>{const {width,height}=gameViewport();renderer.setPixelRatio(mobilePixelRatio(width,height,devicePixelRatio,budget));renderer.setSize(width,height,false);};
    watchViewport(resize);resize();
    const draw=()=>{const now=performance.now();mean=mean*.93+Math.min(150,now-last)*.07;last=now;
      if(mode==='auto'&&++frames%12===0&&now-lastAdjust>1500){lastAdjust=now;const next=mean>38?Math.max(260000,budget*.80):mean<22?Math.min(750000,budget*1.12):budget;if(next!==budget){budget=next;resize();}}
      renderer.render(scene,camera);
    };
    return Object.assign(draw,{setQuality:(q:'auto'|'high'|'low')=>{mode=q;budget=q==='high'?900000:q==='low'?300000:600000;renderer.shadowMap.enabled=false;resize();}});
  }
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.13, 0.32, 1.6));
  const blur = new ShaderPass(speedBlur);
  composer.addPass(blur);
  composer.addPass(new OutputPass());
  // تدريج ألوان سينمائي: تباين، ضلال باردة، إضاءة دافية، وأطراف غامقة
  composer.addPass(new ShaderPass({
    uniforms: { tDiffuse: { value: null } },
    vertexShader: speedBlur.vertexShader,
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
      void main() {
        vec3 c = texture2D(tDiffuse, vUv).rgb;
        c = (c - 0.5) * 1.025 + 0.5;
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        c *= mix(vec3(0.97, 0.99, 1.03), vec3(1.025, 1.0, 0.98), smoothstep(0.2, 0.75, l));
        c *= 1.0 - 0.17 * smoothstep(0.35, 0.85, length(vUv - 0.5));
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  let quality = Math.min(devicePixelRatio, 1.5);
  const resize = () => {
    composer.setPixelRatio(quality);
    composer.setSize(innerWidth, innerHeight);
  };
  addEventListener('resize', resize);
  resize();

  let enabled = true, adaptive = true;
  let average = 16.7, last = performance.now(), count = 0;
  const reduce = () => {
    if (renderer.shadowMap.enabled && quality >= 1) {
      scene.traverse(o=>{if(o instanceof THREE.DirectionalLight && o.shadow.mapSize.x>512){
        o.shadow.mapSize.set(512,512);o.shadow.map?.dispose();o.shadow.map=null;
      }});
    }
    quality=Math.max(.6,quality*.8);
    renderer.setPixelRatio(quality); composer.setPixelRatio(quality);
  };
  addEventListener('keydown', e => {
    if (e.code !== 'KeyG' || e.repeat) return;
    enabled = !enabled;
    dust.visible = enabled;
  });

  const draw = (travel: number, speedKmh: number) => {
    const now=performance.now(), elapsed=now-last;last=now;
    average=average*.94+Math.min(elapsed,120)*.06;
    if(adaptive && ++count%45===0 && average>34 && quality>.61) reduce();
    // Keep the main lighting and HDR reflections even on a slow GPU.
    if (!enabled || (quality<=.61 && average>65)) return renderer.render(scene, camera);
    (dust.material as THREE.ShaderMaterial).uniforms.travel.value = travel % 900;
    blur.uniforms.strength.value = Math.max(0, Math.min(1, (speedKmh - 100) / 140)) * 0.015;
    composer.render();
  };
  return Object.assign(draw,{setQuality:(mode:'auto'|'high'|'low')=>{adaptive=mode==='auto';quality=mode==='low'?.65:Math.min(devicePixelRatio,1.5);enabled=mode!=='low';renderer.shadowMap.enabled=mode!=='low';dust.visible=enabled;renderer.setPixelRatio(quality);composer.setPixelRatio(quality);}});
}

/** Volumetric Light (خدعة): مخروط شفاف بيتجمع نوره */
export function lightCone(radius: number, length: number, opacity: number) {
  return new THREE.Mesh(
    new THREE.ConeGeometry(radius, length, 24, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffe2a8, transparent: true, opacity, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }),
  );
}
