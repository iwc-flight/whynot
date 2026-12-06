import { Suspense, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import { boutiqueById, runtime } from '../store.js';
import { latLngToVector3 } from '../utils/coordinates.js';
import Globe from './Globe.jsx';
import BoutiqueMarkers from './BoutiqueMarkers.jsx';
import PaperAirplane from './PaperAirplane.jsx';
import PlaneUnfold from './PlaneUnfold.jsx';
import FlightTrail from './FlightTrail.jsx';
import Clouds from './Clouds.jsx';
import Sunset from './Sunset.jsx';
import CameraRig, { FOV } from './CameraRig.jsx';
import { isLowPower } from '../utils/device.js';

// Lights follow the camera so the paper plane reads the same from any angle.
// In Take Control they warm into sunset light coming from the low sun.
const COOL = { key: new THREE.Color('#FFFFFF'), ambient: new THREE.Color('#C5C9CC'), sky: new THREE.Color('#F4F4F0'), ground: new THREE.Color('#16191D') };
// Sunset light from the campaign palette: orange key, yellow sky, Oceana shadows.
const WARM = { key: new THREE.Color('#F29660'), ambient: new THREE.Color('#4A6580'), sky: new THREE.Color('#FFD27A'), ground: new THREE.Color('#00263E') };
function CameraLights() {
  const key = useRef();
  const ambient = useRef();
  const hemi = useRef();
  const offset = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }) => {
    if (!key.current) return;
    const k = runtime.sunset;
    offset.set(-3, 2.2, 2.6).applyQuaternion(camera.quaternion);
    if (k > 0) offset.lerp(runtime.sunDir.clone().multiplyScalar(4), k);
    key.current.position.copy(camera.position).add(offset);
    key.current.color.lerpColors(COOL.key, WARM.key, k);
    key.current.intensity = 1.9 + 0.6 * k;
    ambient.current.color.lerpColors(COOL.ambient, WARM.ambient, k);
    ambient.current.intensity = 0.55 - 0.15 * k;
    hemi.current.color.lerpColors(COOL.sky, WARM.sky, k);
    hemi.current.groundColor.lerpColors(COOL.ground, WARM.ground, k);
  });
  return (
    <>
      <ambientLight ref={ambient} intensity={0.55} color="#C5C9CC" />
      <hemisphereLight ref={hemi} args={['#F4F4F0', '#16191D', 0.45]} />
      <directionalLight ref={key} intensity={1.9} color="#FFFFFF" />
    </>
  );
}

// Dev-only: project a boutique to screen pixels, for browser testing.
function DevProbe() {
  const { camera, gl, get } = useThree();
  if (import.meta.env.DEV) {
    window.__iwcR3F = get;
    window.__iwcProject = (id) => {
      const b = boutiqueById[id];
      const v = latLngToVector3(b.lat, b.lng, 1.004).project(camera);
      const r = gl.domElement.getBoundingClientRect();
      return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
    };
  }
  return null;
}

export default function Scene() {
  const [dpr, setDpr] = useState(isLowPower ? 1 : Math.min(2, window.devicePixelRatio || 1));
  return (
    <Canvas
      className="scene"
      dpr={dpr}
      camera={{ fov: FOV, near: 0.01, far: 100, position: [0, 0, 10] }}
      gl={{ antialias: !isLowPower, powerPreference: 'high-performance', alpha: false }}
      onCreated={({ gl }) => gl.setClearColor('#08090B')}
      onPointerMissed={() => {}}
    >
      <PerformanceMonitor onDecline={() => setDpr(1)} flipflops={2} />
      <Sunset />
      <CameraLights />
      <CameraRig />
      {import.meta.env.DEV && <DevProbe />}
      <Suspense fallback={null}>
        <Globe segments={isLowPower ? 96 : 160} />
        <BoutiqueMarkers />
        <PaperAirplane />
        <PlaneUnfold />
        <FlightTrail />
        <Clouds />
      </Suspense>
    </Canvas>
  );
}
