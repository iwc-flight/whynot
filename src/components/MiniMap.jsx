import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { runtime, useStore } from '../store.js';
import { latLngToVector3 } from '../utils/coordinates.js';
import boutiques from '../data/boutiques.json';

// A small Earth for Take Control: the hemisphere under the plane, north up,
// with the plane at the centre, the path behind it, the boutiques, the
// day/night line and where the sun sits (on the rim when it is out of view).
const TEX_W = 1024;
const TEX_H = 512;
const TRAIL = 60; // remembered positions
const TRAIL_STEP = 0.35; // seconds between them

const BOUTIQUES = boutiques.filter((b) => Number.isFinite(b.lat) && Number.isFinite(b.lng)).map((b) => latLngToVector3(b.lat, b.lng));

// The Blue Marble, shrunk and pushed toward the site's grey-navy palette once,
// so each redraw only has to look pixels up.
let texPromise;
function loadTexture() {
  texPromise ??= new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = TEX_W;
      c.height = TEX_H;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, TEX_W, TEX_H);
      const d = ctx.getImageData(0, 0, TEX_W, TEX_H).data;
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const water = b > Math.max(r, g) * 1.25 && lum < 110;
        if (water) {
          d[i] = 14; d[i + 1] = 22; d[i + 2] = 34;
        } else {
          const l = 60 + lum * 0.75;
          d[i] = l * 0.97; d[i + 1] = l * 0.99; d[i + 2] = l;
        }
      }
      resolve(d);
    };
    img.onerror = reject;
    img.src = `${import.meta.env.BASE_URL}textures/earth-blue-marble.jpg`;
  });
  return texPromise;
}

export default function MiniMap() {
  const on = useStore((s) => s.mode === 'pilot');
  const canvas = useRef();

  useEffect(() => {
    if (!on) return;
    let id;
    let tex = null;
    let frame = 0;
    let last = performance.now();
    let sinceTrail = TRAIL_STEP;
    const trail = [];
    const U = new THREE.Vector3();
    const E = new THREE.Vector3();
    const N = new THREE.Vector3();
    const P = new THREE.Vector3();
    const Y = new THREE.Vector3(0, 1, 0);
    loadTexture().then((d) => (tex = d), () => {});

    const draw = () => {
      id = requestAnimationFrame(draw);
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      sinceTrail += dt;
      if (sinceTrail >= TRAIL_STEP) {
        sinceTrail = 0;
        trail.push(runtime.planePos.clone().normalize());
        if (trail.length > TRAIL) trail.shift();
      }
      // The Earth itself is redrawn at ~20 fps; it moves slowly at this scale.
      if (frame++ % 3 !== 0) return;

      const c = canvas.current;
      if (!c) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const css = c.clientWidth;
      const size = Math.round(css * dpr);
      if (c.width !== size) c.width = c.height = size;
      const ctx = c.getContext('2d');
      const R = size / 2;

      U.copy(runtime.planePos).normalize();
      E.crossVectors(Y, U);
      if (E.lengthSq() < 1e-6) E.set(1, 0, 0);
      E.normalize();
      N.crossVectors(U, E).normalize();
      const sun = runtime.sunDir;
      const project = (v) => [R + v.dot(E) * R, R - v.dot(N) * R, v.dot(U)];

      // Earth: inverse orthographic projection, one pixel at a time.
      const img = ctx.createImageData(size, size);
      const out = img.data;
      for (let y = 0; y < size; y++) {
        const v = (R - y - 0.5) / R;
        for (let x = 0; x < size; x++) {
          const u = (x + 0.5 - R) / R;
          const rr = u * u + v * v;
          if (rr > 1) continue;
          const z = Math.sqrt(1 - rr);
          const px = u * E.x + v * N.x + z * U.x;
          const py = u * E.y + v * N.y + z * U.y;
          const pz = u * E.z + v * N.z + z * U.z;
          // Same mapping as latLngToVector3, inverted.
          let theta = Math.atan2(pz, -px);
          if (theta < 0) theta += Math.PI * 2;
          const tx = Math.min(TEX_W - 1, (theta / (Math.PI * 2)) * TEX_W) | 0;
          const ty = Math.min(TEX_H - 1, (Math.acos(Math.max(-1, Math.min(1, py))) / Math.PI) * TEX_H) | 0;
          const ndl = px * sun.x + py * sun.y + pz * sun.z;
          const lit = 0.3 + 0.7 * THREE.MathUtils.smoothstep(ndl, -0.15, 0.2);
          // Darken toward the limb so it reads as a ball.
          const shade = lit * (0.55 + 0.45 * z);
          const o = (y * size + x) * 4;
          if (tex) {
            const t = (ty * TEX_W + tx) * 4;
            out[o] = tex[t] * shade;
            out[o + 1] = tex[t + 1] * shade;
            out[o + 2] = tex[t + 2] * shade;
          } else {
            out[o] = out[o + 1] = out[o + 2] = 40 * shade;
          }
          out[o + 3] = 255;
        }
      }
      ctx.putImageData(img, 0, 0);

      // Boutiques on this side of the Earth.
      ctx.fillStyle = 'rgba(244, 244, 240, 0.55)';
      for (const b of BOUTIQUES) {
        const [bx, by, bz] = project(b);
        if (bz <= 0.02) continue;
        ctx.fillRect(bx - dpr * 0.75, by - dpr * 0.75, dpr * 1.5, dpr * 1.5);
      }

      // Where you have been.
      ctx.setLineDash([3 * dpr, 3 * dpr]);
      ctx.strokeStyle = 'rgba(197, 201, 204, 0.75)';
      ctx.lineWidth = dpr;
      ctx.beginPath();
      let pen = false;
      for (const q of trail) {
        const [qx, qy, qz] = project(q);
        if (qz <= 0) {
          pen = false;
          continue;
        }
        pen ? ctx.lineTo(qx, qy) : ctx.moveTo(qx, qy);
        pen = true;
      }
      ctx.lineTo(R, R);
      ctx.stroke();
      ctx.setLineDash([]);

      // The sun: drawn where it is, or pinned to the rim in its direction.
      let sx = sun.dot(E);
      let sy = sun.dot(N);
      const sz = sun.dot(U);
      if (sz <= 0) {
        const l = Math.hypot(sx, sy) || 1;
        sx /= l;
        sy /= l;
      }
      const sunX = R + sx * R * 0.9;
      const sunY = R - sy * R * 0.9;
      ctx.fillStyle = '#FFD08A';
      ctx.shadowColor = 'rgba(255, 170, 80, 0.9)';
      ctx.shadowBlur = 8 * dpr;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 3 * dpr, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // The plane: an orange arrow at the centre, pointing along its heading.
      const heading = Math.atan2(runtime.planeForward.dot(E), runtime.planeForward.dot(N));
      ctx.save();
      ctx.translate(R, R);
      ctx.rotate(heading);
      ctx.fillStyle = '#FF7200';
      ctx.shadowColor = 'rgba(255, 114, 0, 0.8)';
      ctx.shadowBlur = 6 * dpr;
      ctx.beginPath();
      ctx.moveTo(0, -6 * dpr);
      ctx.lineTo(4.5 * dpr, 5 * dpr);
      ctx.lineTo(0, 2.5 * dpr);
      ctx.lineTo(-4.5 * dpr, 5 * dpr);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    draw();
    return () => cancelAnimationFrame(id);
  }, [on]);

  return (
    <div className={`minimap ${on ? 'is-on' : ''}`} aria-hidden="true">
      <canvas ref={canvas} className="minimap__globe" />
      <span className="minimap__n label">N</span>
    </div>
  );
}
