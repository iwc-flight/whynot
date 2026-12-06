import { create } from 'zustand';
import * as THREE from 'three';
import boutiques from './data/boutiques.json';
import campaign from './data/campaign.json';
import { materialById } from './data/materials.js';

export { boutiques };
export const boutiqueById = Object.fromEntries(boutiques.map((b) => [b.id, b]));
export const campaignFor = (id) => campaign[id] || null;

// The campaign route: the six boutiques the concept began with, all verified
// against IWC's store locator (Zurich, Dubai Mall, Shanghai Nanjing West Road,
// Beverly Hills, New York Madison Avenue, Paris L'Appartement Champs-Élysées).
export const FEATURED_ROUTE = ['1887', '255', '3182', '292', '294', '1755'];
// Each of those six has a room of its own: the paper-plane boutique page in
// public/rooms (from "IWC plane test"), opened with ?store=<room id>.
export const ROOM_FOR = { 1887: 'zurich', 255: 'dubai', 3182: 'shanghai', 292: 'beverly-hills', 294: 'new-york', 1755: 'paris' };
export const roomUrl = (id) => (ROOM_FOR[id] ? `${import.meta.env.BASE_URL}rooms/boutique.html?store=${ROOM_FOR[id]}` : null);

export const REGIONS = ['ALL', 'AMERICAS', 'EUROPE', 'ASIA PACIFIC', 'MIDDLE EAST', 'OTHER'].filter(
  (r) => r === 'ALL' || boutiques.some((b) => b.region === r),
);
// Where the camera turns to when a region filter is chosen.
export const REGION_VIEW = {
  AMERICAS: { lat: 28, lng: -92 },
  EUROPE: { lat: 47, lng: 10 },
  'ASIA PACIFIC': { lat: 22, lng: 122 },
  'MIDDLE EAST': { lat: 26, lng: 47 },
  OTHER: { lat: -20, lng: 28 },
};

// Per-frame values shared between the 3D scene and the DOM, kept out of React
// state so they never trigger renders.
export const runtime = {
  planePos: new THREE.Vector3(0, 0, 1.1),
  planeForward: new THREE.Vector3(1, 0, 0),
  planeUp: new THREE.Vector3(0, 1, 0),
  planeQuat: new THREE.Quaternion(),
  unfolding: false, // the plane has left its loop to unfold at a boutique (PlaneUnfold)
  planeRoll: 0,
  // Take Control's sunset: 0 (space) … 1 (golden hour), and the sun's direction.
  sunset: 0, // warmth of the light and colours
  sky: 0, // how much of the sunset sky dome is showing
  sunDir: new THREE.Vector3(1, 0, 0),
  // Steering while piloting: -1…1 on each axis, from the mouse, touch or keys.
  // throttle: -1 (slowest) … 1 (fastest), from the left thumb stick on phones;
  // springs back. cruise: the same range, set by scroll or Q/E; it stays put.
  pilot: { x: 0, y: 0, keyX: 0, keyY: 0, boost: false, throttle: 0, cruise: -0.6 },
  interacting: false,
  lastInteraction: 0,
};

// The plane material is remembered per browser; storage can be blocked (private
// windows), so every access is guarded and the default always works.
const MATERIAL_KEY = 'iwc-flight-material';
const savedMaterial = (() => {
  try {
    return localStorage.getItem(MATERIAL_KEY);
  } catch {
    return null;
  }
})();

// Pilot Mode starts at this cruise setting (about 0.6×), slow enough to line up
// on a boutique; scroll, Q / E or the speed stick still go faster or slower.
export const PILOT_CRUISE = -0.6;

// Speed multiplier while piloting: about 0.35× at the slowest, 2.2× at the
// fastest, and boost doubles whatever is set.
export function pilotSpeed(p) {
  const t = Math.max(-1, Math.min(1, p.throttle + p.cruise));
  return (p.boost ? 2.2 : 1) * (t >= 0 ? 1 + t * 1.2 : 1 + t * 0.65);
}

// Follow and pilot both let the plane leave the boutique route and roam freely.
export const isFreeFlight = (mode) => mode === 'follow' || mode === 'pilot';

export const useStore = create((set, get) => ({
  introDone: false,
  selectedId: null,
  hoveredId: null,
  mode: 'explore', // 'explore' | 'follow' (free roam, chase cam) | 'pilot' (free roam, you steer)
  flightPaused: false,
  region: 'ALL',
  searchOpen: false,
  searchView: 'all', // 'all' boutiques, or just the six 'flagships'
  resetToken: 0,
  // { kind: 'boutique'|'region'|'home', lat, lng, distance? , token }
  cameraRequest: null,
  flight: { fromId: null, toId: null, progress: 0, holding: false, leg: 1 },
  materialId: materialById[savedMaterial] ? savedMaterial : 'lake-tahoe', // see data/materials.js

  setIntroDone: () => set({ introDone: true }),
  setHovered: (id) => get().hoveredId !== id && set({ hoveredId: id }),
  select: (id) => {
    const b = boutiqueById[id];
    if (!b) return;
    set((s) => ({
      selectedId: id,
      mode: 'explore',
      searchOpen: false,
          cameraRequest: { kind: 'boutique', lat: b.lat, lng: b.lng, token: (s.cameraRequest?.token || 0) + 1 },
    }));
  },
  closePanel: () => set({ selectedId: null }),
  setRegion: (region) =>
    set((s) => {
      const view = REGION_VIEW[region];
      return {
        region,
        cameraRequest: view
          ? { kind: 'region', ...view, token: (s.cameraRequest?.token || 0) + 1 }
          : { kind: 'home', token: (s.cameraRequest?.token || 0) + 1 },
      };
    }),
  follow: () => set({ mode: 'follow', selectedId: null, searchOpen: false }),
  pilot: () => set({ mode: 'pilot', selectedId: null, searchOpen: false }),
  explore: () => set({ mode: 'explore' }),
  togglePause: () => set((s) => ({ flightPaused: !s.flightPaused })),
  reset: () =>
    set((s) => ({
      selectedId: null,
      mode: 'explore',
      region: 'ALL',
      searchOpen: false,
          flightPaused: false,
      resetToken: s.resetToken + 1,
      cameraRequest: { kind: 'home', token: (s.cameraRequest?.token || 0) + 1 },
    })),
  // Opening the flagship list closes any boutique panel, so all six stay in view.
  setSearchOpen: (v, view = 'all') => set(v && view === 'flagships' ? { searchOpen: v, searchView: view, selectedId: null } : { searchOpen: v, searchView: view }),
  setFlight: (flight) => set({ flight }),
  setMaterial: (materialId) => {
    if (!materialById[materialId]) return;
    set({ materialId });
    try {
      localStorage.setItem(MATERIAL_KEY, materialId);
    } catch {
      // Not saved; the choice still applies for this visit.
    }
  },
}));
