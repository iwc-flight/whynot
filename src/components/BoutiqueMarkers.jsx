import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { boutiques, boutiqueById, ROOM_FOR, useStore } from '../store.js';
import { latLngToVector3 } from '../utils/coordinates.js';
import { prefersReducedMotion } from '../utils/device.js';

const QUAD = 0.075;
const HIT_RADIUS = 0.016;

const vertex = /* glsl */ `
  attribute float aPhase;
  attribute float aState;
  attribute float aRoom;
  uniform float uScale;
  varying vec2 vUv;
  varying float vState;
  varying float vPhase;
  varying float vFacing;
  varying float vRoom;
  void main() {
    vUv = uv;
    vRoom = aRoom;
    vState = aState;
    vPhase = aPhase;
    vec4 center = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    vec3 n = normalize(center.xyz);
    vFacing = dot(n, normalize(cameraPosition - center.xyz));
    vec4 world = modelMatrix * instanceMatrix * vec4(position * uScale, 1.0);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const fragment = /* glsl */ `
  uniform float uTime;
  uniform float uMotion;
  uniform vec3 uWhite;
  uniform vec3 uAccent;
  varying vec2 vUv;
  varying float vState;
  varying float vPhase;
  varying float vFacing;
  varying float vRoom;
  void main() {
    float d = length(vUv - 0.5) * 2.0; // 0 centre, 1 quad edge
    bool selected = vState > 1.5 && vState < 2.5;
    bool hovered = vState > 0.5 && vState < 1.5;
    bool dimmed = vState > 2.5;

    float core = 1.0 - smoothstep(0.10, 0.16, d);
    float halo = (1.0 - smoothstep(0.0, 0.42, d)) * 0.28;

    float cycle = selected ? 3.2 : 2.6;
    float t = fract(uTime / cycle + vPhase) * uMotion + (1.0 - uMotion) * 0.55;
    float ringR = mix(0.18, selected ? 0.98 : 0.62, t);
    float ring = (1.0 - smoothstep(0.0, 0.035, abs(d - ringR))) * (1.0 - t) * (selected ? 0.85 : 0.42);

    vec3 col = selected ? uAccent : uWhite;
    float a = core + halo + ring;
    // The six flagships with a room of their own shine orange: a hot white
    // core, a wide warm glow that breathes, and four soft rays.
    bool room = vRoom > 0.5;
    if (room) {
      float breathe = 0.82 + 0.18 * sin(uTime * 2.4 + vPhase * 6.28) * uMotion;
      float glow = (1.0 - smoothstep(0.0, 0.7, d)) * 0.55 * breathe;
      vec2 q = abs(vUv - 0.5) * 2.0;
      float rays = (exp(-q.x * 26.0) + exp(-q.y * 26.0)) * (1.0 - smoothstep(0.0, 0.85, d)) * 0.35 * breathe;
      col = mix(uAccent, vec3(1.0, 0.86, 0.7), core * 0.6);
      a = core * 1.2 + glow + rays + ring * 1.2;
    }
    if (hovered) a = core + halo * 1.8 + ring * 1.6;
    if (selected) {
      float fixedRing = (1.0 - smoothstep(0.0, 0.03, abs(d - 0.34))) * 0.65;
      a += fixedRing;
    }
    if (dimmed) a *= 0.22;

    // Fade toward the limb so markers never sit on the horizon edge.
    a *= smoothstep(0.05, 0.28, vFacing);
    if (a < 0.01) discard;
    gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
  }
`;

// Where markers overlap (Paris has two boutiques a few streets apart), the
// pointer hits several at once. A flagship with its own room wins, so one
// click on the orange light always reaches it; otherwise the nearest one.
function pick(e, hit) {
  const ids = e.intersections.filter((i) => i.object === hit && i.instanceId != null).map((i) => boutiques[i.instanceId]?.id);
  return ids.find((id) => ROOM_FOR[id]) ?? ids[0] ?? null;
}

export default function BoutiqueMarkers() {
  const visRef = useRef();
  const hitRef = useRef();
  const lastScale = useRef(1);
  const selectedId = useStore((s) => s.selectedId);
  const hoveredId = useStore((s) => s.hoveredId);
  const region = useStore((s) => s.region);

  const { positions, quats, phases, states, rooms } = useMemo(() => {
    const positions = [];
    const quats = [];
    const z = new THREE.Vector3(0, 0, 1);
    boutiques.forEach((b) => {
      const p = latLngToVector3(b.lat, b.lng, 1.004);
      positions.push(p);
      quats.push(new THREE.Quaternion().setFromUnitVectors(z, p.clone().normalize()));
    });
    const phases = new Float32Array(boutiques.map((_, i) => (i * 0.6180339) % 1));
    const states = new Float32Array(boutiques.length);
    const rooms = new Float32Array(boutiques.map((b) => (ROOM_FOR[b.id] ? 1 : 0)));
    return { positions, quats, phases, states, rooms };
  }, []);

  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(QUAD, QUAD);
    g.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));
    g.setAttribute('aState', new THREE.InstancedBufferAttribute(states, 1));
    g.setAttribute('aRoom', new THREE.InstancedBufferAttribute(rooms, 1));
    return g;
  }, [phases, states, rooms]);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uScale: { value: 1 },
      uMotion: { value: prefersReducedMotion ? 0 : 1 },
      uWhite: { value: new THREE.Color('#F4F4F0') },
      uAccent: { value: new THREE.Color('#FF5A1F') },
    }),
    [],
  );

  const writeMatrices = (scale) => {
    const m = new THREE.Matrix4();
    const one = new THREE.Vector3(1, 1, 1);
    const hitScale = new THREE.Vector3(scale, scale, scale);
    positions.forEach((p, i) => {
      m.compose(p, quats[i], one);
      visRef.current.setMatrixAt(i, m);
      m.compose(p, quats[i], hitScale);
      hitRef.current.setMatrixAt(i, m);
    });
    visRef.current.instanceMatrix.needsUpdate = true;
    hitRef.current.instanceMatrix.needsUpdate = true;
    hitRef.current.computeBoundingSphere();
  };

  useEffect(() => {
    writeMatrices(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    boutiques.forEach((b, i) => {
      let s = 0;
      if (region !== 'ALL' && b.region !== region) s = 3;
      if (b.id === hoveredId) s = 1;
      if (b.id === selectedId) s = 2;
      states[i] = s;
    });
    geometry.attributes.aState.needsUpdate = true;
  }, [selectedId, hoveredId, region, states, geometry]);

  useFrame(({ camera, clock }) => {
    uniforms.uTime.value = clock.elapsedTime;
    // Keep markers a similar size on screen at any zoom.
    const s = THREE.MathUtils.clamp(camera.position.length() / 4.6, 0.32, 1.25);
    uniforms.uScale.value = s;
    if (Math.abs(s - lastScale.current) / lastScale.current > 0.06) {
      lastScale.current = s;
      writeMatrices(s);
    }
  });

  const hovered = hoveredId ? boutiqueById[hoveredId] : null;
  const hoveredPos = hovered ? latLngToVector3(hovered.lat, hovered.lng, 1.01) : null;

  return (
    <group>
      <instancedMesh ref={visRef} args={[geometry, null, boutiques.length]} raycast={() => null} renderOrder={3} frustumCulled={false}>
        <shaderMaterial
          vertexShader={vertex}
          fragmentShader={fragment}
          uniforms={uniforms}
          transparent
          depthWrite={false}
          blending={THREE.NormalBlending}
        />
      </instancedMesh>

      <instancedMesh
        ref={hitRef}
        args={[null, null, boutiques.length]}
        onPointerMove={(e) => {
          e.stopPropagation();
          useStore.getState().setHovered(pick(e, hitRef.current));
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          useStore.getState().setHovered(null);
          document.body.style.cursor = '';
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (e.delta > 6) return; // that was a drag, not a click
          const id = pick(e, hitRef.current);
          if (id) useStore.getState().select(id);
        }}
      >
        <sphereGeometry args={[HIT_RADIUS, 8, 6]} />
        <meshBasicMaterial colorWrite={false} depthWrite={false} />
      </instancedMesh>

      {hovered && (
        <Html position={hoveredPos} zIndexRange={[20, 10]} style={{ pointerEvents: 'none' }}>
          <div className="marker-label">
            <span className="marker-label__kicker">IWC {hovered.category === 'manufacture' ? 'MANUFACTURE' : 'BOUTIQUE'}</span>
            <span className="marker-label__city">{hovered.cityDisplay}</span>
            <span className="marker-label__country">{hovered.country}</span>
          </div>
        </Html>
      )}
    </group>
  );
}
