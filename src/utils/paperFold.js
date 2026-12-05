// A paper plane folded from one A-series sheet, nose at the top edge:
// 1. top corners to the centre line   2. new edges to the centre again
// 3. wings turned back out            4. folded in half along the centre
// Every fold is a hinge, so the sheet opens again crease by crease and
// anything printed on it follows the paper exactly.
// Sheet units: width 1 (u = -0.5…0.5), length SHEET_L (v = 0 tail … nose).
// Ported from the boutique page in "IWC plane test".

export const SHEET_L = Math.SQRT2;
const THICK = 0.003; // paper thickness
const KEEL = 0.15; // keel depth at the tail
const HALF_UP = 1.46; // each half raised from flat (rad)
const WING_OUT = 1.34; // wings turned back out (rad): slight dihedral
const S22 = Math.sin(Math.PI / 8);
const C22 = Math.cos(Math.PI / 8);
const WING_H = Math.hypot(KEEL, SHEET_L);

// n·x > c is the side that moves. group: 0 corners, 1 edges, 2 wings, 3 centre.
// Lines live in the flat frame left by the folds before them.
const FOLDS = [
  { group: 0, flat: true, n: [-Math.SQRT1_2, Math.SQRT1_2], c: SHEET_L * Math.SQRT1_2, z: THICK * 0.5 },
  { group: 0, flat: true, n: [Math.SQRT1_2, Math.SQRT1_2], c: SHEET_L * Math.SQRT1_2, z: THICK * 0.5 },
  { group: 1, flat: true, n: [-C22, S22], c: SHEET_L * S22, z: THICK * 1.5 },
  { group: 1, flat: true, n: [C22, S22], c: SHEET_L * S22, z: THICK * 1.5 },
  { group: 2, n: [-SHEET_L / WING_H, KEEL / WING_H], c: (KEEL * SHEET_L) / WING_H, z: THICK * 3.5, angle: -WING_OUT },
  { group: 2, n: [SHEET_L / WING_H, KEEL / WING_H], c: (KEEL * SHEET_L) / WING_H, z: THICK * 3.5, angle: -WING_OUT },
  { group: 3, n: [-1, 0], c: 0, z: THICK * 3.5, angle: HALF_UP },
  { group: 3, n: [1, 0], c: 0, z: THICK * 3.5, angle: HALF_UP },
];

// 2D affine maps [a, b, c, d, e, f]: x' = a x + c y + e, y' = b x + d y + f
const aff = (M, p) => [M[0] * p[0] + M[2] * p[1] + M[4], M[1] * p[0] + M[3] * p[1] + M[5]];
const affMul = (A, B) => [
  A[0] * B[0] + A[2] * B[1],
  A[1] * B[0] + A[3] * B[1],
  A[0] * B[2] + A[2] * B[3],
  A[1] * B[2] + A[3] * B[3],
  A[0] * B[4] + A[2] * B[5] + A[4],
  A[1] * B[4] + A[3] * B[5] + A[5],
];
function affInv(M) {
  const det = M[0] * M[3] - M[1] * M[2];
  const a = M[3] / det;
  const b = -M[1] / det;
  const c = -M[2] / det;
  const d = M[0] / det;
  return [a, b, c, d, -(a * M[4] + c * M[5]), -(b * M[4] + d * M[5])];
}
function reflection([x, y], c) {
  return [1 - 2 * x * x, -2 * x * y, -2 * x * y, 1 - 2 * y * y, 2 * c * x, 2 * c * y];
}
function splitPoly(poly, n, c) {
  const a = [];
  const b = [];
  const side = (p) => {
    const d = n[0] * p[0] + n[1] * p[1] - c;
    return Math.abs(d) < 1e-9 ? 0 : d;
  };
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const dp = side(p);
    const dq = side(q);
    if (dp >= 0) a.push(p);
    if (dp <= 0) b.push(p);
    if (dp * dq < 0) {
      const t = dp / (dp - dq);
      const x = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      a.push(x);
      b.push(x);
    }
  }
  return [a, b];
}
const polyArea = (P) =>
  P.reduce((s, p, i) => {
    const q = P[(i + 1) % P.length];
    return s + p[0] * q[1] - q[0] * p[1];
  }, 0) / 2;

// Cut the flat sheet along every crease; each facet remembers the folds that move it.
export function foldSheet() {
  let facets = [{ poly: [[-0.5, 0], [0.5, 0], [0.5, SHEET_L], [-0.5, SHEET_L]], M: [1, 0, 0, 1, 0, 0], z: 0, steps: [], lift: {} }];
  FOLDS.forEach((f, i) => {
    const next = [];
    for (const fc of facets) {
      const inv = affInv(fc.M);
      const [mov, stay] = splitPoly(
        fc.poly.map((p) => aff(fc.M, p)),
        f.n,
        f.c,
      );
      for (const [part, moving] of [
        [mov, true],
        [stay, false],
      ]) {
        if (part.length < 3 || Math.abs(polyArea(part)) < 1e-7) continue;
        const g = { poly: part.map((p) => aff(inv, p)), M: fc.M, z: fc.z, steps: fc.steps, lift: fc.lift };
        if (moving) {
          g.steps = fc.steps.concat(i);
          if (f.flat) {
            g.M = affMul(reflection(f.n, f.c), fc.M);
            g.z = 2 * f.z - fc.z;
            g.lift = { ...g.lift, [i]: [fc.z, g.z] }; // layer height before → after this fold
          }
        }
        next.push(g);
      }
    }
    facets = next;
  });

  // Inner facet edges are the creases, drawn on the paper itself.
  const seen = new Set();
  const creases = [];
  const border = (p, q) =>
    (Math.abs(p[0]) > 0.4999 && Math.abs(q[0]) > 0.4999 && p[0] * q[0] > 0) ||
    (p[1] < 1e-6 && q[1] < 1e-6) ||
    (p[1] > SHEET_L - 1e-6 && q[1] > SHEET_L - 1e-6);
  for (const fc of facets) {
    fc.poly.forEach((p, i) => {
      const q = fc.poly[(i + 1) % fc.poly.length];
      if (border(p, q) || Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-4) return;
      const key = [p, q]
        .map((v) => v.map((x) => x.toFixed(4)).join())
        .sort()
        .join('|');
      if (seen.has(key)) return;
      seen.add(key);
      creases.push([p, q]);
    });
  }
  return { facets, creases };
}

// Hinge rotation about a fold line at height h: X' = R X + t
function hinge(f, ang, h) {
  const x = f.n[1];
  const y = -f.n[0];
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const C = 1 - c;
  const R = [c + x * x * C, x * y * C, y * s, y * x * C, c + y * y * C, -x * s, -y * s, x * s, c];
  const P = [f.n[0] * f.c, f.n[1] * f.c, h];
  return [
    R,
    [
      P[0] - (R[0] * P[0] + R[1] * P[1] + R[2] * P[2]),
      P[1] - (R[3] * P[0] + R[4] * P[1] + R[5] * P[2]),
      P[2] - (R[6] * P[0] + R[7] * P[1] + R[8] * P[2]),
    ],
  ];
}

// prog[group]: 1 = folded, 0 = open.
export function facetTransforms(sheet, prog) {
  return sheet.facets.map((fc) => {
    let R = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    let t = [0, 0, 0];
    for (const i of fc.steps) {
      const f = FOLDS[i];
      const ang = (f.flat ? Math.PI : f.angle) * prog[f.group];
      if (!ang) continue;
      // Each layer hinges on its own crease, so joined paper never splits apart;
      // a flat fold then lifts its flap onto the stack straight off the sheet.
      const h = f.flat ? fc.lift[i][0] : fc.z;
      const [Ri, ti] = hinge(f, ang, h);
      if (f.flat) ti[2] += ((fc.lift[i][1] - h) * (1 - Math.cos(ang))) / 2;
      const Rn = new Array(9);
      for (let r = 0; r < 3; r++)
        for (let k = 0; k < 3; k++) Rn[r * 3 + k] = Ri[r * 3] * R[k] + Ri[r * 3 + 1] * R[3 + k] + Ri[r * 3 + 2] * R[6 + k];
      t = [
        Ri[0] * t[0] + Ri[1] * t[1] + Ri[2] * t[2] + ti[0],
        Ri[3] * t[0] + Ri[4] * t[1] + Ri[5] * t[2] + ti[1],
        Ri[6] * t[0] + Ri[7] * t[1] + Ri[8] * t[2] + ti[2],
      ];
      R = Rn;
    }
    return { R, t };
  });
}

// Opening timeline: one eased sweep shared out between the folds, so each
// hands its speed to the next: wings open first as the halves flatten, then
// the second folds, then the corners. A crease never lies perfectly flat again.
const REST = 0.03;
const smooth = (x) => {
  x = Math.min(1, Math.max(0, x));
  return x * x * (3 - 2 * x);
};
export function foldProgress(open) {
  const u = smooth(open);
  const span = (a, b) => Math.min(1, Math.max(0, (u - a) / (b - a)));
  return [1 - (1 - REST) * span(0.66, 1), 1 - span(0.36, 0.66), 1 - span(0, 0.3), 1 - (1 - REST) * span(0.02, 0.36)];
}

// Off-white paper with fibres, as a repeating tile.
let paperTile = null;
export function paperFill(ctx, w, h) {
  if (!paperTile) {
    paperTile = document.createElement('canvas');
    paperTile.width = paperTile.height = 256;
    const t = paperTile.getContext('2d');
    t.fillStyle = 'rgb(248,246,240)';
    t.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      const a = (5 + Math.random() * 9) / 255;
      t.fillStyle = Math.random() < 0.55 ? `rgba(255,255,255,${a})` : `rgba(150,150,150,${a})`;
      t.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random(), 1);
    }
    t.strokeStyle = 'rgba(180,176,166,0.09)';
    t.lineWidth = 1;
    for (let i = 0; i < 46; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const a = Math.random() * Math.PI * 2;
      const l = 4 + Math.random() * 10;
      t.beginPath();
      t.moveTo(x, y);
      t.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      t.stroke();
    }
  }
  ctx.fillStyle = ctx.createPattern(paperTile, 'repeat');
  ctx.fillRect(0, 0, w, h);
}

// Thin crease lines with a soft shadow and a lit edge, on either face of the sheet.
// Canvas x runs with u on the inside face and against it on the outside.
// `lit` is the strength of each crease's bright edge; keep it low on dark paper.
export function drawCreases(ctx, sheet, S, inside, lit = 0.32) {
  const k = S / 1024;
  const P = ([u, v]) => [(inside ? u + 0.5 : 0.5 - u) * S, (SHEET_L - v) * S];
  ctx.save();
  ctx.lineCap = 'round';
  for (const [a, b] of sheet.creases) {
    const [x0, y0] = P(a);
    const [x1, y1] = P(b);
    const l = Math.hypot(x1 - x0, y1 - y0);
    const ox = (-(y1 - y0) / l) * 1.3 * k;
    const oy = ((x1 - x0) / l) * 1.3 * k;
    ctx.shadowColor = 'rgba(0,0,0,0.22)';
    ctx.shadowBlur = 7 * k;
    ctx.strokeStyle = 'rgba(40,38,34,0.17)';
    ctx.lineWidth = 1.2 * k;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = `rgba(255,255,255,${lit})`;
    ctx.lineWidth = k;
    ctx.beginPath();
    ctx.moveTo(x0 + ox, y0 + oy);
    ctx.lineTo(x1 + ox, y1 + oy);
    ctx.stroke();
  }
  ctx.restore();
}
