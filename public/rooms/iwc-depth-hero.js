// =====================================================
//  IWC depth hero — Three.js
//  The photograph is rebuilt as a depth mesh: every pixel is pushed back
//  along its own camera ray to the distance in the depth map. Seen from
//  the original camera position the mesh is exactly the photo; moving the
//  camera reveals real perspective and parallax.
//  Pointer → camera shifts and pivots around the middle ground.
//  Scroll  → camera travels forward into the room.
// =====================================================
import * as THREE from 'three';

// ---------- Photo camera (assumed: wide architectural lens) ----------
const HFOV = 76 * Math.PI / 180;      // horizontal field of view of the photo
const NEAR = 2.0, FAR = 24;           // metres: closest floor/stool ↔ back wall
const PAD = 0.06;                     // mesh extends past the photo edges (edge pixels are stretched)
const ZOOM = 1.04;                    // slight overscan so edges never show

// ---------- Motion ----------
const LOOK = { x: 0.24, y: 0.13 };    // camera shift at full pointer travel (m)
const TURN = { x: 0.035, y: 0.02 };   // extra head turn at full pointer travel (rad)
const PIVOT = 8;                      // distance the camera pivots around (m)
const DOLLY = 2.0;                    // distance travelled over the full scroll (m)
const DRIFT_X = 0.35;                 // the path bends toward the open floor, away from the bar
const SCROLL_ZOOM = 1.5;              // lens tightens on the way in (less travel, less stretching)
const EASE_POINTER = 2.6;             // inertia (higher = snappier)
const EASE_SCROLL = 3.2;

const FADE = 1.1;                     // seconds for one room to dissolve into the next

export function mountDepthHero(root) {
  const stage = root.querySelector('.iwc-depth__stage');
  const poster = root.querySelector('.iwc-depth__poster');

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = matchMedia('(pointer: coarse)').matches;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    return;                            // no WebGL: the poster image stays
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 1);
  renderer.domElement.className = 'iwc-depth__canvas';
  stage.appendChild(renderer.domElement);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 200);

  // ---------- State ----------
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const scroll = { p: 0, t: 0 };
  const tanH = Math.tan(HFOV / 2);
  let width = 1, height = 1;
  let visible = true, ready = false;

  // One camera, one room at a time. A room is a photo, its depth map and
  // the mesh built from them; switching boutiques swaps the room only.
  let room = null;                     // the room on screen
  let next = null, fade = 0;           // the room fading in, and how far
  let wanted = null;                   // the image url most recently asked for
  const cache = new Map();             // image url → Promise<{ tex, depth }>

  // The outgoing room is drawn into this target and laid over the incoming one
  const fadeTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const fadeQuad = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.MeshBasicMaterial({ map: fadeTarget.texture, transparent: true, depthTest: false, depthWrite: false }));
  const fadeScene = new THREE.Scene();
  fadeScene.add(fadeQuad);
  const fadeCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // =====================================================
  //  Load photo + depth, build the mesh
  // =====================================================
  function load(url, depthUrl) {
    if (!cache.has(url)) {
      const p = Promise.all([loadTexture(url), loadDepth(depthUrl)]).then(([tex, depth]) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
        tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
        return { tex, depth };
      });
      p.catch(() => cache.delete(url));          // a failed photo may be tried again
      cache.set(url, p);
    }
    return cache.get(url);
  }

  function buildRoom({ tex, depth }, spec) {
    const photoAspect = tex.image.width / tex.image.height;
    const cols = coarse || window.innerWidth < 900 ? 560 : 1024;
    const rows = Math.round(cols / photoAspect);
    const tanV = tanH / photoAspect;
    const scene = new THREE.Scene();
    const mesh = new THREE.Mesh(
      buildDepthGeometry(depth, cols, rows, tanV),
      new THREE.MeshBasicMaterial({ map: tex }));
    scene.add(mesh);
    return { url: spec.image, scene, mesh, photoAspect, tanV, focusX: spec.focusX, focusY: spec.focusY };
  }

  function dropRoom(r) {
    if (r) r.mesh.geometry.dispose();            // the texture stays cached for a quick return
  }

  // Show a boutique: { image, depth, focusX, focusY }
  function show(spec) {
    wanted = spec.image;
    if (room && room.url === spec.image && !next) return;
    load(spec.image, spec.depth).then(data => {
      if (wanted !== spec.image) return;          // another boutique was picked meanwhile
      if (next) {                                 // a fade is still running: keep whichever shows more
        if (fade > 0.5) { dropRoom(room); room = next; } else dropRoom(next);
        next = null;
      }
      if (room && room.url === spec.image) return;
      const r = buildRoom(data, spec);
      if (!room || reduced) {
        dropRoom(room);
        room = r;
      } else {
        next = r; fade = 0;
      }
      if (!ready) { resize(); ready = true; root.classList.add('is-ready'); }
    }).catch(err => console.warn('[iwc-depth] staying on the still image:', err));
  }

  const specOf = el => ({
    image: el.dataset.image,
    depth: el.dataset.depth,
    focusX: parseFloat(el.dataset.focusX ?? '0.5'),   // where narrow screens crop to
    focusY: parseFloat(el.dataset.focusY ?? '0.5'),   // where wide screens crop to
  });

  show(specOf(root));
  root.addEventListener('iwc:room', () => show(specOf(root)));

  // Once the first room is up, quietly fetch the others so switching is instant
  const others = [...document.querySelectorAll('[data-room-image]')]
    .map(el => ({ image: el.dataset.roomImage, depth: el.dataset.roomDepth }));
  const idle = window.requestIdleCallback || (fn => setTimeout(fn, 400));
  (function preload(i) {
    if (i >= others.length) return;
    if (!ready) { setTimeout(() => preload(i), 500); return; }
    idle(() => load(others[i].image, others[i].depth).finally(() => preload(i + 1)));
  })(0);

  function loadTexture(url) {
    return new THREE.TextureLoader().loadAsync(url);
  }

  // Depth is packed 16-bit (R = high byte, G = low byte); decode without colour management
  async function loadDepth(url) {
    const blob = await (await fetch(url)).blob();
    const bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const c = document.createElement('canvas');
    c.width = bmp.width; c.height = bmp.height;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bmp, 0, 0);
    const px = ctx.getImageData(0, 0, c.width, c.height).data;
    const data = new Float32Array(c.width * c.height);
    for (let i = 0; i < data.length; i++) data[i] = (px[i * 4] * 256 + px[i * 4 + 1]) / 65535;
    return { w: c.width, h: c.height, data };
  }

  // Bilinear sample of the disparity map (0 = far, 1 = near), clamped to the edges
  function sampleDepth(d, u, v) {
    const x = Math.min(d.w - 1, Math.max(0, u * (d.w - 1)));
    const y = Math.min(d.h - 1, Math.max(0, v * (d.h - 1)));
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const x1 = Math.min(d.w - 1, x0 + 1), y1 = Math.min(d.h - 1, y0 + 1);
    const fx = x - x0, fy = y - y0;
    const a = d.data[y0 * d.w + x0], b = d.data[y0 * d.w + x1];
    const c = d.data[y1 * d.w + x0], e = d.data[y1 * d.w + x1];
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + e * fx) * fy;
  }

  // Grid over the photo (plus padding); each vertex sits on its pixel's camera ray
  function buildDepthGeometry(depth, cols, rows, tanV) {
    const nx = cols + 1, ny = rows + 1;
    const pos = new Float32Array(nx * ny * 3);
    const uvs = new Float32Array(nx * ny * 2);
    const invNear = 1 / NEAR, invFar = 1 / FAR;

    for (let j = 0; j < ny; j++) {
      const t = -PAD + (1 + 2 * PAD) * j / rows;            // image row, 0 = top
      const tc = Math.min(1, Math.max(0, t));
      for (let i = 0; i < nx; i++) {
        const u = -PAD + (1 + 2 * PAD) * i / cols;
        const uc = Math.min(1, Math.max(0, u));
        const disp = sampleDepth(depth, uc, tc);
        const Z = 1 / (disp * (invNear - invFar) + invFar);
        const k = j * nx + i;
        pos[k * 3]     = (u - 0.5) * 2 * tanH * Z;
        pos[k * 3 + 1] = (0.5 - t) * 2 * tanV * Z;
        pos[k * 3 + 2] = -Z;
        uvs[k * 2]     = uc;
        uvs[k * 2 + 1] = 1 - tc;
      }
    }

    const idx = new Uint32Array(cols * rows * 6);
    let n = 0;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      idx[n++] = a; idx[n++] = c; idx[n++] = b;
      idx[n++] = b; idx[n++] = c; idx[n++] = d;
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    return g;
  }

  // =====================================================
  //  Framing: "cover" the screen with the photo, like object-fit
  // =====================================================
  function resize() {
    width = stage.clientWidth || window.innerWidth;
    height = stage.clientHeight || window.innerHeight;
    renderer.setSize(width, height, false);
    const db = renderer.getDrawingBufferSize(new THREE.Vector2());
    fadeTarget.setSize(db.x, db.y);
  }

  // Asymmetric frustum so the crop follows focusX / focusY without bending perspective
  function updateProjection(r, zoom) {
    const aspect = width / height;
    let tx, ty, cx = 0, cy = 0;
    if (aspect >= r.photoAspect) {
      tx = tanH / zoom; ty = tx / aspect;
      const want = (0.5 - r.focusY) * 2 * r.tanV;
      const spare = r.tanV / zoom - ty;
      cy = Math.max(-spare, Math.min(spare, want));
    } else {
      ty = r.tanV / zoom; tx = ty * aspect;
      const want = (r.focusX - 0.5) * 2 * tanH;
      const spare = tanH / zoom - tx;
      cx = Math.max(-spare, Math.min(spare, want));
    }
    const n = camera.near;
    camera.projectionMatrix.makePerspective((cx - tx) * n, (cx + tx) * n, (cy + ty) * n, (cy - ty) * n, n, camera.far);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  // =====================================================
  //  Input
  // =====================================================
  const amp = reduced ? 0.3 : 1;

  window.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });

  // Touch: the finger position steers while it rests on the stage
  stage.addEventListener('touchmove', e => {
    const t = e.touches[0];
    if (!t) return;
    pointer.tx = (t.clientX / window.innerWidth) * 2 - 1;
    pointer.ty = (t.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });

  // Phones that report orientation without a permission prompt
  window.addEventListener('deviceorientation', e => {
    if (e.gamma == null || e.beta == null) return;
    pointer.tx = Math.max(-1, Math.min(1, e.gamma / 25));
    pointer.ty = Math.max(-1, Math.min(1, (e.beta - 50) / 25));
  }, { passive: true });

  document.documentElement.addEventListener('mouseleave', () => { pointer.tx = 0; pointer.ty = 0; });

  function readScroll() {
    const r = root.getBoundingClientRect();
    const travel = Math.max(1, r.height - window.innerHeight);
    scroll.t = Math.min(1, Math.max(0, -r.top / travel));
    root.style.setProperty('--progress', scroll.t.toFixed(4));
  }
  window.addEventListener('scroll', readScroll, { passive: true });
  window.addEventListener('resize', () => { resize(); readScroll(); });
  readScroll();

  new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(root);

  // =====================================================
  //  Frame loop
  // =====================================================
  const pivot = new THREE.Vector3();
  const clock = new THREE.Clock();

  // Smooth scroll travel: ease-in-out so the move starts and lands softly
  const travelCurve = p => p * p * (3 - 2 * p);

  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    const time = clock.elapsedTime;
    if (!ready || !visible) return;

    const kp = 1 - Math.exp(-dt * EASE_POINTER);
    pointer.x += (pointer.tx - pointer.x) * kp;
    pointer.y += (pointer.ty - pointer.y) * kp;
    scroll.p += (scroll.t - scroll.p) * (1 - Math.exp(-dt * EASE_SCROLL));

    // Slow breathing drift keeps the space alive when nobody moves
    const bx = reduced ? 0 : Math.sin(time * 0.21) * 0.18 + Math.sin(time * 0.07) * 0.12;
    const by = reduced ? 0 : Math.sin(time * 0.17 + 1.3) * 0.14;
    const px = (pointer.x + bx) * amp, py = (pointer.y + by) * amp;
    window.iwcDepthView = { x: px, y: py };   // other layers (the planes) follow this view

    const s = travelCurve(scroll.p);
    const z = -s * DOLLY;
    camera.position.set(px * LOOK.x * (1 - 0.6 * s) + s * DRIFT_X, -py * LOOK.y * (1 - 0.4 * s) - s * 0.08, z);
    pivot.set(s * DRIFT_X * 0.4, -s * 0.25, z - PIVOT);
    camera.lookAt(pivot);
    camera.rotateY(-px * TURN.x);
    camera.rotateX(-py * TURN.y);

    const zoom = ZOOM * (1 + (SCROLL_ZOOM - 1) * s);
    if (next) {
      fade = Math.min(1, fade + dt / FADE);
      // Outgoing room into the target, incoming room on screen, outgoing laid over it
      updateProjection(room, zoom);
      renderer.setRenderTarget(fadeTarget);
      renderer.render(room.scene, camera);
      renderer.setRenderTarget(null);
      updateProjection(next, zoom);
      renderer.render(next.scene, camera);
      fadeQuad.material.opacity = 1 - travelCurve(fade);
      renderer.autoClear = false;
      renderer.render(fadeScene, fadeCamera);
      renderer.autoClear = true;
      if (fade >= 1) { dropRoom(room); room = next; next = null; }
    } else {
      updateProjection(room, zoom);
      renderer.render(room.scene, camera);
    }
  });

  // Once the canvas has faded in over it, the still photo is no longer needed
  renderer.domElement.addEventListener('transitionend', () => { if (poster) poster.hidden = true; }, { once: true });
}

document.querySelectorAll('.iwc-depth').forEach(mountDepthHero);
