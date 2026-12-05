import * as THREE from 'three';

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();

// Spherical interpolation between two unit vectors.
export function slerpUnit(a, b, t, target = new THREE.Vector3()) {
  const dot = THREE.MathUtils.clamp(a.dot(b), -1, 1);
  const omega = Math.acos(dot);
  if (omega < 1e-5) return target.copy(a);
  const s = Math.sin(omega);
  return target
    .copy(a)
    .multiplyScalar(Math.sin((1 - t) * omega) / s)
    .addScaledVector(b, Math.sin(t * omega) / s);
}

export const CRUISE_ALTITUDE = 0.035; // above the surface, globe radius = 1
export const ANGULAR_SPEED = 0.09; // radians of arc per second

// A great-circle leg that climbs with distance, so long hauls arc higher.
export function createLeg(fromUnit, toUnit, { startAlt = CRUISE_ALTITUDE, endAlt = CRUISE_ALTITUDE } = {}) {
  const a = fromUnit.clone().normalize();
  const b = toUnit.clone().normalize();
  const angle = Math.acos(THREE.MathUtils.clamp(a.dot(b), -1, 1));
  const peak = 0.02 + angle * 0.05;
  const duration = Math.max(3.5, angle / ANGULAR_SPEED);
  return { a, b, angle, peak, startAlt, endAlt, duration };
}

export function easeInOutSine(t) {
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

export function pointOnLeg(leg, t, target = new THREE.Vector3()) {
  // Half linear, half eased: calm departures and arrivals without stalling.
  const s = t * 0.5 + easeInOutSine(t) * 0.5;
  slerpUnit(leg.a, leg.b, s, target);
  const alt = THREE.MathUtils.lerp(leg.startAlt, leg.endAlt, s) + leg.peak * Math.sin(Math.PI * s);
  return target.multiplyScalar(1 + alt);
}

// Polyline of the whole leg, for drawing the planned route.
export function legPoints(leg, segments = 96) {
  const pts = [];
  for (let i = 0; i <= segments; i++) pts.push(pointOnLeg(leg, i / segments, new THREE.Vector3()));
  return pts;
}

// Unit vector for the nearest surface point under a world position.
export function surfaceUnder(p) {
  return _a.copy(p).normalize();
}

export function angleBetween(p, q) {
  return _a.copy(p).normalize().angleTo(_b.copy(q).normalize());
}
