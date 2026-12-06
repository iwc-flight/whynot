import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { isFreeFlight, PILOT_CRUISE, runtime, useStore } from '../store.js';
import { latLngToVector3, lngDelta, vector3ToLatLng } from '../utils/coordinates.js';
import { prefersReducedMotion } from '../utils/device.js';

export const FOV = 35;
const HOME = { lat: 24, lng: 28 };
const MIN_DIST = 1.5;
const MAX_DIST = 9;
const AUTO_DEG_PER_SEC = 2.6; // one turn every ~2.3 minutes
const RESUME_AFTER = 2.6; // seconds of stillness before auto-rotation returns
const PILOT_FOV = 58; // wider in the cockpit, for a sense of speed
const PILOT_DEADZONE = 0.08;

// Pointer position over the canvas → stick input, -1…1, with a small dead zone
// around the centre and a soft curve so small corrections stay small.
function stick(v) {
  const a = Math.min(1, Math.abs(v));
  if (a < PILOT_DEADZONE) return 0;
  return Math.sign(v) * Math.pow((a - PILOT_DEADZONE) / (1 - PILOT_DEADZONE), 1.4);
}
const PILOT_KEYS = {
  ArrowLeft: ['keyX', -1], KeyA: ['keyX', -1],
  ArrowRight: ['keyX', 1], KeyD: ['keyX', 1],
  ArrowUp: ['keyY', 1], KeyW: ['keyY', 1],
  ArrowDown: ['keyY', -1], KeyS: ['keyY', -1],
};

const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const halfTan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
// Camera distance at which the globe fills `frac` of the given half-extent.
const distFor = (frac, aspectFactor = 1) => 1 / Math.sin(Math.atan(frac * halfTan * aspectFactor));

export function homeDistance(width, height) {
  const aspect = width / height;
  const mobile = width <= 820;
  const byHeight = distFor(mobile ? 0.62 : 0.72);
  const byWidth = distFor(mobile ? 0.94 : 0.62, aspect);
  return Math.max(byHeight, byWidth);
}

export default function CameraRig() {
  const { camera, gl, size } = useThree();
  const r = useRef(null);
  const home = homeDistance(size.width, size.height);
  if (!r.current) {
    r.current = {
      lat: prefersReducedMotion ? HOME.lat : 4,
      lng: prefersReducedMotion ? HOME.lng : 95,
      dist: prefersReducedMotion ? home : home * 2.3,
      vLat: 0,
      vLng: 0,
      tween: null,
      followBlend: 0,
      followPos: new THREE.Vector3(),
      followLook: new THREE.Vector3(),
      followUp: new THREE.Vector3(0, 1, 0),
      fov: FOV,
      shiftX: 0,
      shiftY: 0,
      autoSpeed: 0,
      pointers: new Map(),
      pinchStart: 0,
      pinchDist: 0,
      introAt: performance.now() + 350,
    };
  }

  const startTween = (to, duration) => {
    const s = r.current;
    s.vLat = s.vLng = 0;
    s.tween = {
      from: { lat: s.lat, lng: s.lng, dist: s.dist },
      to: { lat: to.lat, lng: s.lng + lngDelta(s.lng, to.lng), dist: to.dist },
      t: 0,
      dur: prefersReducedMotion ? 0.001 : duration,
      onDone: to.onDone,
    };
  };

  // Intro: drift in from deep space toward the home composition.
  useEffect(() => {
    if (prefersReducedMotion) {
      useStore.getState().setIntroDone();
      return;
    }
    const id = setTimeout(() => {
      startTween({ ...HOME, dist: homeDistance(size.width, size.height), onDone: () => useStore.getState().setIntroDone() }, 3.6);
    }, 350);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Leaving Follow or Take Control for Explore pulls back out to the whole
  // globe, over wherever the plane was, instead of staying at chase distance.
  useEffect(
    () =>
      useStore.subscribe((state, prev) => {
        if (state.mode !== 'explore' || !isFreeFlight(prev.mode) || state.selectedId) return;
        const s = r.current;
        const homeD = homeDistance(gl.domElement.clientWidth, gl.domElement.clientHeight);
        startTween({ lat: s.lat, lng: s.lng, dist: homeD }, 2.4);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gl],
  );

  // Camera requests from the UI: a boutique, a region, or home.
  useEffect(
    () =>
      useStore.subscribe((state, prev) => {
        const req = state.cameraRequest;
        if (!req || req === prev.cameraRequest) return;
        const s = r.current;
        const w = gl.domElement.clientWidth;
        const h = gl.domElement.clientHeight;
        const homeD = homeDistance(w, h);
        let to;
        if (req.kind === 'boutique') to = { lat: req.lat, lng: req.lng, dist: w <= 820 ? 3.2 : 2.9 };
        else if (req.kind === 'region') to = { lat: req.lat, lng: req.lng, dist: homeD * 0.82 };
        else to = { ...HOME, dist: homeD };
        const arc = Math.abs(lngDelta(s.lng, to.lng)) + Math.abs(to.lat - s.lat);
        startTween(to, 1.7 + Math.min(arc, 180) / 180 + Math.abs(to.dist - s.dist) * 0.15);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [gl],
  );

  // Direct manipulation: drag to rotate, wheel or pinch to zoom.
  useEffect(() => {
    const el = gl.domElement;
    const s = r.current;
    const exitFollow = () => {
      if (useStore.getState().mode === 'follow') useStore.getState().explore();
    };
    const piloting = () => useStore.getState().mode === 'pilot';
    // The on-screen thumb sticks drive the plane themselves.
    const onSticks = (e) => e.target instanceof Element && !!e.target.closest('.pilot-sticks');
    const steer = (e) => {
      const rect = el.getBoundingClientRect();
      runtime.pilot.x = stick(((e.clientX - rect.left) / rect.width) * 2 - 1);
      runtime.pilot.y = stick(-(((e.clientY - rect.top) / rect.height) * 2 - 1));
    };
    const onDown = (e) => {
      if (piloting()) {
        if (onSticks(e)) return;
        // Touch steers while the finger is down; the mouse steers just by moving.
        if (e.pointerType !== 'mouse') steer(e);
        return;
      }
      s.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      el.setPointerCapture?.(e.pointerId);
      runtime.interacting = true;
      runtime.lastInteraction = performance.now();
      if (s.pointers.size === 2) {
        const [a, b] = [...s.pointers.values()];
        s.pinchStart = Math.hypot(a.x - b.x, a.y - b.y);
        s.pinchDist = s.dist;
      }
    };
    const onMove = (e) => {
      if (piloting()) {
        if (onSticks(e)) return;
        if (e.pointerType === 'mouse' || e.buttons) steer(e);
        return;
      }
      const p = s.pointers.get(e.pointerId);
      if (!p) return;
      if (e.pointerType === 'mouse' && e.buttons === 0) {
        // The release happened somewhere we never heard about.
        onUp(e);
        return;
      }
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (Math.abs(dx) + Math.abs(dy) > 2) {
        s.tween = null;
        exitFollow();
      }
      runtime.lastInteraction = performance.now();
      if (s.pointers.size === 1) {
        const k = (0.11 * (s.dist - 1)) / (el.clientHeight / 900);
        const dLng = -dx * k * 0.5;
        const dLat = dy * k * 0.5;
        s.lng += dLng;
        s.lat = THREE.MathUtils.clamp(s.lat + dLat, -75, 78);
        // Release velocity from real event timing, capped so a flick stays calm.
        const dt = Math.max(0.016, (e.timeStamp - (p.t || e.timeStamp - 16)) / 1000);
        const cap = 40;
        s.vLng = THREE.MathUtils.clamp(dLng / dt, -cap, cap);
        s.vLat = THREE.MathUtils.clamp(dLat / dt, -cap, cap);
        p.t = e.timeStamp;
      } else if (s.pointers.size === 2) {
        const [a, b] = [...s.pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (s.pinchStart > 0) s.dist = THREE.MathUtils.clamp((s.pinchDist * s.pinchStart) / d, MIN_DIST, MAX_DIST);
      }
    };
    const onUp = (e) => {
      if (piloting() && e.pointerType !== 'mouse' && !onSticks(e)) runtime.pilot.x = runtime.pilot.y = 0;
      const p = s.pointers.get(e.pointerId);
      // Held still before letting go: no fling.
      if (p && p.t && e.timeStamp - p.t > 90) s.vLng = s.vLat = 0;
      s.pointers.delete(e.pointerId);
      if (s.pointers.size < 2) s.pinchStart = 0;
      if (s.pointers.size === 0) runtime.interacting = false;
      runtime.lastInteraction = performance.now();
    };
    const onWheel = (e) => {
      e.preventDefault();
      if (piloting()) {
        // Scroll sets the cruise speed: up to go faster, down to slow down.
        const p = runtime.pilot;
        p.cruise = THREE.MathUtils.clamp(p.cruise - e.deltaY * 0.0025, -1, 1);
        return;
      }
      s.tween = null;
      exitFollow();
      runtime.lastInteraction = performance.now();
      s.dist = THREE.MathUtils.clamp(s.dist * Math.exp(e.deltaY * 0.0012), MIN_DIST, MAX_DIST);
    };
    const onKey = (e) => {
      if (!piloting() || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea')) return;
      const down = e.type === 'keydown';
      if (e.code === 'Space' || e.key === 'Shift') {
        e.preventDefault();
        runtime.pilot.boost = down;
        return;
      }
      if (e.code === 'KeyE' || e.code === 'KeyQ') {
        e.preventDefault();
        if (down) {
          const p = runtime.pilot;
          p.cruise = THREE.MathUtils.clamp(p.cruise + (e.code === 'KeyE' ? 0.25 : -0.25), -1, 1);
        }
        return;
      }
      const k = PILOT_KEYS[e.code];
      if (!k) return;
      e.preventDefault();
      runtime.pilot[k[0]] = down ? k[1] : runtime.pilot[k[0]] === k[1] ? 0 : runtime.pilot[k[0]];
    };
    // Start every pilot session level, whatever the mouse was doing before.
    const unsub = useStore.subscribe((state, prev) => {
      if (state.mode !== prev.mode) Object.assign(runtime.pilot, { x: 0, y: 0, keyX: 0, keyY: 0, boost: false, throttle: 0, cruise: PILOT_CRUISE });
    });
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      el.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      unsub();
    };
  }, [gl]);

  const tmp = useMemo(
    () => ({
      explorePos: new THREE.Vector3(),
      origin: new THREE.Vector3(),
      look: new THREE.Vector3(),
      pos: new THREE.Vector3(),
      up: new THREE.Vector3(),
      worldUp: new THREE.Vector3(0, 1, 0),
      desired: new THREE.Vector3(),
      desiredLook: new THREE.Vector3(),
      radial: new THREE.Vector3(),
      side: new THREE.Vector3(),
      camUp: new THREE.Vector3(),
    }),
    [],
  );

  useFrame((_, rawDt) => {
    const s = r.current;
    const dt = Math.min(rawDt, 0.05);
    const { mode, selectedId, introDone } = useStore.getState();
    const now = performance.now();

    // Tween, inertia and auto-rotation for the explore pose.
    if (s.tween) {
      const tw = s.tween;
      tw.t = Math.min(1, tw.t + dt / tw.dur);
      const e = easeInOutCubic(tw.t);
      s.lat = THREE.MathUtils.lerp(tw.from.lat, tw.to.lat, e);
      s.lng = THREE.MathUtils.lerp(tw.from.lng, tw.to.lng, e);
      // Pull back slightly mid-flight for long moves, like a camera crane.
      const lift = Math.sin(Math.PI * e) * Math.min(0.6, Math.abs(tw.to.lng - tw.from.lng) / 300);
      s.dist = THREE.MathUtils.lerp(tw.from.dist, tw.to.dist, e) + lift;
      if (tw.t >= 1) {
        s.tween = null;
        tw.onDone?.();
      }
    } else if (!runtime.interacting) {
      s.lng += s.vLng * dt;
      s.lat = THREE.MathUtils.clamp(s.lat + s.vLat * dt, -75, 78);
      const decay = Math.exp(-dt * 3.2);
      s.vLng *= decay;
      s.vLat *= decay;
    }
    const idle = (now - runtime.lastInteraction) / 1000 > RESUME_AFTER;
    const wantAuto = introDone && !prefersReducedMotion && !selectedId && mode === 'explore' && !runtime.interacting && !s.tween && idle;
    s.autoSpeed += ((wantAuto ? AUTO_DEG_PER_SEC : 0) - s.autoSpeed) * (1 - Math.exp(-dt * 0.8));
    s.lng -= s.autoSpeed * dt;

    // Follow pose: a chase camera behind and above the plane.
    // Pilot pose: first person, just over the tail, banking with the wings.
    const following = isFreeFlight(mode);
    const piloting = mode === 'pilot';
    tmp.radial.copy(runtime.planePos).normalize();
    tmp.camUp.copy(tmp.radial);
    if (piloting) {
      tmp.desired
        .copy(runtime.planePos)
        .addScaledVector(tmp.radial, 0.034)
        .addScaledVector(runtime.planeForward, -0.15);
      tmp.desiredLook
        .copy(runtime.planePos)
        .addScaledVector(runtime.planeForward, 0.45)
        .addScaledVector(tmp.radial, -0.14);
      tmp.camUp.applyAxisAngle(runtime.planeForward, runtime.planeRoll * 0.6);
    } else {
      // Low and behind, pitched down a little so the curve of the Earth fills
      // the lower part of the frame ahead of the plane.
      tmp.side.crossVectors(runtime.planeForward, tmp.radial).normalize();
      tmp.desired
        .copy(runtime.planePos)
        .addScaledVector(tmp.radial, 0.085)
        .addScaledVector(runtime.planeForward, -0.33)
        .addScaledVector(tmp.side, 0.12);
      tmp.desiredLook
        .copy(runtime.planePos)
        .addScaledVector(runtime.planeForward, 0.3)
        .addScaledVector(tmp.radial, -0.1);
    }
    const k = s.followBlend < 0.01 ? 1 : 1 - Math.exp(-dt * (piloting ? 7 : 2.6));
    s.followPos.lerp(tmp.desired, k);
    s.followLook.lerp(tmp.desiredLook, k);
    s.followUp.lerp(tmp.camUp, k).normalize();
    const blendTarget = following ? 1 : 0;
    // Diving into Take Control is slow and cinematic; the follow camera is quicker.
    s.followBlend += (blendTarget - s.followBlend) * (prefersReducedMotion ? 1 : 1 - Math.exp(-dt * (piloting ? 0.6 : 1.6)));
    if (following) {
      // Keep the explore pose parked over the plane so leaving follow is smooth.
      const ll = vector3ToLatLng(runtime.planePos);
      s.lat = THREE.MathUtils.clamp(ll.lat, -75, 78);
      s.lng = s.lng + lngDelta(s.lng, ll.lng);
      s.dist = 2.6;
      s.tween = null;
    }

    latLngToVector3(s.lat, s.lng, s.dist, tmp.explorePos);
    const b = s.followBlend * s.followBlend * (3 - 2 * s.followBlend);
    tmp.pos.lerpVectors(tmp.explorePos, s.followPos, b);
    tmp.look.lerpVectors(tmp.origin, s.followLook, b);
    tmp.up.lerpVectors(tmp.worldUp, s.followUp, b).normalize();
    camera.position.copy(tmp.pos);
    camera.up.copy(tmp.up);
    camera.lookAt(tmp.look);

    // Composition: globe right of centre beside the hero copy, left of the
    // panel when a boutique is open, raised above the mobile bottom sheet.
    const w = size.width;
    const h = size.height;
    const mobile = w <= 820;
    let sx = 0;
    let sy = 0;
    if (mobile) sy = following ? 0 : selectedId ? h * 0.29 : -h * 0.07;
    else sx = following ? 0 : selectedId ? -Math.min(230, w * 0.15) : w * 0.135;
    s.shiftX += (sx - s.shiftX) * (1 - Math.exp(-dt * 2.4));
    s.shiftY += (sy - s.shiftY) * (1 - Math.exp(-dt * 2.4));
    s.fov += ((piloting ? PILOT_FOV : FOV) - s.fov) * (1 - Math.exp(-dt * (piloting ? 0.8 : 2.4)));
    camera.fov = s.fov;
    camera.setViewOffset(w, h, -s.shiftX, s.shiftY, w, h);
  });

  return null;
}
