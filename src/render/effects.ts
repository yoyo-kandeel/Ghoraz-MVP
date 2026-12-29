import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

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

const wetRoad = {
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
  vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying float vDist;
    void main() {
      vUv = textureMatrix * vec4(position, 1.0);
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vDist = -mv.z;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 color; varying vec4 vUv; varying float vDist;
    void main() {
      gl_FragColor = vec4(texture2DProj(tDiffuse, vUv).rgb, mix(0.02, 0.08, smoothstep(5.0, 80.0, vDist)));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

export function createEffects(
  renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, roadWidth: number,
) {
  // Planar Reflections
  const mirror = new Reflector(new THREE.PlaneGeometry(roadWidth, 220), {
    shader: wetRoad, textureWidth: 1024, textureHeight: 512,
  });
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.set(0, 0.004, 90);
  const mm = mirror.material as THREE.ShaderMaterial;
  mm.transparent = true;
  mm.depthWrite = false;
  scene.add(mirror);
  mirror.visible = false; // الانعكاس كان بيبين الطريق مية

  // GPU Particles: الحركة كلها في الـ vertex shader
  const pos = new Float32Array(350 * 3);
  for (let i = 0; i < pos.length; i += 3) {
    pos.set([(Math.random() - 0.5) * 30, Math.random() * 6, Math.random() * 90], i);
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
      gl_FragColor = vec4(1.0, 0.75, 0.45, max(a, 0.0) * 0.25);
    }`,
  }));
  dust.frustumCulled = false;
  scene.add(dust);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.2, 0.3, 1.3));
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
        c = (c - 0.5) * 1.12 + 0.5;
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        c *= mix(vec3(0.9, 0.98, 1.1), vec3(1.07, 1.0, 0.92), smoothstep(0.2, 0.75, l));
        c *= 1.0 - 0.45 * smoothstep(0.35, 0.85, length(vUv - 0.5));
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  const resize = () => {
    composer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    composer.setSize(innerWidth, innerHeight);
  };
  addEventListener('resize', resize);
  resize();

  let enabled = true;
  addEventListener('keydown', e => {
    if (e.code !== 'KeyG' || e.repeat) return;
    enabled = !enabled;
    dust.visible = enabled;
  });

  return (travel: number, speedKmh: number) => {
    if (!enabled) return renderer.render(scene, camera);
    (dust.material as THREE.ShaderMaterial).uniforms.travel.value = travel % 900;
    blur.uniforms.strength.value = Math.max(0, Math.min(1, (speedKmh - 100) / 140)) * 0.03;
    composer.render();
  };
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
