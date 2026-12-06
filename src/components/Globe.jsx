import { useMemo, useRef } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { latLngToVector3 } from '../utils/coordinates.js';
import { runtime, useStore } from '../store.js';

const ATMO_SCALE = 1.075;

const earthVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vPosW;
  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vPosW = world.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

// Desaturated land, deep navy oceans, a soft terminator and faint city light
// on the night side: a photographic Earth pushed toward the campaign palette.
const earthFragment = /* glsl */ `
  uniform sampler2D dayMap;
  uniform sampler2D nightMap;
  uniform vec3 sunDir;
  uniform float nightStrength;
  uniform float reveal;
  uniform float sunset;
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vPosW;

  void main() {
    vec3 day = texture2D(dayMap, vUv).rgb;
    float lum = dot(day, vec3(0.299, 0.587, 0.114));
    // Ocean mask from the Blue Marble itself (linear colour): pixels whose blue
    // clearly dominates and that aren't bright ice. Covers ~70% of the sphere.
    float ratio = day.b / (max(day.r, day.g) + 0.001);
    float water = smoothstep(1.3, 2.0, ratio) * (1.0 - smoothstep(0.25, 0.45, lum));

    vec3 land = mix(vec3(lum), day, 0.16);
    land = pow(land, vec3(1.15)) * vec3(0.64, 0.655, 0.66);

    vec3 ocean = vec3(0.028, 0.045, 0.072) + day * vec3(0.05, 0.07, 0.10);
    vec3 col = mix(land, ocean, water);

    vec3 N = normalize(vNormalW);
    vec3 V = normalize(cameraPosition - vPosW);
    float ndl = dot(N, sunDir);
    float light = smoothstep(-0.30, 0.55, ndl);
    // At sunset the light turns gold and the shadows deepen to dusk.
    vec3 lightColor = mix(vec3(1.0), vec3(1.0, 0.56, 0.28), sunset);
    col *= (0.13 - 0.05 * sunset + 0.92 * light) * lightColor;

    vec3 H = normalize(sunDir + V);
    col += water * pow(max(dot(N, H), 0.0), 70.0) * 0.16 * light;

    vec3 night = texture2D(nightMap, vUv).rgb;
    float dark = 1.0 - smoothstep(-0.18, 0.12, ndl);
    col += night * vec3(1.0, 0.78, 0.56) * nightStrength * dark;

    float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    col += mix(vec3(0.42, 0.52, 0.62) * 0.22, vec3(0.95, 0.42, 0.12) * 0.5, sunset) * fres;

    gl_FragColor = vec4(col * reveal, 1.0);
    #include <colorspace_fragment>
  }
`;

const atmosphereFragment = /* glsl */ `
  uniform vec3 sunDir;
  uniform float reveal;
  uniform float limb;
  uniform float sunset;
  uniform float camFade;
  varying vec3 vNormalW;
  varying vec3 vPosW;
  void main() {
    // Back faces of a shell slightly larger than the Earth: -dot(N, V) is ~0 at
    // the shell's outer edge and peaks at the Earth's limb, so the glow hugs
    // the horizon and fades to nothing outward.
    vec3 N = normalize(vNormalW);
    vec3 V = normalize(cameraPosition - vPosW);
    float rim = pow(clamp(-dot(N, V) / limb, 0.0, 1.0), 2.6);
    float lit = 0.3 + 0.7 * smoothstep(-0.5, 0.6, dot(N, sunDir));
    vec3 glow = mix(vec3(0.50, 0.62, 0.76) * 0.55, vec3(1.0, 0.45, 0.14) * 0.8, sunset);
    gl_FragColor = vec4(glow * rim * lit * reveal * camFade, 1.0);
  }
`;

function Graticule() {
  const geometry = useMemo(() => {
    const pts = [];
    const r = 1.0025;
    const push = (a, b) => pts.push(a.x, a.y, a.z, b.x, b.y, b.z);
    for (let lat = -75; lat <= 75; lat += 15) {
      for (let lng = -180; lng < 180; lng += 2) {
        push(latLngToVector3(lat, lng, r), latLngToVector3(lat, lng + 2, r));
      }
    }
    for (let lng = -180; lng < 180; lng += 15) {
      for (let lat = -88; lat < 88; lat += 2) {
        push(latLngToVector3(lat, lng, r), latLngToVector3(lat + 2, lng, r));
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, []);
  return (
    <lineSegments geometry={geometry} renderOrder={1}>
      <lineBasicMaterial color="#C5C9CC" transparent opacity={0.06} depthWrite={false} />
    </lineSegments>
  );
}

// Thin orbital rings around the globe: watch-bezel and flight-chart language.
function OrbitalRings() {
  const ref = useRef();
  const rings = useMemo(
    () =>
      [
        { r: 1.32, tilt: [1.2, 0.2, 0.35], opacity: 0.1, dash: false },
        { r: 1.48, tilt: [1.45, -0.4, -0.2], opacity: 0.06, dash: true },
      ].map((cfg) => {
        const pts = [];
        const seg = 256;
        for (let i = 0; i <= seg; i++) {
          const a = (i / seg) * Math.PI * 2;
          pts.push(new THREE.Vector3(Math.cos(a) * cfg.r, Math.sin(a) * cfg.r, 0));
        }
        const g = new THREE.BufferGeometry().setFromPoints(pts);
        return { ...cfg, geometry: g };
      }),
    [],
  );
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation.y += dt * 0.004;
  });
  return (
    <group ref={ref}>
      {rings.map((ring, i) => (
        <line key={i} geometry={ring.geometry} rotation={ring.tilt} onUpdate={(l) => ring.dash && l.computeLineDistances()}>
          {ring.dash ? (
            <lineDashedMaterial color="#C5C9CC" transparent opacity={ring.opacity} dashSize={0.012} gapSize={0.03} depthWrite={false} />
          ) : (
            <lineBasicMaterial color="#C5C9CC" transparent opacity={ring.opacity} depthWrite={false} />
          )}
        </line>
      ))}
    </group>
  );
}

export default function Globe({ segments = 128 }) {
  const [day, night] = useLoader(THREE.TextureLoader, [`${import.meta.env.BASE_URL}textures/earth-blue-marble.jpg`, `${import.meta.env.BASE_URL}textures/earth-night.jpg`]);
  const gl = useThree((s) => s.gl);
  useMemo(() => {
    day.colorSpace = THREE.SRGBColorSpace;
    night.colorSpace = THREE.SRGBColorSpace;
    const aniso = Math.min(8, gl.capabilities.getMaxAnisotropy());
    [day, night].forEach((t) => (t.anisotropy = aniso));
  }, [day, night, gl]);

  const uniforms = useMemo(
    () => ({
      dayMap: { value: day },
      nightMap: { value: night },
      sunDir: { value: new THREE.Vector3(1, 0.4, 1).normalize() },
      nightStrength: { value: 0.32 },
      reveal: { value: 0 },
      sunset: { value: 0 },
    }),
    [day, night],
  );
  const atmoUniforms = useMemo(
    () => ({ sunDir: uniforms.sunDir, reveal: uniforms.reveal, sunset: uniforms.sunset, camFade: { value: 1 }, limb: { value: Math.sqrt(1 - 1 / (ATMO_SCALE * ATMO_SCALE)) } }),
    [uniforms],
  );

  const sunLocal = useMemo(() => new THREE.Vector3(-0.75, 0.45, 0.62).normalize(), []);
  useFrame(({ camera }, dt) => {
    // Key light sits over the viewer's left shoulder, so the lit face always
    // turns toward the camera and the terminator falls on the right limb.
    uniforms.sunDir.value.copy(sunLocal).applyQuaternion(camera.quaternion);
    // In Take Control the light swings round to the low sunset sun.
    if (runtime.sunset > 0) uniforms.sunDir.value.lerp(runtime.sunDir, runtime.sunset).normalize();
    uniforms.sunset.value = runtime.sunset;
    // The glow is a thin shell; flying through it would flip the sky between
    // haze and black in one frame. Fade it out smoothly as the camera nears it
    // (it is back to full strength well before the follow camera's height).
    const r = camera.position.length();
    atmoUniforms.camFade.value = THREE.MathUtils.smoothstep(r, ATMO_SCALE + 0.004, ATMO_SCALE + 0.1);
    uniforms.reveal.value = Math.min(1, uniforms.reveal.value + dt * 0.4);
  });

  return (
    <group>
      <mesh
        name="earth"
        onPointerMove={(e) => {
          // The globe sits in front of anything on its far side: stop events here
          // so markers behind the Earth can't be hovered or clicked.
          e.stopPropagation();
          useStore.getState().setHovered(null);
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <sphereGeometry args={[1, segments, segments / 2]} />
        <shaderMaterial vertexShader={earthVertex} fragmentShader={earthFragment} uniforms={uniforms} />
      </mesh>
      <mesh scale={ATMO_SCALE} raycast={() => null}>
        <sphereGeometry args={[1, 64, 32]} />
        <shaderMaterial
          vertexShader={earthVertex}
          fragmentShader={atmosphereFragment}
          uniforms={atmoUniforms}
          side={THREE.BackSide}
          transparent
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      <Graticule />
      <OrbitalRings />
    </group>
  );
}
