import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { boutiqueById, FEATURED_ROUTE, isFreeFlight, pilotSpeed, runtime, useStore } from '../store.js';
import { latLngToVector3, vector3ToLatLng } from '../utils/coordinates.js';
import { CRUISE_ALTITUDE, createLeg, pointOnLeg } from '../utils/flightPaths.js';
import { prefersReducedMotion } from '../utils/device.js';
import { materialById } from '../data/materials.js';

// ── Geometry ────────────────────────────────────────────────────────────────
// A wide swept dart, like a stealth paper glider. Seen from behind it reads as
// an M: the centre fold is a valley that hangs below as the body, the wings rise
// from it to a crease, then droop out to swept-back tips. The trailing edge
// steps forward at each crease. Local frame: nose +Z, up +Y.
const N = [0, 0, 0.5]; // nose
const T = [0, -0.17, -0.34]; // bottom of the centre fold at the tail
const wing = (s) => ({
  crease: [0.15 * s, -0.02, -0.2], // high point; the trailing edge steps forward here
  tip: [0.47 * s, -0.13, -0.46], // swept-back, drooping wing tip
});

export function facets() {
  const L = wing(1);
  const R = wing(-1);
  return [
    // body panels down into the centre fold, then the wing panels, each side
    [N, T, L.crease],
    [N, L.crease, L.tip],
    [N, R.crease, T],
    [N, R.tip, R.crease],
  ];
}

// Gives each facet real paper thickness: a top and bottom skin plus side walls.
function buildPaperGeometry(thickness = 0.006) {
  const pos = [];
  const v = (a) => new THREE.Vector3(...a);
  for (const tri of facets()) {
    const [a, b, c] = tri.map(v);
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize();
    const h = n.clone().multiplyScalar(thickness / 2);
    const top = [a, b, c].map((p) => p.clone().add(h));
    const bot = [a, b, c].map((p) => p.clone().sub(h));
    pos.push(...top.flatMap((p) => p.toArray()));
    pos.push(...[bot[0], bot[2], bot[1]].flatMap((p) => p.toArray()));
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3;
      pos.push(...[top[i], bot[i], bot[j]].flatMap((p) => p.toArray()));
      pos.push(...[top[i], bot[j], top[j]].flatMap((p) => p.toArray()));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  // Top-down UVs, so a brushed finish runs straight across the wings.
  const uv = [];
  for (let i = 0; i < pos.length; i += 3) uv.push(pos[i] + 0.5, pos[i + 2] + 0.5);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

// Brushed titanium, drawn once on a canvas: fine streaks running across the
// sheet plus speckled grain. One texture drives colour, roughness and bump.
function buildBrushedTexture(size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgb(200,200,200)';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 2600; i++) {
    const y = Math.random() * size;
    const shade = Math.random() < 0.5 ? 150 + Math.random() * 40 : 215 + Math.random() * 40;
    ctx.strokeStyle = `rgba(${shade},${shade},${shade},${0.08 + Math.random() * 0.22})`;
    ctx.lineWidth = 0.4 + Math.random() * 1.2;
    const x = Math.random() * size;
    const len = size * (0.2 + Math.random() * 0.8);
    ctx.beginPath();
    ctx.moveTo(x - len / 2, y);
    ctx.lineTo(x + len / 2, y + (Math.random() - 0.5) * 1.5);
    ctx.stroke();
  }
  const img = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 46;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.max(0, Math.min(255, img.data[i] + n));
  }
  ctx.putImageData(img, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  texture.anisotropy = 8;
  return texture;
}

function buildCreaseGeometry() {
  const g = new THREE.BufferGeometry();
  const surface = new THREE.BufferGeometry();
  surface.setAttribute('position', new THREE.Float32BufferAttribute(facets().flat(2), 3));
  const edges = new THREE.EdgesGeometry(surface, 1);
  g.copy(edges);
  return g;
}

// ── Flight ──────────────────────────────────────────────────────────────────
const PLANE_SCALE = 0.058;
const HOLD_RADIUS = 0.04; // radians around the marker
const HOLD_ALT = 0.032;
// Free flight (follow and pilot): no route, the plane simply keeps flying.
const FREE_SPEED = 0.1; // radians of the globe per second
const FREE_ALT_MIN = 0.018;
const FREE_ALT_MAX = 0.14;
const PILOT_TURN = 1.1; // radians per second at full stick
const PILOT_CLIMB = 0.035; // globe radii per second at full stick

const unitOf = (id) => {
  const b = boutiqueById[id];
  return latLngToVector3(b.lat, b.lng, 1);
};

export default function PaperAirplane() {
  const group = useRef();
  const paper = useMemo(() => buildPaperGeometry(), []);
  const skin = useRef();
  // A soft studio to reflect, so metal finishes read as metal. Built locally
  // and used by the plane only; the globe keeps its own shading.
  const { gl } = useThree();
  const envMap = useMemo(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const texture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    return texture;
  }, [gl]);
  const brushed = useMemo(() => buildBrushedTexture(), []);
  const finish = useRef(null);
  const edges = useRef();
  const creases = useMemo(() => buildCreaseGeometry(), []);

  // All flight state lives in a ref: it changes every frame.
  const f = useRef(null);
  if (!f.current) {
    const from = FEATURED_ROUTE[0];
    const to = FEATURED_ROUTE[1];
    const leg = createLeg(unitOf(from), unitOf(to));
    const start = pointOnLeg(leg, 0);
    f.current = {
      leg,
      fromId: from,
      toId: to,
      routeIndex: 1,
      t: 0,
      holding: false,
      holdCenter: new THREE.Vector3(),
      holdAngle: 0,
      carrot: start.clone(),
      pos: start.clone(),
      prev: start.clone(),
      forward: new THREE.Vector3().subVectors(pointOnLeg(leg, 0.01), start).normalize(),
      roll: 0,
      pitch: 0,
      free: false,
      alt: CRUISE_ALTITUDE,
      yaw: 0,
      climb: 0,
      wanderYaw: 0,
      wanderAlt: CRUISE_ALTITUDE,
      wanderIn: 0,
      legNo: 1,
      lastPublish: 0,
      version: 1,
    };
    runtime.leg = leg;
    runtime.legVersion = 1;
  }

  const startLeg = (toId) => {
    const s = f.current;
    const fromUnit = s.carrot.clone().normalize();
    const startAlt = s.carrot.length() - 1;
    s.leg = createLeg(fromUnit, unitOf(toId), { startAlt });
    s.toId = toId;
    s.t = 0;
    s.holding = false;
    s.legNo += 1;
    runtime.leg = s.leg;
    runtime.legVersion = (runtime.legVersion || 0) + 1;
  };

  const nextOnRoute = () => {
    const s = f.current;
    s.routeIndex = (s.routeIndex + 1) % FEATURED_ROUTE.length;
    if (FEATURED_ROUTE[s.routeIndex] === s.toId) s.routeIndex = (s.routeIndex + 1) % FEATURED_ROUTE.length;
    return FEATURED_ROUTE[s.routeIndex];
  };

  // Selecting a boutique re-routes the plane to it; closing the panel lets it
  // resume the campaign route.
  useEffect(
    () =>
      useStore.subscribe((state, prev) => {
        const s = f.current;
        if (state.selectedId && state.selectedId !== prev.selectedId) {
          if (s.toId !== state.selectedId || s.holding || s.free) {
            // Diverting mid-leg has no departure boutique; say so honestly.
            s.fromId = s.holding ? s.toId : null;
            startLeg(state.selectedId);
          }
        } else if (!state.selectedId && prev.selectedId && s.holding) {
          s.fromId = s.toId;
          startLeg(nextOnRoute());
        } else if (state.resetToken !== prev.resetToken && s.holding) {
          s.fromId = s.toId;
          startLeg(nextOnRoute());
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const tmp = useMemo(
    () => ({
      vel: new THREE.Vector3(),
      up: new THREE.Vector3(),
      x: new THREE.Vector3(),
      y: new THREE.Vector3(),
      m: new THREE.Matrix4(),
      q: new THREE.Quaternion(),
      rollQ: new THREE.Quaternion(),
      pitchQ: new THREE.Quaternion(),
      xAxis: new THREE.Vector3(1, 0, 0),
      axis: new THREE.Vector3(),
      color: new THREE.Color(),
      zAxis: new THREE.Vector3(0, 0, 1),
      prevFwd: new THREE.Vector3(),
      axisA: new THREE.Vector3(),
      axisB: new THREE.Vector3(),
    }),
    [],
  );

  useFrame((_, rawDt) => {
    const s = f.current;
    const dt = Math.min(rawDt, 0.05);
    const { flightPaused, selectedId, mode } = useStore.getState();
    const speed = prefersReducedMotion ? 0.6 : 1;
    // Piloting ignores pause: the person flying is the one in charge.
    const fdt = flightPaused && mode !== 'pilot' ? 0 : dt * speed;

    // 0. Switching between free flight and the boutique route.
    const free = isFreeFlight(mode);
    if (free && !s.free) {
      s.free = true;
      s.holding = false;
      s.fromId = null;
      s.toId = null;
      s.alt = s.pos.length() - 1;
      s.yaw = s.climb = 0;
      s.wanderIn = 0;
      runtime.leg = null;
      runtime.legVersion = (runtime.legVersion || 0) + 1;
    } else if (!free && s.free) {
      s.free = false;
      s.carrot.copy(s.pos);
      // A selection already re-routed the plane; otherwise rejoin the route.
      if (!selectedId) startLeg(nextOnRoute());
    }

    if (s.free) {
      // 1–2 (free). Steer by yaw and climb rates, then fly forward along the surface.
      let yawTarget;
      let climbTarget;
      if (mode === 'pilot') {
        const p = runtime.pilot;
        const ix = THREE.MathUtils.clamp(p.x + p.keyX, -1, 1);
        const iy = THREE.MathUtils.clamp(p.y + p.keyY, -1, 1);
        yawTarget = -ix * PILOT_TURN;
        climbTarget = iy * PILOT_CLIMB;
      } else {
        // Wander: a new gentle heading and height every few seconds.
        s.wanderIn -= fdt;
        if (s.wanderIn <= 0) {
          s.wanderIn = 3 + Math.random() * 4;
          s.wanderYaw = (Math.random() * 2 - 1) * 0.5;
          s.wanderAlt = THREE.MathUtils.lerp(0.025, 0.07, Math.random());
        }
        yawTarget = s.wanderYaw;
        climbTarget = THREE.MathUtils.clamp((s.wanderAlt - s.alt) * 0.5, -0.015, 0.015);
      }
      const ease = 1 - Math.exp(-fdt * 3);
      s.yaw += (yawTarget - s.yaw) * ease;
      s.climb += (climbTarget - s.climb) * ease;
      const nextAlt = THREE.MathUtils.clamp(s.alt + s.climb * fdt, FREE_ALT_MIN, FREE_ALT_MAX);
      if (nextAlt !== s.alt + s.climb * fdt) s.climb *= 0.8; // level off at the floor and ceiling
      s.alt = nextAlt;

      const boost = mode === 'pilot' ? pilotSpeed(runtime.pilot) : 1;
      tmp.up.copy(s.pos).normalize();
      s.forward.applyAxisAngle(tmp.up, s.yaw * fdt);
      // Rotating about up × forward carries both vectors forward over the globe.
      tmp.axis.crossVectors(tmp.up, s.forward).normalize();
      const step = FREE_SPEED * boost * fdt;
      tmp.up.applyAxisAngle(tmp.axis, step);
      s.forward.applyAxisAngle(tmp.axis, step);
      s.forward.addScaledVector(tmp.up, -s.forward.dot(tmp.up)).normalize();
      s.prev.copy(s.pos);
      s.pos.copy(tmp.up).multiplyScalar(1 + s.alt);
      s.carrot.copy(s.pos);
      if (fdt > 0) {
        const maxBank = mode === 'pilot' ? 0.95 : 0.75;
        const targetRoll = THREE.MathUtils.clamp(-s.yaw * 0.9, -maxBank, maxBank);
        s.roll += (targetRoll - s.roll) * (1 - Math.exp(-fdt * 3));
        const targetPitch = Math.atan2(s.climb, FREE_SPEED * boost) * 0.8;
        s.pitch += (targetPitch - s.pitch) * (1 - Math.exp(-fdt * 3));
      }
    } else if (s.holding) {
      s.holdAngle += fdt * 0.42;
      // Circle the marker: a small loop on the tangent plane around the boutique.
      tmp.axisA.set(0, 1, 0).cross(s.holdCenter).normalize();
      tmp.axisB.copy(s.holdCenter).cross(tmp.axisA).normalize();
      s.carrot
        .copy(s.holdCenter)
        .multiplyScalar(Math.cos(HOLD_RADIUS))
        .addScaledVector(tmp.axisA, Math.sin(HOLD_RADIUS) * Math.cos(s.holdAngle))
        .addScaledVector(tmp.axisB, Math.sin(HOLD_RADIUS) * Math.sin(s.holdAngle))
        .normalize()
        .multiplyScalar(1 + HOLD_ALT);
    } else {
      s.t += fdt;
      const u = Math.min(1, s.t / s.leg.duration);
      pointOnLeg(s.leg, u, s.carrot);
      if (u >= 1) {
        if (selectedId && selectedId === s.toId) {
          s.holding = true;
          s.holdCenter.copy(s.leg.b);
          // Join the loop at the point nearest the arrival direction.
          tmp.axisA.set(0, 1, 0).cross(s.holdCenter).normalize();
          tmp.axisB.copy(s.holdCenter).cross(tmp.axisA).normalize();
          s.holdAngle = Math.atan2(-s.forward.dot(tmp.axisB), -s.forward.dot(tmp.axisA));
        } else {
          s.fromId = s.toId;
          startLeg(nextOnRoute());
        }
      }
    }

    // 2. The plane chases the carrot, which rounds every corner into a turn.
    if (fdt > 0 && !s.free) {
      s.prev.copy(s.pos);
      // A softer chase gives wider, calmer turns when the plane is re-routed.
      s.pos.lerp(s.carrot, 1 - Math.exp(-fdt * 2.2));
      tmp.vel.subVectors(s.pos, s.prev);
      if (tmp.vel.lengthSq() > 1e-12) {
        tmp.prevFwd.copy(s.forward);
        s.forward.lerp(tmp.vel.normalize(), 1 - Math.exp(-fdt * 4)).normalize();
        tmp.up.copy(s.pos).normalize();
        s.pitch *= Math.exp(-fdt * 3);
        const yawRate = tmp.x.crossVectors(tmp.prevFwd, s.forward).dot(tmp.up) / fdt;
        const targetRoll = THREE.MathUtils.clamp(-yawRate * 0.9, -0.75, 0.75);
        s.roll += (targetRoll - s.roll) * (1 - Math.exp(-fdt * 3));
      }
    }

    // 3. Orient: nose along velocity, belly toward the Earth, then bank.
    tmp.up.copy(s.pos).normalize();
    tmp.x.crossVectors(tmp.up, s.forward).normalize();
    tmp.y.crossVectors(s.forward, tmp.x).normalize();
    tmp.m.makeBasis(tmp.x, tmp.y, s.forward);
    tmp.q.setFromRotationMatrix(tmp.m);
    tmp.pitchQ.setFromAxisAngle(tmp.xAxis, -s.pitch);
    tmp.rollQ.setFromAxisAngle(tmp.zAxis, s.roll);
    tmp.q.multiply(tmp.pitchQ).multiply(tmp.rollQ);
    group.current.position.copy(s.pos);
    group.current.quaternion.copy(tmp.q);
    // While it unfolds at a boutique, PlaneUnfold draws the paper in its place.
    group.current.visible = !runtime.unfolding;

    runtime.planePos.copy(s.pos);
    runtime.planeForward.copy(s.forward);
    runtime.planeUp.copy(tmp.y);
    runtime.planeQuat.copy(tmp.q);
    runtime.planeRoll = s.roll;

    // 3b. Ease toward the chosen case material rather than snapping to it.
    const mat = materialById[useStore.getState().materialId];
    if (mat && skin.current) {
      const k = prefersReducedMotion ? 1 : 1 - Math.exp(-dt * 5);
      skin.current.color.lerp(tmp.color.set(mat.color), k);
      skin.current.roughness += (mat.roughness - skin.current.roughness) * k;
      skin.current.metalness += (mat.metalness - skin.current.metalness) * k;
      skin.current.envMapIntensity += (mat.reflect - skin.current.envMapIntensity) * k;
      edges.current.color.lerp(tmp.color.set(mat.crease), k);
      // Swap the brushed finish on or off; the material recompiles only then.
      const texture = mat.finish === 'brushed' ? brushed : null;
      if (finish.current !== texture) {
        finish.current = texture;
        Object.assign(skin.current, { map: texture, roughnessMap: texture, bumpMap: texture, bumpScale: 1.2 });
        skin.current.needsUpdate = true;
      }
    }

    // 4. Publish a low-frequency summary for the DOM readout.
    s.lastPublish += dt;
    if (s.lastPublish > 0.25) {
      s.lastPublish = 0;
      const ll = s.free ? vector3ToLatLng(s.pos) : null;
      useStore.getState().setFlight({
        free: s.free,
        lat: ll?.lat,
        lng: ll?.lng,
        altitude: s.alt,
        fromId: s.fromId,
        toId: s.toId,
        progress: s.holding ? 1 : Math.min(1, s.t / s.leg.duration),
        holding: s.holding,
        leg: s.legNo,
      });
    }
  });

  return (
    <group ref={group} scale={PLANE_SCALE}>
      <mesh geometry={paper} castShadow={false}>
        <meshStandardMaterial ref={skin} color="#EEEEEA" roughness={0.42} metalness={0} envMap={envMap} envMapIntensity={0.5} side={THREE.DoubleSide} flatShading />
      </mesh>
      <lineSegments geometry={creases}>
        <lineBasicMaterial ref={edges} color="#A6AAAD" transparent opacity={0.55} />
      </lineSegments>
    </group>
  );
}

export { CRUISE_ALTITUDE };
