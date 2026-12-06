import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { runtime, useStore } from '../store.js';

// Take Control's golden hour. On entry the sun is placed low on the horizon
// straight ahead of the plane, and while the cloud bank hides the change the
// sky warms from black space into a sunset: hot orange at the horizon, rose,
// then deep violet overhead. `runtime.sunset` (0…1) lets the globe, lights and
// clouds warm up with it.
const SUN_ELEVATION = -0.17; // radians from the local horizontal; just above the visible horizon at cruise height
const COLOUR_IN = 7.7; // seconds for the slow, eased shift from space to golden hour
// Leaving happens in two speeds: the warm colour drains to a cool grey dusk
// quickly, then that grey sky dissolves into black space slowly.
const WARM_OUT = 1.1;
const SKY_OUT = 3.85;

const vertex = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize((modelMatrix * vec4(position, 1.0)).xyz - cameraPosition);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragment = /* glsl */ `
  uniform float uSunset;
  uniform float uSky;
  uniform vec3 uUp;
  uniform vec3 uSun;
  uniform float uHorizon;
  varying vec3 vDir;
  void main() {
    vec3 dir = normalize(vDir);
    float t = clamp((dot(dir, uUp) - uHorizon) / 0.9, 0.0, 1.0); // 0 at the horizon, 1 high overhead
    float s = max(dot(dir, uSun), 0.0);

    // The campaign palette in linear light: yellow #FFE64C at the horizon,
    // a wide band of orange #E16B3B, a hint of red #DB4338, then Oceana #00263E above.
    vec3 yellow = vec3(1.0, 0.79, 0.07);
    vec3 orange = vec3(0.753, 0.147, 0.044);
    vec3 red = vec3(0.708, 0.056, 0.040);
    vec3 dusk = vec3(0.02, 0.07, 0.17);
    vec3 night = vec3(0.0, 0.019, 0.048);
    vec3 col = mix(mix(yellow, orange, 0.55), orange, smoothstep(0.0, 0.14, t));
    // Only a touch of red where the orange meets the blue.
    col = mix(col, mix(orange, red, 0.3), smoothstep(0.2, 0.36, t));
    col = mix(col, dusk, smoothstep(0.3, 0.6, t));
    col = mix(col, night, smoothstep(0.5, 1.0, t));

    // The horizon burns brightest toward the sun.
    col += mix(orange, yellow, 0.5) * pow(s, 6.0) * 0.6 * (1.0 - smoothstep(0.0, 0.35, t));
    col += yellow * pow(s, 60.0) * 0.8;
    // The sun itself.
    col = mix(col, vec3(1.0, 0.93, 0.62), smoothstep(0.99935, 0.99965, s));

    // The same sky with the colour drained out: a cool grey-blue dusk that
    // matches the Earth's glow, so it hands over to it without a seam.
    vec3 grey = mix(vec3(0.3, 0.36, 0.44), vec3(0.13, 0.15, 0.19), smoothstep(0.0, 0.35, t));
    grey = mix(grey, vec3(0.04, 0.045, 0.06), smoothstep(0.3, 1.0, t));

    // The page's background #08090B in linear light. The colour-space step below
    // brightens whatever we output, so this must be linear or "black" turns grey.
    vec3 space = vec3(0.0024, 0.0027, 0.0033);
    gl_FragColor = vec4(mix(space, mix(grey, col, uSunset), uSky), 1.0);
    #include <colorspace_fragment>
  }
`;

export default function Sunset() {
  const mesh = useRef();
  const state = useRef({ wasPiloting: false, t: 0, from: 0, skyFrom: 0 });
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        uniforms: {
          uSunset: { value: 0 },
          uSky: { value: 0 },
          uUp: { value: new THREE.Vector3(0, 1, 0) },
          uSun: { value: runtime.sunDir },
          uHorizon: { value: 0 },
        },
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
      }),
    [],
  );

  useFrame(({ camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const s = state.current;
    const piloting = useStore.getState().mode === 'pilot';
    if (piloting && !s.wasPiloting) {
      // Put the sun low on the horizon, dead ahead: fly into the sunset.
      const up = runtime.planePos.clone().normalize();
      const ahead = runtime.planeForward.clone().addScaledVector(up, -runtime.planeForward.dot(up)).normalize();
      runtime.sunDir.copy(ahead).multiplyScalar(Math.cos(SUN_ELEVATION)).addScaledVector(up, Math.sin(SUN_ELEVATION)).normalize();
      s.t = 0;
      s.from = runtime.sunset;
    } else if (!piloting && s.wasPiloting) {
      s.t = 0;
      s.from = runtime.sunset;
      s.skyFrom = runtime.sky;
    }
    s.wasPiloting = piloting;
    if (piloting) {
      // A slow ease-in-out: the colour creeps in through the clouds and keeps
      // deepening for a while after you come out of them.
      s.t += dt;
      const u = Math.min(1, s.t / COLOUR_IN);
      runtime.sunset = s.from + (1 - s.from) * u * u * (3 - 2 * u);
      runtime.sky = Math.max(runtime.sky, runtime.sunset);
    } else if (runtime.sky > 0) {
      s.t += dt;
      const w = Math.min(1, s.t / WARM_OUT);
      runtime.sunset = s.from * (1 - w * w * (3 - 2 * w));
      // Smootherstep: an especially soft start and finish for the sky itself.
      const u = Math.min(1, s.t / SKY_OUT);
      runtime.sky = s.skyFrom * (1 - u * u * u * (u * (u * 6 - 15) + 10));
      if (u >= 1) runtime.sky = runtime.sunset = 0;
    }

    mesh.current.visible = runtime.sky > 0.001;
    if (!mesh.current.visible) return;
    mesh.current.position.copy(camera.position);
    const r = camera.position.length();
    material.uniforms.uUp.value.copy(camera.position).normalize();
    // The visible horizon dips below the local horizontal as you climb.
    material.uniforms.uHorizon.value = -Math.sqrt(Math.max(0, 1 - 1 / (r * r)));
    // How warm the sky's own colour is: fully warm on the way in (so it fades
    // up from space as sunset, never as grey), draining to grey on the way out
    // because the warmth falls faster than the sky itself.
    material.uniforms.uSunset.value = runtime.sky > 0 ? Math.min(1, runtime.sunset / runtime.sky) : 1;
    material.uniforms.uSky.value = runtime.sky;
  });

  return (
    <mesh ref={mesh} material={material} renderOrder={-10} frustumCulled={false} raycast={() => null}>
      <sphereGeometry args={[40, 48, 24]} />
    </mesh>
  );
}
