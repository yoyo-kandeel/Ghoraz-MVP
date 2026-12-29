import * as THREE from 'three';

/** Interior Mapping: غرف وهمية ورا الشبابيك من غير أي geometry إضافية */
export function createInteriorMaterial(size: THREE.Vector3) {
  return new THREE.ShaderMaterial({
    uniforms: {
      size: { value: size },
      fogColor: { value: new THREE.Color(0xc4735f) },
    },
    vertexShader: `
      uniform vec3 size;
      varying vec3 vP, vCam, vN;
      varying float vDist;
      void main() {
        vP = position + size * 0.5;
        vCam = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz + size * 0.5;
        vN = normal;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vDist = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 fogColor;
      varying vec3 vP, vCam, vN;
      varying float vDist;
      const vec3 ROOM = vec3(3.0);
      float hash(vec3 c) { return fract(sin(dot(c, vec3(12.9, 78.2, 37.7))) * 43758.5); }
      void main() {
        vec3 d = normalize(vP - vCam);
        vec3 p = vP - vN * 0.01;
        vec3 cell = floor(p / ROOM);
        vec3 t = ((cell + step(0.0, d)) * ROOM - p) / d;
        float tHit = min(t.x, min(t.y, t.z));
        float shade = tHit == t.y ? (d.y > 0.0 ? 1.0 : 0.45) : (tHit == t.x ? 0.7 : 0.55);
        float lit = step(0.55, hash(cell));
        vec3 room = mix(vec3(0.03, 0.05, 0.09), vec3(1.0, 0.72, 0.38), lit) * shade;
        vec2 uv = fract((abs(vN.x) > 0.5 ? vP.zy : vP.xy) / 3.0);
        float frame = step(uv.x, 0.08) + step(0.92, uv.x) + step(uv.y, 0.12) + step(0.9, uv.y);
        vec3 col = (frame > 0.0 || abs(vN.y) > 0.5) ? vec3(0.07, 0.07, 0.09) : room;
        col = mix(col, fogColor, smoothstep(70.0, 260.0, vDist));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
