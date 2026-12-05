import * as THREE from 'three';

// Same convention as THREE.SphereGeometry's UV mapping of an equirectangular
// texture, so lat/lng land exactly on the texture's geography.
export function latLngToVector3(lat, lng, radius = 1, target = new THREE.Vector3()) {
  const phi = THREE.MathUtils.degToRad(90 - lat);
  const theta = THREE.MathUtils.degToRad(lng + 180);
  return target.set(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  );
}

export function vector3ToLatLng(v) {
  const r = v.length();
  const lat = 90 - THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(v.y / r, -1, 1)));
  let lng = THREE.MathUtils.radToDeg(Math.atan2(v.z, -v.x)) - 180;
  if (lng < -180) lng += 360;
  return { lat, lng };
}

// Shortest signed difference between two longitudes, in degrees.
export function lngDelta(from, to) {
  return ((((to - from) % 360) + 540) % 360) - 180;
}

export function formatCoord(lat, lng) {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}° ${ns}   ${Math.abs(lng).toFixed(4)}° ${ew}`;
}
