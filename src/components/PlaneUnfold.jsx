import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { boutiqueById, runtime, useStore } from '../store.js';
import { materialById } from '../data/materials.js';
import { funFactFor } from '../data/funFacts.js';
import { formatCoord } from '../utils/coordinates.js';
import { prefersReducedMotion } from '../utils/device.js';
import { facets as dartFacets } from './PaperAirplane.jsx';
import { SHEET_L, drawCreases, facetTransforms, foldProgress, foldSheet, paperFill } from '../utils/paperFold.js';

// Arriving at a boutique: the plane leaves its loop, glides up to the camera,
// stops and unfolds crease by crease into the sheet it was folded from, with
// that place's fun fact printed inside. Closing the panel (or clicking the
// sheet) folds it back up and sends it back to circling the boutique.
const PLANE_SCALE = 0.058; // same as PaperAirplane
const APPROACH = 1.1; // seconds: glide from the globe to the camera
const UNFOLD = 1.6; // seconds: undo the folds in reverse order
const OPEN_TIME = APPROACH + UNFOLD;
const REFOLD = 1.4; // folding back is a little faster than opening
const DEPTH = 0.25; // how far in front of the camera the sheet hangs
const THICK_OFFSET = 0.0018; // each face sits this far off the paper's mid-plane (sheet units)

const SANS = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const HEADLINE = `'Owners', ${SANS}`;
const TEX_W = 1024;
const TEX_H = Math.round(TEX_W * SHEET_L);

// Letter-spaced line of type. Returns its width.
function tracked(ctx, text, x, y, size, weight, family, track, align = 'left') {
  ctx.font = `${weight} ${size}px ${family}`;
  const chars = Array.from(text);
  const w = chars.reduce((a, ch) => a + ctx.measureText(ch).width, 0) + track * size * (chars.length - 1);
  if (y == null) return w;
  let cx = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
  for (const ch of chars) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + track * size;
  }
  return w;
}

function wrap(ctx, text, maxW) {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const t = line ? `${line} ${word}` : word;
    if (ctx.measureText(t).width > maxW && line) {
      lines.push(line);
      line = word;
    } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}

// The inside of the sheet: the boutique's fun fact, printed on paper dyed the
// chosen case colour, in dark ink on light finishes and light ink on dark ones.
function drawMessage(canvas, sheet, b, mat) {
  const ctx = canvas.getContext('2d');
  const S = TEX_W;
  const H = TEX_H;
  const M = 92;
  const boxW = S - 2 * M;
  paperFill(ctx, S, H);
  // Metal sheets take their colour from the material itself (see the frame loop).
  const tone = new THREE.Color(mat && !isMetal(mat) ? mat.color : '#ffffff');
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = `#${tone.getHexString()}`;
  ctx.fillRect(0, 0, S, H);
  ctx.globalCompositeOperation = 'source-over';
  const dark = 0.2126 * tone.r + 0.7152 * tone.g + 0.0722 * tone.b < 0.25; // linear luminance
  const rgb = dark ? '242,241,236' : '20,20,20';
  ctx.textBaseline = 'alphabetic';
  const ink = `rgb(${rgb})`;
  const soft = `rgba(${rgb},0.6)`;
  const fact = funFactFor(b);

  ctx.fillStyle = soft;
  tracked(ctx, fact ? `FUN FACT · ${b.cityDisplay.toUpperCase()}` : b.cityDisplay.toUpperCase(), M, M + 34, 28, 500, SANS, 0.16);

  if (fact) {
    // Large, bold and set to fill the upper part of the sheet; shrinks for long facts.
    let size = 70;
    let lines;
    do {
      ctx.font = `700 ${size}px ${SANS}`;
      lines = wrap(ctx, fact, boxW);
      size -= 2;
    } while (lines.length * size * 1.2 > H * 0.52 && size > 40);
    ctx.fillStyle = ink;
    const lh = size * 1.2;
    lines.forEach((l, i) => ctx.fillText(l, M, M + 150 + i * lh));
  }

  // The foot: the campaign line, then where this sheet landed.
  ctx.fillStyle = ink;
  tracked(ctx, 'WHY NOT.', M - 6, H - M - 150, 168, 500, HEADLINE, 0.03);
  ctx.fillStyle = `rgba(${rgb},0.18)`;
  ctx.fillRect(M, H - M - 108, boxW, 2);
  ctx.fillStyle = ink;
  tracked(ctx, b.label.toUpperCase(), M, H - M - 52, 30, 500, SANS, 0.12);
  ctx.fillStyle = soft;
  tracked(ctx, formatCoord(b.lat, b.lng), M, H - M - 6, 26, 400, SANS, 0.06);

  drawCreases(ctx, sheet, S, true, dark ? 0.19 : 0.32);
}

// The outside: plain paper with its creases.
function drawOutside(canvas, sheet) {
  const ctx = canvas.getContext('2d');
  paperFill(ctx, 512, Math.round(512 * SHEET_L));
  drawCreases(ctx, sheet, 512, false);
}

// Write every facet of the sheet, inside then outside, folded as `prog` says,
// in the plane's frame: x across, y up, nose along +z; length 1.
function writeSheet(sheet, prog, out) {
  const xf = facetTransforms(sheet, prog);
  const zc = 0.097 * prog[3];
  let k = 0;
  for (const side of [1, -1]) {
    sheet.facets.forEach((fc, f) => {
      const { R, t } = xf[f];
      const e = THICK_OFFSET * side;
      for (let i = 1; i < fc.poly.length - 1; i++) {
        for (const j of [0, i, i + 1]) {
          const [u, v] = fc.poly[j];
          const X = R[0] * u + R[1] * v + t[0] + R[2] * e;
          const Y = R[3] * u + R[4] * v + t[1] + R[5] * e;
          const Z = R[6] * u + R[7] * v + t[2] + R[8] * e;
          out[k++] = -X / SHEET_L;
          out[k++] = (Z - zc) / SHEET_L;
          out[k++] = (Y - SHEET_L / 2) / SHEET_L;
        }
      }
    });
  }
}

// The same paper pressed onto the globe plane's M-dart: each point of the
// folded sheet is stretched out to the dart's span and laid on the dart's
// surface (on whichever of its panels lies under it, seen from above). Blending
// from these positions to the folded sheet turns one plane into the other.
const DART_SPAN = 0.47 / 0.27; // dart half-span over the folded sheet's
function dartPositions(folded) {
  const tris = dartFacets(); // left body, left wing, right body, right wing
  const out = new Float32Array(folded.length);
  const bary = (tri, x, z) => {
    const [a, b, c] = tri;
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    const wa = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d;
    const wb = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d;
    return [wa, wb, 1 - wa - wb];
  };
  for (let i = 0; i < folded.length; i += 3) {
    const x = folded[i] * DART_SPAN;
    const z = folded[i + 2];
    const pair = x >= 0 ? [tris[0], tris[1]] : [tris[2], tris[3]];
    // The panel the point falls in, or the nearest one; then clamp onto it.
    let best = null;
    for (const tri of pair) {
      const w = bary(tri, x, z);
      const worst = Math.min(...w);
      if (!best || worst > best.worst) best = { tri, w, worst };
    }
    const w = best.w.map((v) => Math.max(0, v));
    const sum = w[0] + w[1] + w[2];
    for (let axis = 0; axis < 3; axis++) {
      out[i + axis] = (w[0] * best.tri[0][axis] + w[1] * best.tri[1][axis] + w[2] * best.tri[2][axis]) / sum;
    }
  }
  return out;
}

const WHITE = new THREE.Color('#ffffff');
const isMetal = (mat) => mat.metalness >= 0.8;
const METAL_SHEET_REFLECT = 0.6;
const METAL_SHEET_TONE = 0.4; // linear-light multiplier: lands the open sheet on the plane's mid-light grey

const smooth = (x) => {
  x = Math.min(1, Math.max(0, x));
  return x * x * (3 - 2 * x);
};

export default function PlaneUnfold() {
  const mesh = useRef();
  const state = useRef({ openT: 0, shownId: null, dismissed: null });

  // Choosing a boutique again (even the one already open) undoes a click-away,
  // so the sheet opens once more.
  useEffect(
    () =>
      useStore.subscribe((st, prev) => {
        if (st.cameraRequest?.kind === 'boutique' && st.cameraRequest.token !== prev.cameraRequest?.token) {
          state.current.dismissed = null;
        }
      }),
    [],
  );

  const { sheet, geometry, folded, dart, front, back, messageCanvas, messageTex, outsideTex } = useMemo(() => {
    const sheet = foldSheet();
    const tris = sheet.facets.reduce((n, fc) => n + fc.poly.length - 2, 0);
    const count = tris * 3; // vertices per face
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 2 * 3), 3));
    const uv = new Float32Array(count * 2 * 2);
    let k = 0;
    for (const side of [1, -1]) {
      for (const fc of sheet.facets) {
        for (let i = 1; i < fc.poly.length - 1; i++) {
          for (const j of [0, i, i + 1]) {
            const [u, v] = fc.poly[j];
            uv[k++] = side > 0 ? u + 0.5 : 0.5 - u;
            uv[k++] = v / SHEET_L;
          }
        }
      }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.addGroup(0, count, 0);
    g.addGroup(count, count, 1);
    const folded = new Float32Array(count * 2 * 3);
    writeSheet(sheet, [1, 1, 1, 1], folded);
    const dart = dartPositions(folded);

    const messageCanvas = document.createElement('canvas');
    messageCanvas.width = TEX_W;
    messageCanvas.height = TEX_H;
    const messageTex = new THREE.CanvasTexture(messageCanvas);
    messageTex.colorSpace = THREE.SRGBColorSpace;
    messageTex.anisotropy = 8;
    const outsideCanvas = document.createElement('canvas');
    outsideCanvas.width = 512;
    outsideCanvas.height = Math.round(512 * SHEET_L);
    drawOutside(outsideCanvas, sheet);
    const outsideTex = new THREE.CanvasTexture(outsideCanvas);
    outsideTex.colorSpace = THREE.SRGBColorSpace;

    // Lit like the plane, with a little of the paper's own brightness so the
    // print stays readable whichever way the light falls.
    const front = new THREE.MeshStandardMaterial({
      map: messageTex,
      emissiveMap: messageTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.4,
      roughness: 0.92,
      side: THREE.DoubleSide,
    });
    const back = new THREE.MeshStandardMaterial({ map: outsideTex, roughness: 0.85, side: THREE.DoubleSide });
    return { sheet, geometry: g, folded, dart, front, back, messageCanvas, messageTex, outsideTex };
  }, []);

  // The same soft studio the globe plane reflects, so its metal carries over.
  const { gl } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    front.envMap = back.envMap = env;
    front.needsUpdate = back.needsUpdate = true;
    return () => env.dispose();
  }, [gl, front, back]);

  // The headline face may load after the first print; reprint once it has.
  useEffect(() => {
    document.fonts?.load(`500 168px Owners`).then(() => {
      const id = state.current.shownId;
      if (id && boutiqueById[id]) {
        drawMessage(messageCanvas, sheet, boutiqueById[id], materialById[useStore.getState().materialId]);
        messageTex.needsUpdate = true;
      }
    }, () => {});
  }, [messageCanvas, messageTex, sheet]);

  const tmp = useMemo(
    () => ({
      fwd: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
      back: new THREE.Vector3(),
      negRight: new THREE.Vector3(),
      pos: new THREE.Vector3(),
      m: new THREE.Matrix4(),
      q: new THREE.Quaternion(),
      color: new THREE.Color(),
    }),
    [],
  );

  useFrame(({ camera, size }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const s = state.current;
    const st = useStore.getState();
    const { selectedId, flight, mode } = st;
    // Clicking the sheet away holds for this boutique until another is chosen.
    if (s.dismissed && s.dismissed !== selectedId) s.dismissed = null;
    const arrived = Boolean(selectedId) && flight.holding && flight.toId === selectedId && mode === 'explore';
    // A new boutique's message is only printed once the last sheet is folded away.
    const want = arrived && s.dismissed !== selectedId && (s.openT <= 0 || s.shownId === selectedId);

    if (want && s.openT <= 0 && s.shownId !== selectedId) {
      s.shownId = selectedId;
      s.shownMat = null;
    }
    // Print (or reprint, when another colour is picked) in the chosen colour.
    if (s.shownId && boutiqueById[s.shownId] && s.shownMat !== st.materialId) {
      s.shownMat = st.materialId;
      drawMessage(messageCanvas, sheet, boutiqueById[s.shownId], materialById[st.materialId]);
      messageTex.needsUpdate = true;
    }
    if (prefersReducedMotion) s.openT = want ? OPEN_TIME : 0;
    else s.openT = THREE.MathUtils.clamp(s.openT + (want ? dt : -dt * REFOLD), 0, OPEN_TIME);

    runtime.unfolding = s.openT > 0;
    mesh.current.visible = s.openT > 0;
    if (!mesh.current.visible) return;

    // Where the open sheet hangs: facing the camera, nose up, in the clear part
    // of the screen (left of the boutique panel, or above it on phones).
    const W = size.width;
    const H = size.height;
    let cx;
    let cy;
    let px;
    if (W > 820) {
      const panelW = Math.max(340, Math.min(420, 0.34 * W));
      const top = 77;
      const bottom = H - 110;
      cx = (W - panelW) / 2;
      cy = (top + bottom) / 2;
      px = Math.min((bottom - top) * 0.86, ((W - panelW) * 0.8) / (1 / SHEET_L));
    } else {
      const panelH = Math.min(0.36 * H, 320); // matches the phone panel in global.css
      const top = 64;
      const bottom = H - panelH;
      cx = W / 2;
      cy = (top + bottom) / 2;
      px = Math.min((bottom - top) * 0.92, (W * 0.86) / (1 / SHEET_L));
    }
    // The camera rig shifts the whole picture (setViewOffset) to make room for
    // the hero or the panel; a screen point sits that far into the full frame.
    if (camera.view?.enabled) {
      cx += camera.view.offsetX;
      cy += camera.view.offsetY;
    }
    const hh = DEPTH * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const hw = hh * (W / H);
    camera.getWorldDirection(tmp.fwd);
    tmp.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    tmp.right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    tmp.back.copy(tmp.fwd).negate();
    tmp.pos
      .copy(camera.position)
      .addScaledVector(tmp.fwd, DEPTH)
      .addScaledVector(tmp.right, ((cx / W) * 2 - 1) * hw)
      .addScaledVector(tmp.up, (1 - (cy / H) * 2) * hh);
    const presentScale = (px / H) * 2 * hh;
    tmp.m.makeBasis(tmp.negRight.copy(tmp.right).negate(), tmp.back, tmp.up);
    tmp.q.setFromRotationMatrix(tmp.m);

    // Glide from the plane on the globe to that spot, growing as it comes.
    const g = smooth(s.openT / APPROACH);
    const glide = g * g * (3 - 2 * g); // extra soft at both ends
    mesh.current.position.lerpVectors(runtime.planePos, tmp.pos, glide);
    mesh.current.quaternion.slerpQuaternions(runtime.planeQuat, tmp.q, glide);
    mesh.current.scale.setScalar(PLANE_SCALE * Math.pow(presentScale / PLANE_SCALE, glide));

    // Finish: it leaves as the plane, in the chosen case material, and opens
    // into a sheet of the same colour. Ceramics turn to matt paper (the print
    // carries the colour, so the inside fades to a white tint as it appears);
    // metal stays metal, same grey and just as reflective, printed in ink.
    const opening = s.openT > APPROACH;
    const paper = smooth(s.openT / OPEN_TIME);
    const whiten = smooth((s.openT - APPROACH) / (UNFOLD * 0.45));
    const mat = materialById[st.materialId];
    if (mat) {
      tmp.color.set(mat.color);
      const metal = isMetal(mat);
      back.color.copy(tmp.color);
      front.color.copy(tmp.color);
      if (!metal) front.color.lerp(WHITE, whiten);
      const p = metal ? 0 : paper;
      for (const m of [front, back]) {
        m.metalness = mat.metalness * (1 - 0.7 * p);
        m.roughness = THREE.MathUtils.lerp(mat.roughness, 0.7, p);
        m.envMapIntensity = THREE.MathUtils.lerp(mat.reflect, 0.45, p);
      }
      // Close to the camera and square to it, metal mirrors the bright studio
      // straight back and turns white: tone the reflection down from the start
      // of the glide, so the plane arrives, opens and stays the same reflective
      // grey it is on the globe.
      if (metal) {
        for (const m of [front, back]) {
          m.envMapIntensity = THREE.MathUtils.lerp(mat.reflect, METAL_SHEET_REFLECT, glide);
          m.color.multiplyScalar(THREE.MathUtils.lerp(1, METAL_SHEET_TONE, glide));
        }
      }
    }
    const inside = opening ? messageTex : outsideTex;
    if (front.map !== inside) front.map = front.emissiveMap = inside;
    front.emissiveIntensity = (mat && isMetal(mat) ? 0.08 : 0.25) * whiten;

    // Shape: the M-dart reshapes into the folded sheet during the glide, then
    // the sheet unfolds crease by crease.
    const pos = geometry.attributes.position.array;
    if (!opening) {
      for (let i = 0; i < pos.length; i++) pos[i] = dart[i] + (folded[i] - dart[i]) * glide;
    } else {
      writeSheet(sheet, foldProgress((s.openT - APPROACH) / UNFOLD), pos);
    }
    geometry.attributes.position.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere(); // for clicks on the sheet
  });

  return (
    <mesh
      ref={mesh}
      geometry={geometry}
      material={[front, back]}
      visible={false}
      frustumCulled={false}
      renderOrder={20}
      onClick={(e) => {
        const s = state.current;
        if (s.openT < OPEN_TIME * 0.8) return;
        e.stopPropagation();
        s.dismissed = useStore.getState().selectedId;
      }}
    />
  );
}
