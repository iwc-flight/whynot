import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { runtime, useStore } from '../store.js';
import { isLowPower, prefersReducedMotion } from '../utils/device.js';

// Clouds as the way into Take Control: as the camera dives down to the plane,
// it bursts through a bank of soft puffs placed around and ahead of it, at
// about its height. They thin out and clear once you have control.
const CLOUDS = isLowPower ? 30 : 56;
const PUFFS = 7; // per cloud
const TRANSITION = 6.5; // seconds the cloud bank lasts after entering

const vertex = /* glsl */ `
  attribute vec3 aCenter;
  attribute float aSize;
  attribute float aSeed;
  varying vec2 vUv;
  varying float vSeed;
  varying float vDist;
  void main() {
    vUv = uv;
    vSeed = aSeed;
    // Billboard: grow the quad in view space so it always faces the camera.
    vec4 mv = viewMatrix * vec4(aCenter, 1.0);
    vDist = -mv.z;
    mv.xy += position.xy * aSize;
    gl_Position = projectionMatrix * mv;
  }
`;

const fragment = /* glsl */ `
  uniform float uOpacity;
  uniform float uWarm;
  varying vec2 vUv;
  varying float vSeed;
  varying float vDist;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; }
    return v;
  }
  void main() {
    vec2 p = vUv - 0.5;
    float r = length(p) * 2.0;
    float edge = 1.0 - smoothstep(0.35, 1.0, r);
    float n = fbm(p * 3.2 + vSeed * 17.0);
    float a = edge * smoothstep(0.25, 0.75, n + 0.25 * (1.0 - r));
    // Fade right at the camera (you are inside the cloud) and in the distance.
    a *= smoothstep(0.004, 0.05, vDist) * (1.0 - smoothstep(0.3, 0.55, vDist));
    // Lit from above: bright tops, cooler grey bellies; orange tops and blue bellies at sunset.
    vec3 belly = mix(vec3(0.62, 0.66, 0.72), vec3(0.3, 0.38, 0.52), uWarm);
    vec3 top = mix(vec3(0.97, 0.97, 0.96), vec3(1.0, 0.68, 0.38), uWarm);
    vec3 col = mix(belly, top, clamp(0.5 - p.y + n * 0.4, 0.0, 1.0));
    gl_FragColor = vec4(col, a * uOpacity * 0.85);
  }
`;

export default function Clouds() {
  const mesh = useRef();
  const state = useRef({ opacity: 0, placed: false, centers: [], wasPiloting: false, t: 0 });

  const { geometry, material } = useMemo(() => {
    const quad = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = quad.index;
    g.setAttribute('position', quad.attributes.position);
    g.setAttribute('uv', quad.attributes.uv);
    const n = CLOUDS * PUFFS;
    g.setAttribute('aCenter', new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array(n), 1));
    const seeds = new Float32Array(n).map(() => Math.random());
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
    g.instanceCount = n;
    const m = new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      uniforms: { uOpacity: { value: 0 }, uWarm: { value: 0 } },
      transparent: true,
      depthWrite: false,
    });
    return { geometry: g, material: m };
  }, []);

  const tmp = useMemo(
    () => ({
      up: new THREE.Vector3(),
      side: new THREE.Vector3(),
      dir: new THREE.Vector3(),
      axis: new THREE.Vector3(),
      c: new THREE.Vector3(),
      t1: new THREE.Vector3(),
      t2: new THREE.Vector3(),
    }),
    [],
  );

  // Put cloud `i` at an angle `dist` from the plane, `bearing` radians off its
  // heading, at roughly the plane's altitude, and scatter its puffs.
  const place = (i, dist, bearing) => {
    const s = state.current;
    const up = tmp.up.copy(runtime.planePos).normalize();
    const alt = runtime.planePos.length() - 1;
    tmp.side.crossVectors(runtime.planeForward, up).normalize();
    tmp.dir.copy(runtime.planeForward).multiplyScalar(Math.cos(bearing)).addScaledVector(tmp.side, Math.sin(bearing)).normalize();
    tmp.axis.crossVectors(up, tmp.dir).normalize();
    const center = tmp.c.copy(up).applyAxisAngle(tmp.axis, dist);
    s.centers[i] = center.clone();
    const cloudAlt = Math.max(0.016, alt + (Math.random() - 0.5) * 0.02);
    tmp.t1.crossVectors(center, Math.abs(center.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize();
    tmp.t2.crossVectors(center, tmp.t1).normalize();
    const pos = geometry.attributes.aCenter.array;
    const size = geometry.attributes.aSize.array;
    const scale = 0.6 + Math.random() * 0.8;
    for (let k = 0; k < PUFFS; k++) {
      const j = i * PUFFS + k;
      const spread = 0.028 * scale;
      const a = (Math.random() - 0.5) * 2 * spread;
      const b = (Math.random() - 0.5) * 2 * spread;
      const h = cloudAlt + (Math.random() - 0.3) * 0.007 * scale;
      tmp.c
        .copy(center)
        .addScaledVector(tmp.t1, a)
        .addScaledVector(tmp.t2, b)
        .normalize()
        .multiplyScalar(1 + h);
      tmp.c.toArray(pos, j * 3);
      size[j] = (0.026 + Math.random() * 0.03) * scale;
    }
    geometry.attributes.aCenter.needsUpdate = true;
    geometry.attributes.aSize.needsUpdate = true;
  };

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const s = state.current;
    const piloting = useStore.getState().mode === 'pilot';
    // Each entry into Take Control starts a fresh cloud bank.
    if (piloting && !s.wasPiloting) {
      s.t = 0;
      s.placed = false;
    }
    s.wasPiloting = piloting;
    s.t += dt;
    const inTransition = piloting && s.t < TRANSITION && !prefersReducedMotion;
    s.opacity += ((inTransition ? 1 : 0) - s.opacity) * (1 - Math.exp(-dt * (inTransition ? 1.5 : 0.6)));
    material.uniforms.uOpacity.value = s.opacity;
    material.uniforms.uWarm.value = runtime.sunset;
    mesh.current.visible = s.opacity > 0.01;
    // On entry, pack the bank tightly around the plane, mostly ahead of it.
    if (!s.placed && piloting) {
      for (let i = 0; i < CLOUDS; i++) {
        // Strung out along the next ~6 seconds of flight, so the bank lasts the whole dive.
        place(i, 0.02 + Math.random() * 0.62, (Math.random() - 0.5) * 0.9);
      }
      s.placed = true;
    }
  });

  return <mesh ref={mesh} geometry={geometry} material={material} frustumCulled={false} renderOrder={5} />;
}
