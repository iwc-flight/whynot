import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { runtime } from '../store.js';
import { legPoints } from '../utils/flightPaths.js';

// The wake: a short run of dashes behind the plane, in the same quiet grey as
// the route. Each point keeps the distance flown when it was laid down, so the
// dashes stay put on the map instead of sliding along with the plane.
const COUNT = 48;
const MIN_STEP = 0.004;

function Trail() {
  const points = useRef([]);
  const odometer = useRef(0);
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3));
    g.setAttribute('lineDistance', new THREE.BufferAttribute(new Float32Array(COUNT), 1));
    g.setDrawRange(0, 0);
    return g;
  }, []);

  useFrame(() => {
    const pts = points.current;
    // Emit from just behind the tail, not the plane's centre.
    const tail = runtime.planePos.clone().addScaledVector(runtime.planeForward, -0.028);
    // A teleport (hot reload, tab wake-up) would draw a chord through the Earth.
    if (pts.length && pts[0].p.distanceTo(tail) > 0.15) pts.length = 0;
    const step = pts.length ? pts[0].p.distanceTo(tail) : 0;
    if (!pts.length || step > MIN_STEP) {
      odometer.current += step;
      pts.unshift({ p: tail, d: odometer.current });
      if (pts.length > COUNT) pts.pop();
    }
    const pos = geometry.attributes.position.array;
    const dist = geometry.attributes.lineDistance.array;
    pts.forEach((v, i) => {
      v.p.toArray(pos, i * 3);
      dist[i] = v.d;
    });
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.lineDistance.needsUpdate = true;
    geometry.setDrawRange(0, pts.length);
  });

  return (
    <line geometry={geometry} frustumCulled={false} renderOrder={4}>
      <lineDashedMaterial color="#C5C9CC" transparent opacity={0.4} dashSize={0.01} gapSize={0.014} depthWrite={false} />
    </line>
  );
}

// The planned great-circle for the current leg, drawn as a faint dashed arc.
function Route() {
  const line = useRef();
  const version = useRef(0);
  useFrame(() => {
    if (!line.current || runtime.legVersion === version.current) return;
    version.current = runtime.legVersion;
    // Free flight has no planned route to draw.
    line.current.visible = !!runtime.leg;
    if (!runtime.leg) return;
    line.current.geometry.setFromPoints(legPoints(runtime.leg, 128));
    line.current.computeLineDistances();
  });
  return (
    <line ref={line} frustumCulled={false} renderOrder={2}>
      <bufferGeometry />
      <lineDashedMaterial color="#C5C9CC" transparent opacity={0.22} dashSize={0.01} gapSize={0.014} depthWrite={false} />
    </line>
  );
}

export default function FlightTrail() {
  return (
    <>
      <Route />
      <Trail />
    </>
  );
}
