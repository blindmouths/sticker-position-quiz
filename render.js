// 3D Canvas Rendering + Mirror Block 3D Cuboids + Clipped Glass Mirror Reflections + Trackball + Tap Hit Testing
const canvas = document.getElementById('cubeCanvas');
const ctx = canvas.getContext('2d');

const BASE_VERTS = [
  [-1, -1,  1], [ 1, -1,  1], [ 1,  1,  1], [-1,  1,  1],
  [-1, -1, -1], [ 1, -1, -1], [ 1,  1, -1], [-1,  1, -1]
];
const EDGES = [
  [0,1],[1,2],[2,3],[3,0],
  [4,5],[5,6],[6,7],[7,4],
  [0,4],[1,5],[2,6],[3,7]
];

let viewMatrix = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1]
];

function multiplyMat3(A, B) {
  const out = [[0,0,0],[0,0,0],[0,0,0]];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      out[r][c] = A[r][0]*B[0][c] + A[r][1]*B[1][c] + A[r][2]*B[2][c];
    }
  }
  return out;
}

function makeRotX(a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [[1, 0, 0], [0, c, -s], [0, s, c]];
}
function makeRotY(a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [[c, 0, s], [0, 1, 0], [-s, 0, c]];
}
function makeRotZ(a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [[c, -s, 0], [s, c, 0], [0, 0, 1]];
}

function syncViewMatrixFromEuler() {
  viewMatrix = multiplyMat3(makeRotZ(rotZ), multiplyMat3(makeRotY(rotY), makeRotX(rotX)));
}

function applyScreenRotation(dRotX, dRotY, dRotZ) {
  if (dRotX !== 0) viewMatrix = multiplyMat3(makeRotX(dRotX), viewMatrix);
  if (dRotY !== 0) viewMatrix = multiplyMat3(makeRotY(dRotY), viewMatrix);
  if (dRotZ !== 0) viewMatrix = multiplyMat3(makeRotZ(dRotZ), viewMatrix);
}

function transformPoint([x, y, z]) {
  let bx = x, by = y, bz = z;
  if (window.fixedBasis) {
    const { R, U, F } = window.fixedBasis;
    bx = x * R[0] + y * R[1] + z * R[2];
    by = x * U[0] + y * U[1] + z * U[2];
    bz = x * F[0] + y * F[1] + z * F[2];
  }
  return [
    viewMatrix[0][0]*bx + viewMatrix[0][1]*by + viewMatrix[0][2]*bz,
    viewMatrix[1][0]*bx + viewMatrix[1][1]*by + viewMatrix[1][2]*bz,
    viewMatrix[2][0]*bx + viewMatrix[2][1]*by + viewMatrix[2][2]*bz
  ];
}

function getMirrorParams() {
  const scaleEl = document.getElementById('mirror-size-slider');
  const distEl = document.getElementById('mirror-dist-slider');
  return {
    scale: scaleEl ? parseFloat(scaleEl.value) : 1.05,
    dist: distEl ? parseFloat(distEl.value) : 2.65
  };
}

function project([x, y, z], useMirrorFov = false) {
  const fov = useMirrorFov ? 395 / (6.6 - z) : 430 / (5.5 - z);
  return { x: canvas.width / 2 + x * fov, y: canvas.height / 2 - y * fov, z };
}

function rotatePointByAngleCWOnFace(p, face, angleRad) {
  const { normal: n, u, v } = face;
  const dn = p[0] * n[0] + p[1] * n[1] + p[2] * n[2];
  const du = p[0] * u[0] + p[1] * u[1] + p[2] * u[2];
  const dv = p[0] * v[0] + p[1] * v[1] + p[2] * v[2];
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  const newU = du * c + dv * s;
  const newV = -du * s + dv * c;
  return [
    dn * n[0] + newU * u[0] + newV * v[0],
    dn * n[1] + newU * u[1] + newV * v[1],
    dn * n[2] + newU * u[2] + newV * v[2]
  ];
}

function isStickerOnAnimLayer(s, anim) {
  if (!anim) return false;
  const face = FACES[s.faceIdx];
  const turnFace = FACES[anim.faceIdx];
  const step = 2 / 3;
  const cx = face.normal[0] + s.col * step * face.u[0] + s.row * step * face.v[0];
  const cy = face.normal[1] + s.col * step * face.u[1] + s.row * step * face.v[1];
  const cz = face.normal[2] + s.col * step * face.u[2] + s.row * step * face.v[2];
  const dot = cx * turnFace.normal[0] + cy * turnFace.normal[1] + cz * turnFace.normal[2];
  return dot > 0.5;
}

function getStickerQuad3D(s, pad = 0.055) {
  const face = FACES[s.faceIdx];
  const step = 2 / 3;
  const u0 = s.col * step - step / 2 + pad;
  const u1 = s.col * step + step / 2 - pad;
  const v0 = s.row * step - step / 2 + pad;
  const v1 = s.row * step + step / 2 - pad;

  const raw = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([cu, cv]) => [
    face.normal[0] + cu * face.u[0] + cv * face.v[0],
    face.normal[1] + cu * face.u[1] + cv * face.v[1],
    face.normal[2] + cu * face.u[2] + cv * face.v[2]
  ]);

  const anim = window.activeTurnAnim;
  if (anim && isStickerOnAnimLayer(s, anim)) {
    const turnFace = FACES[anim.faceIdx];
    return raw.map(pt => rotatePointByAngleCWOnFace(pt, turnFace, anim.angleCW));
  }
  return raw;
}

function getMirroredQuad3D(s, pad = 0.04) {
  const { scale, dist } = getMirrorParams();
  const face = FACES[s.faceIdx];
  const n = face.normal;
  const step = 2 / 3;
  const u0 = s.col * step - step / 2 + pad;
  const u1 = s.col * step + step / 2 - pad;
  const v0 = s.row * step - step / 2 + pad;
  const v1 = s.row * step + step / 2 - pad;

  const raw = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([cu, cv]) => [
    n[0] + cu * face.u[0] + cv * face.v[0],
    n[1] + cu * face.u[1] + cv * face.v[1],
    n[2] + cu * face.u[2] + cv * face.v[2]
  ]);
  const center = [n[0] * dist, n[1] * dist, n[2] * dist];

  return raw.map(p => {
    const rel = [p[0] - n[0], p[1] - n[1], p[2] - n[2]];
    return [
      center[0] + rel[0] * scale,
      center[1] + rel[1] * scale,
      center[2] + rel[2] * scale
    ];
  });
}

// ============================================================================
// 3D Mirror Block Cuboid Geometry & Metallic / Rubik's Shading
// ============================================================================
function checkRenderMirrorBlockActive() {
  const val = document.getElementById('cube-style')?.value || 'stickers';
  return val === 'mirror_block' || val.startsWith('mirror_block_');
}

const MIRROR_BLOCK_MATERIALS = {
  silver: { rgb: [212, 220, 232], metallic: true },
  gold:   { rgb: [232, 186, 62],  metallic: true },
  purple: { rgb: [168, 85, 247],  metallic: true },
  green:  { rgb: [34, 197, 94],   metallic: true },
  pink:   { rgb: [244, 114, 182], metallic: true },
  blue:   { rgb: [59, 130, 246],  metallic: true },
  red:    { rgb: [239, 68, 68],   metallic: true },
  black:  { rgb: [52, 56, 66],    metallic: true }
};

const PHYSICAL_CUBIES = (() => {
  const map = new Map();
  for (let idx = 0; idx < 54; idx++) {
    const s = STICKERS[idx];
    const key = `${s.pos[0]}_${s.pos[1]}_${s.pos[2]}`;
    if (!map.has(key)) map.set(key, { pos: [...s.pos], slotsByFace: {} });
    map.get(key).slotsByFace[s.faceIdx] = idx;
  }
  return [...map.values()];
})();

const CUBOID_FACES_DEF = [
  { fIdx: 0, normal: [ 1,  0,  0], verts: (x0,x1,y0,y1,z0,z1) => [[x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1]] },
  { fIdx: 1, normal: [-1,  0,  0], verts: (x0,x1,y0,y1,z0,z1) => [[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0]] },
  { fIdx: 2, normal: [ 0,  1,  0], verts: (x0,x1,y0,y1,z0,z1) => [[x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0]] },
  { fIdx: 3, normal: [ 0, -1,  0], verts: (x0,x1,y0,y1,z0,z1) => [[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1]] },
  { fIdx: 4, normal: [ 0,  0,  1], verts: (x0,x1,y0,y1,z0,z1) => [[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]] },
  { fIdx: 5, normal: [ 0,  0, -1], verts: (x0,x1,y0,y1,z0,z1) => [[x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0]] }
];

function getMirrorBlockBoundsForCubie(cubie) {
  const dists = typeof getMirrorBlockDists === 'function'
    ? getMirrorBlockDists()
    : { 2: 0.62, 3: 0.76, 5: 0.90, 7: 1.04, 11: 1.18, 13: 1.32 };

  const coreHalf = 0.31;
  const gap = 0.014;
  const axisPairs = [
    { posFace: 0, negFace: 1, coord: cubie.pos[0] },
    { posFace: 2, negFace: 3, coord: cubie.pos[1] },
    { posFace: 4, negFace: 5, coord: cubie.pos[2] }
  ];

  const bounds = [];
  for (const { posFace, negFace, coord } of axisPairs) {
    if (coord === 0) {
      bounds.push([-coreHalf + gap, coreHalf - gap]);
    } else if (coord === 1) {
      const slotIdx = cubie.slotsByFace[posFace];
      const homeFace = slotIdx !== undefined ? currentColors[slotIdx] : posFace;
      const outer = dists[FACES[homeFace].prime] || 1.0;
      bounds.push([coreHalf + gap, outer - gap]);
    } else {
      const slotIdx = cubie.slotsByFace[negFace];
      const homeFace = slotIdx !== undefined ? currentColors[slotIdx] : negFace;
      const outer = dists[FACES[homeFace].prime] || 1.0;
      bounds.push([-outer + gap, -coreHalf - gap]);
    }
  }
  return bounds;
}

function shadeMirrorBlockRgb(baseRgb, worldNormal, isMetallic, isInnerWall, alpha = 1.0) {
  const lx = -0.45, ly = 0.68, lz = 0.58;
  const dot = worldNormal[0] * lx + worldNormal[1] * ly + worldNormal[2] * lz;
  let shade = 0.68 + 0.34 * Math.max(-0.5, dot);
  if (isInnerWall) shade *= 0.62;
  let spec = 0;
  if (isMetallic && !isInnerWall && dot > 0.35) {
    spec = Math.pow((dot - 0.35) / 0.65, 2.2) * 58;
  }
  const r = Math.min(255, Math.max(0, Math.round(baseRgb[0] * shade + spec)));
  const g = Math.min(255, Math.max(0, Math.round(baseRgb[1] * shade + spec)));
  const b = Math.min(255, Math.max(0, Math.round(baseRgb[2] * shade + spec)));
  return alpha < 1 ? `rgba(${r}, ${g}, ${b}, ${alpha})` : `rgb(${r}, ${g}, ${b})`;
}

function buildMirrorBlockRenderQuads() {
  const finish = document.getElementById('mb-finish')?.value || 'silver';
  const isRubiks = finish === 'rubiks';
  const mat = MIRROR_BLOCK_MATERIALS[finish] || MIRROR_BLOCK_MATERIALS.silver;
  const anim = window.activeTurnAnim;
  const turnFace = anim ? FACES[anim.faceIdx] : null;
  const origin3D = transformPoint([0, 0, 0]);

  const quads = [];
  for (const cubie of PHYSICAL_CUBIES) {
    const [[x0, x1], [y0, y1], [z0, z1]] = getMirrorBlockBoundsForCubie(cubie);
    const onAnimLayer = turnFace && (
      cubie.pos[0] * turnFace.normal[0] +
      cubie.pos[1] * turnFace.normal[1] +
      cubie.pos[2] * turnFace.normal[2]
    ) > 0.5;

    for (const cf of CUBOID_FACES_DEF) {
      let rawVerts = cf.verts(x0, x1, y0, y1, z0, z1);
      let rawNormal = cf.normal;
      if (onAnimLayer) {
        rawVerts = rawVerts.map(pt => rotatePointByAngleCWOnFace(pt, turnFace, anim.angleCW));
        rawNormal = rotatePointByAngleCWOnFace(rawNormal, turnFace, anim.angleCW);
      }

      const n3D = transformPoint(rawNormal);
      const nz = n3D[2] - origin3D[2];
      if (nz <= 0) continue;

      const q3D = rawVerts.map(transformPoint);
      const avgZ = q3D.reduce((s, p) => s + p[2], 0) / 4;
      const slotIdx = cubie.slotsByFace[cf.fIdx];
      const isInnerWall = slotIdx === undefined;

      let baseRgb = mat.rgb;
      if (isRubiks) {
        if (!isInnerWall) {
          const cFace = FACES[currentColors[slotIdx]];
          baseRgb = cFace.rgb.split(',').map(v => parseInt(v.trim(), 10));
        } else {
          baseRgb = [36, 38, 44];
        }
      }

      const worldNorm = [n3D[0] - origin3D[0], n3D[1] - origin3D[1], nz];
      const fillStyle = shadeMirrorBlockRgb(baseRgb, worldNorm, mat.metallic && !isRubiks, isInnerWall, 1.0);

      quads.push({
        q3D,
        avgZ,
        slotIdx: isInnerWall ? -1 : slotIdx,
        isInnerWall,
        fillStyle
      });
    }
  }

  quads.sort((a, b) => a.avgZ - b.avgZ);
  return quads;
}

// Compute the 4 screen-space corners of the framed mirror plate for `faceIdx`
function getMirrorPlateCorners2D(faceIdx, expandFactor = 1.02) {
  const { scale, dist } = getMirrorParams();
  const face = FACES[faceIdx];
  const n = face.normal;
  const s = scale * expandFactor;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([cu, cv]) => {
    const p = [
      n[0] * dist + cu * face.u[0] * s + cv * face.v[0] * s,
      n[1] * dist + cu * face.u[1] * s + cv * face.v[1] * s,
      n[2] * dist + cu * face.u[2] * s + cv * face.v[2] * s
    ];
    return project(transformPoint(p), true);
  });
}

// Build true 3D reflected Mirror Block cuboids scaled to sit comfortably inside the mirror frame
function buildReflectedMirrorBlockQuadsForFace(mirrorFaceIdx) {
  const finish = document.getElementById('mb-finish')?.value || 'silver';
  const isRubiks = finish === 'rubiks';
  const mat = MIRROR_BLOCK_MATERIALS[finish] || MIRROR_BLOCK_MATERIALS.silver;
  const { scale, dist } = getMirrorParams();
  const face = FACES[mirrorFaceIdx];
  const n = face.normal;
  const origin3D = transformPoint([0, 0, 0]);
  const mirrorCenter = [n[0] * dist, n[1] * dist, n[2] * dist];

  // Fit max possible lateral block extent (~1.32) cleanly inside the mirror glass frame (1.28 * scale)
  const lateralFit = 0.88 * scale;
  const depthFit = 0.72 * scale;

  function reflectPointIntoMirror(p) {
    const heightAboveBase = (p[0] * n[0] + p[1] * n[1] + p[2] * n[2]) - 1.0;
    const baseOnFace = [p[0] - heightAboveBase * n[0], p[1] - heightAboveBase * n[1], p[2] - heightAboveBase * n[2]];
    const rel = [baseOnFace[0] - n[0], baseOnFace[1] - n[1], baseOnFace[2] - n[2]];
    const reflHeight = -heightAboveBase * depthFit;
    return [
      mirrorCenter[0] + rel[0] * lateralFit + n[0] * reflHeight,
      mirrorCenter[1] + rel[1] * lateralFit + n[1] * reflHeight,
      mirrorCenter[2] + rel[2] * lateralFit + n[2] * reflHeight
    ];
  }

  function reflectNormalIntoMirror(norm) {
    const dotN = norm[0] * n[0] + norm[1] * n[1] + norm[2] * n[2];
    return [
      norm[0] - 2 * dotN * n[0],
      norm[1] - 2 * dotN * n[1],
      norm[2] - 2 * dotN * n[2]
    ];
  }

  const quads = [];
  for (const cubie of PHYSICAL_CUBIES) {
    const onBackLayer = (
      cubie.pos[0] * n[0] +
      cubie.pos[1] * n[1] +
      cubie.pos[2] * n[2]
    ) > 0.5;
    if (!onBackLayer) continue;

    const [[x0, x1], [y0, y1], [z0, z1]] = getMirrorBlockBoundsForCubie(cubie);

    for (const cf of CUBOID_FACES_DEF) {
      const faceDotMirror = cf.normal[0] * n[0] + cf.normal[1] * n[1] + cf.normal[2] * n[2];
      if (faceDotMirror < -0.5) continue;

      const reflNorm = reflectNormalIntoMirror(cf.normal);
      const n3D = transformPoint(reflNorm);
      const nz = n3D[2] - origin3D[2];
      if (nz <= 0) continue;

      const rawVerts = cf.verts(x0, x1, y0, y1, z0, z1).map(reflectPointIntoMirror);
      const q3D = rawVerts.map(transformPoint);
      const avgZ = q3D.reduce((s, p) => s + p[2], 0) / 4;

      const slotIdx = cubie.slotsByFace[cf.fIdx];
      const isInnerWall = slotIdx === undefined;
      const isMainBackFace = faceDotMirror > 0.5;

      let baseRgb = mat.rgb;
      if (isRubiks) {
        if (!isInnerWall) {
          const cFace = FACES[currentColors[slotIdx]];
          baseRgb = cFace.rgb.split(',').map(v => parseInt(v.trim(), 10));
        } else {
          baseRgb = [36, 38, 44];
        }
      }

      const worldNorm = [n3D[0] - origin3D[0], n3D[1] - origin3D[1], nz];
      const fillStyle = shadeMirrorBlockRgb(baseRgb, worldNorm, mat.metallic && !isRubiks, isInnerWall, 0.56);

      quads.push({
        q3D,
        avgZ,
        slotIdx: isMainBackFace && !isInnerWall ? slotIdx : -1,
        isInnerWall,
        fillStyle
      });
    }
  }

  quads.sort((a, b) => a.avgZ - b.avgZ);
  return quads;
}

function drawStickerHighlight(q2D, isMirror = false, color = '#ffffff', badgeText = '') {
  ctx.lineWidth = isMirror ? 3.5 : 4;
  ctx.strokeStyle = '#18181b';
  ctx.stroke();
  ctx.lineWidth = isMirror ? 1.8 : 2;
  ctx.strokeStyle = color;
  ctx.stroke();

  const cx = q2D.reduce((sum, p) => sum + p.x, 0) / 4;
  const cy = q2D.reduce((sum, p) => sum + p.y, 0) / 4;
  const r = badgeText ? (isMirror ? 8.5 : 10.5) : (isMirror ? 6.5 : 7.5);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(24, 24, 27, 0.92)';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = color;
  ctx.stroke();

  if (badgeText) {
    ctx.fillStyle = color;
    ctx.font = `bold ${isMirror ? 9.5 : 11.5}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, cx, cy + 0.5);
  }
}

let cachedSolvedMarkerSet = null;

const TRACE_ORDER_PALETTE = [
  '#ffffff', // #1 Crisp White
  '#38bdf8', // #2 Sky Cyan
  '#fbbf24', // #3 Warm Gold
  '#f472b6', // #4 Bright Pink
  '#a78bfa', // #5 Soft Violet
  '#fb923c', // #6 Vivid Orange
  '#2dd4bf', // #7 Teal Mint
  '#f87171', // #8 Coral Red
  '#60a5fa', // #9 Cobalt Blue
  '#facc15', // #10 Lemon Yellow
  '#e879f9', // #11 Magenta
  '#94a3b8'  // #12 Silver Slate
];

function getTraceSlotVisual(itemIdx, isReview) {
  const meta = traceState.stickerMeta && traceState.stickerMeta[itemIdx];
  if (!meta) {
    return { badge: '', color: isReview ? '#38bdf8' : '#ffffff' };
  }
  const badge = meta.typeTotal > 1 ? String(meta.typeOrder) : '';
  const color = meta.typeTotal > 1
    ? TRACE_ORDER_PALETTE[(meta.typeOrder - 1) % TRACE_ORDER_PALETTE.length]
    : (isReview ? '#38bdf8' : '#ffffff');
  return { badge, color };
}

function getStickerHighlightInfo(slotIdx) {
  if (slotIdx < 0) return { highlighted: false, badge: '', color: '#ffffff' };

  if (typeof isTurningMode === 'function' && isTurningMode()) {
    if (cachedSolvedMarkerSet && cachedSolvedMarkerSet.has(slotIdx)) {
      return { highlighted: true, badge: '✓', color: '#22c55e' };
    }
    return { highlighted: false, badge: '', color: '#ffffff' };
  }

  if (typeof isTraceMode === 'function' && isTraceMode() && traceState.active) {
    const { showHighlight } = getTraceCueModes();
    if (traceState.reviewing) {
      if (!showHighlight) return { highlighted: false, badge: '', color: '#ffffff' };
      const stepIdx = window.activeTurnAnim ? window.activeTurnAnim.sourceStep : traceState.viewStep;
      const stepSlots = traceState.stepPositions[stepIdx] || [];
      const posIdx = stepSlots.indexOf(slotIdx);
      if (posIdx === -1) return { highlighted: false, badge: '', color: '#ffffff' };
      const vis = getTraceSlotVisual(posIdx, true);
      return { highlighted: true, badge: vis.badge, color: vis.color };
    }

    if (Array.isArray(foundSlotsThisTurn) && foundSlotsThisTurn.includes(slotIdx)) {
      return { highlighted: true, badge: '✓', color: '#22c55e' };
    }
    if (showHighlight) {
      const startSlots = traceState.stepPositions[0] || [];
      const posIdx = startSlots.indexOf(slotIdx);
      if (posIdx !== -1) {
        const vis = getTraceSlotVisual(posIdx, false);
        return { highlighted: true, badge: vis.badge, color: vis.color };
      }
    }
    return { highlighted: false, badge: '', color: '#ffffff' };
  }

  if (typeof isFindOnCubeMode === 'function' && isFindOnCubeMode()) {
    const found = Array.isArray(foundSlotsThisTurn) && foundSlotsThisTurn.includes(slotIdx);
    return { highlighted: found, badge: found ? '✓' : '', color: '#22c55e' };
  }

  const active = turnLocked
    ? targetSlotIndices.includes(slotIdx)
    : requiredAnswers.some(ans => ans.slotIdx === slotIdx);
  return { highlighted: active, badge: '', color: '#ffffff' };
}

function pointInQuad(px, py, quad) {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = quad[i];
    const b = quad[(i + 1) % 4];
    const cross = (b.x - a.x) * (py - a.y) - (b.y - a.y) * (px - a.x);
    if (Math.abs(cross) < 1e-6) continue;
    const s = cross > 0 ? 1 : -1;
    if (sign === 0) sign = s;
    else if (sign !== s) return false;
  }
  return sign !== 0;
}

function hitTestStickerAtCanvasPos(cx, cy) {
  const display = document.getElementById('display-mode').value;
  const isFullCube = display === 'full_solved' || display === 'full_scrambled';
  const mirrorVal = document.getElementById('mirror-mode')?.value || 'none';
  const useMirrors = isFullCube && (mirrorVal === 'mirrors' || mirrorVal === 'mirrors_colors');
  const useMirrorBlocks = isFullCube && checkRenderMirrorBlockActive();
  const origin3D = transformPoint([0, 0, 0]);

  const faceFacing = FACES.map(f => {
    const n3D = transformPoint(f.normal);
    return (n3D[2] - origin3D[2]) > 0;
  });

  const hits = [];

  if (useMirrorBlocks) {
    const mbQuads = buildMirrorBlockRenderQuads();
    for (const mq of mbQuads) {
      if (mq.slotIdx < 0 || STICKERS[mq.slotIdx].type === 'center') continue;
      const q2D = mq.q3D.map(v => project(v, useMirrors));
      if (pointInQuad(cx, cy, q2D)) {
        hits.push({ idx: mq.slotIdx, avgZ: mq.avgZ + 10 });
      }
    }
  } else {
    for (let idx = 0; idx < 54; idx++) {
      const s = STICKERS[idx];
      if (s.type === 'center') continue;

      if (faceFacing[s.faceIdx]) {
        const q3D = getStickerQuad3D(s, 0.01).map(transformPoint);
        const avgZ = q3D.reduce((sum, p) => sum + p[2], 0) / 4;
        const q2D = q3D.map(v => project(v, useMirrors));
        if (pointInQuad(cx, cy, q2D)) {
          hits.push({ idx, avgZ: avgZ + 10 });
        }
      }
    }
  }

  if (useMirrors) {
    if (useMirrorBlocks && mirrorVal === 'mirrors') {
      for (let f = 0; f < 6; f++) {
        if (faceFacing[f]) continue;
        const plate2D = getMirrorPlateCorners2D(f, 1.32);
        if (!pointInQuad(cx, cy, plate2D)) continue;
        const reflQuads = buildReflectedMirrorBlockQuadsForFace(f);
        for (const rq of reflQuads) {
          if (rq.slotIdx < 0 || STICKERS[rq.slotIdx].type === 'center') continue;
          const q2D = rq.q3D.map(v => project(v, true));
          if (pointInQuad(cx, cy, q2D)) {
            hits.push({ idx: rq.slotIdx, avgZ: rq.avgZ });
          }
        }
      }
    } else {
      for (let idx = 0; idx < 54; idx++) {
        const s = STICKERS[idx];
        if (s.type === 'center' || faceFacing[s.faceIdx]) continue;
        const mq3D = getMirroredQuad3D(s, 0.01).map(transformPoint);
        const avgZ = mq3D.reduce((sum, p) => sum + p[2], 0) / 4;
        const mq2D = mq3D.map(v => project(v, true));
        if (pointInQuad(cx, cy, mq2D)) {
          hits.push({ idx, avgZ });
        }
      }
    }
  }

  if (hits.length === 0) return -1;
  hits.sort((a, b) => b.avgZ - a.avgZ);
  return hits[0].idx;
}

let wrongTapSlotIdx = -1;
let wrongTapTimer = null;

function flashWrongTapOnCube(slotIdx) {
  wrongTapSlotIdx = slotIdx;
  if (wrongTapTimer) clearTimeout(wrongTapTimer);
  draw();
  wrongTapTimer = setTimeout(() => {
    wrongTapSlotIdx = -1;
    draw();
  }, 550);
}

let isDragging = false;
let dragMoved = false;
let dragZMode = false;

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  cachedSolvedMarkerSet = (typeof isTurningMode === 'function' && isTurningMode() && !window.activeTurnAnim && typeof getSolvedCrossAndF2LSlots === 'function')
    ? getSolvedCrossAndF2LSlots()
    : null;

  const display = document.getElementById('display-mode').value;
  const isFullCube = display === 'full_solved' || display === 'full_scrambled';
  const styleVal = document.getElementById('cube-style')?.value || 'stickers';
  const isStickerless = isFullCube && styleVal === 'stickerless';
  const useMirrorBlocks = isFullCube && checkRenderMirrorBlockActive();
  const mirrorVal = document.getElementById('mirror-mode')?.value || 'none';
  const useMirrors = isFullCube && (mirrorVal === 'mirrors' || mirrorVal === 'mirrors_colors');
  const anim = window.activeTurnAnim;

  const tVerts = BASE_VERTS.map(transformPoint);
  const pVerts = tVerts.map(v => project(v, useMirrors));
  const origin3D = transformPoint([0, 0, 0]);

  const faceFacing = FACES.map(f => {
    const n3D = transformPoint(f.normal);
    return (n3D[2] - origin3D[2]) > 0;
  });

  if (useMirrors) {
    const isMbRefl = useMirrorBlocks && mirrorVal === 'mirrors';
    const plateExpand = isMbRefl ? 1.32 : 1.02;

    for (let f = 0; f < 6; f++) {
      if (faceFacing[f]) continue;
      const plateCorners = getMirrorPlateCorners2D(f, plateExpand);

      ctx.beginPath();
      ctx.moveTo(plateCorners[0].x, plateCorners[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(plateCorners[i].x, plateCorners[i].y);
      ctx.closePath();
      ctx.fillStyle = isMbRefl ? 'rgba(186, 230, 253, 0.055)' : 'rgba(255, 255, 255, 0.045)';
      ctx.fill();

      if (isMbRefl) {
        // Clip the 3D reflection strictly inside the mirror frame so it reads as a true mirror surface
        ctx.save();
        ctx.clip();

        const reflQuads = buildReflectedMirrorBlockQuadsForFace(f);
        for (const rq of reflQuads) {
          const q2D = rq.q3D.map(v => project(v, true));
          const hl = getStickerHighlightInfo(rq.slotIdx);
          const isWrong = rq.slotIdx !== -1 && rq.slotIdx === wrongTapSlotIdx;

          ctx.beginPath();
          ctx.moveTo(q2D[0].x, q2D[0].y);
          for (let i = 1; i < 4; i++) ctx.lineTo(q2D[i].x, q2D[i].y);
          ctx.closePath();

          ctx.fillStyle = rq.fillStyle;
          ctx.fill();

          if (isWrong) {
            drawStickerHighlight(q2D, true, '#ef4444');
          } else if (hl.highlighted) {
            drawStickerHighlight(q2D, true, hl.color, hl.badge);
          } else {
            ctx.lineWidth = rq.isInnerWall ? 0.7 : 1.0;
            ctx.strokeStyle = 'rgba(9, 9, 11, 0.58)';
            ctx.stroke();
          }
        }

        // Subtle diagonal glass reflection sheen across the mirror surface
        ctx.beginPath();
        ctx.moveTo(plateCorners[0].x, plateCorners[0].y);
        ctx.lineTo(plateCorners[1].x, plateCorners[1].y);
        ctx.lineTo(plateCorners[3].x, plateCorners[3].y);
        ctx.closePath();
        ctx.fillStyle = 'rgba(224, 242, 254, 0.035)';
        ctx.fill();

        ctx.restore();

        // Crisp double-bevel mirror frame border on top of clipped content
        ctx.beginPath();
        ctx.moveTo(plateCorners[0].x, plateCorners[0].y);
        for (let i = 1; i < 4; i++) ctx.lineTo(plateCorners[i].x, plateCorners[i].y);
        ctx.closePath();
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.45)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(161, 161, 170, 0.32)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        for (let idx = 0; idx < 54; idx++) {
          const s = STICKERS[idx];
          if (s.faceIdx !== f) continue;

          const mirrorPad = isStickerless ? 0.008 : 0.04;
          const mq2D = getMirroredQuad3D(s, mirrorPad).map(transformPoint).map(v => project(v, true));
          const cFace = FACES[currentColors[idx]];
          const hl = getStickerHighlightInfo(idx);
          const isWrong = idx === wrongTapSlotIdx;

          ctx.beginPath();
          ctx.moveTo(mq2D[0].x, mq2D[0].y);
          for (let i = 1; i < 4; i++) ctx.lineTo(mq2D[i].x, mq2D[i].y);
          ctx.closePath();

          ctx.fillStyle = `rgba(${cFace.rgb}, ${(hl.highlighted || isWrong) ? 0.78 : 0.42})`;
          ctx.fill();

          if (isWrong) drawStickerHighlight(mq2D, true, '#ef4444');
          else if (hl.highlighted) drawStickerHighlight(mq2D, true, hl.color, hl.badge);
          else if (isStickerless) {
            ctx.lineWidth = 0.6;
            ctx.strokeStyle = `rgba(${cFace.rgb}, 0.42)`;
            ctx.stroke();
          } else {
            ctx.lineWidth = 1.2;
            ctx.strokeStyle = 'rgba(9, 9, 11, 0.55)';
            ctx.stroke();
          }
        }
      }
    }
  }

  if (useMirrorBlocks) {
    const mbQuads = buildMirrorBlockRenderQuads();
    for (const mq of mbQuads) {
      const q2D = mq.q3D.map(v => project(v, useMirrors));
      const hl = getStickerHighlightInfo(mq.slotIdx);
      const isWrong = mq.slotIdx !== -1 && mq.slotIdx === wrongTapSlotIdx;

      ctx.beginPath();
      ctx.moveTo(q2D[0].x, q2D[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(q2D[i].x, q2D[i].y);
      ctx.closePath();

      ctx.fillStyle = mq.fillStyle;
      ctx.fill();

      if (isWrong) {
        drawStickerHighlight(q2D, false, '#ef4444');
      } else if (hl.highlighted) {
        drawStickerHighlight(q2D, false, hl.color, hl.badge);
      } else {
        ctx.lineWidth = mq.isInnerWall ? 1.0 : 1.5;
        ctx.strokeStyle = 'rgba(9, 9, 11, 0.85)';
        ctx.stroke();
      }
    }
  } else {
    if (!isFullCube) {
      for (const [a, b] of EDGES) {
        if ((tVerts[a][2] + tVerts[b][2]) / 2 < 0) {
          ctx.beginPath();
          ctx.setLineDash([5, 5]);
          ctx.moveTo(pVerts[a].x, pVerts[a].y);
          ctx.lineTo(pVerts[b].x, pVerts[b].y);
          ctx.strokeStyle = 'rgba(244, 244, 245, 0.26)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
      ctx.setLineDash([]);
    }

    const fullPad = isStickerless ? 0.008 : 0.035;
    const items = STICKERS.map((s, idx) => {
      const quad3D = getStickerQuad3D(s, isFullCube ? fullPad : 0.055).map(transformPoint);
      const avgZ = quad3D.reduce((sum, p) => sum + p[2], 0) / 4;
      let dotFront = faceFacing[s.faceIdx];
      if (anim && isStickerOnAnimLayer(s, anim)) {
        const rotNorm = rotatePointByAngleCWOnFace(FACES[s.faceIdx].normal, FACES[anim.faceIdx], anim.angleCW);
        const n3D = transformPoint(rotNorm);
        dotFront = (n3D[2] - origin3D[2]) > 0;
      }
      return { s, idx, quad3D, avgZ, dotFront };
    }).sort((a, b) => a.avgZ - b.avgZ);

    for (const item of items) {
      const { s, idx, quad3D, dotFront } = item;
      const hl = getStickerHighlightInfo(idx);
      const isWrong = idx === wrongTapSlotIdx;
      const isCenterVisible = s.type === 'center' && visibleCenters.includes(s.faceIdx);

      if (isFullCube) {
        if (!dotFront) continue;
        const q2D = quad3D.map(v => project(v, useMirrors));
        const colorFace = FACES[currentColors[idx]];

        ctx.beginPath();
        ctx.moveTo(q2D[0].x, q2D[0].y);
        for (let i = 1; i < 4; i++) ctx.lineTo(q2D[i].x, q2D[i].y);
        ctx.closePath();

        ctx.fillStyle = `rgb(${colorFace.rgb})`;
        ctx.fill();

        if (isWrong) drawStickerHighlight(q2D, false, '#ef4444');
        else if (hl.highlighted) drawStickerHighlight(q2D, false, hl.color, hl.badge);
        else if (isStickerless) {
          ctx.lineWidth = 0.8;
          ctx.strokeStyle = `rgb(${colorFace.rgb})`;
          ctx.stroke();
        } else {
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = '#09090b';
          ctx.stroke();
        }
      } else {
        if (!isCenterVisible && !hl.highlighted && !isWrong) continue;
        const q2D = quad3D.map(v => project(v, false));

        ctx.beginPath();
        ctx.moveTo(q2D[0].x, q2D[0].y);
        for (let i = 1; i < 4; i++) ctx.lineTo(q2D[i].x, q2D[i].y);
        ctx.closePath();

        if (isCenterVisible) {
          const cFace = FACES[s.faceIdx];
          ctx.fillStyle = `rgba(${cFace.rgb}, ${dotFront ? 0.92 : 0.72})`;
          ctx.fill();
          ctx.lineWidth = dotFront ? 1.8 : 1.2;
          ctx.strokeStyle = dotFront ? 'rgba(255,255,255,0.8)' : 'rgba(255,255,255,0.4)';
          ctx.stroke();
        } else if (hl.highlighted || isWrong) {
          const strokeCol = isWrong ? '#ef4444' : hl.color;
          ctx.fillStyle = isWrong
            ? 'rgba(239, 68, 68, 0.35)'
            : `rgba(161, 161, 170, ${dotFront ? 0.42 : 0.3})`;
          ctx.fill();
          ctx.save();
          ctx.setLineDash([4, 3]);
          ctx.lineWidth = dotFront ? 2.5 : 2;
          ctx.strokeStyle = strokeCol;
          ctx.stroke();
          ctx.restore();

          const cx = q2D.reduce((sum, p) => sum + p.x, 0) / 4;
          const cy = q2D.reduce((sum, p) => sum + p.y, 0) / 4;
          ctx.fillStyle = strokeCol;
          ctx.font = `bold ${dotFront ? 15 : 13}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(isWrong ? '✕' : (hl.badge || '?'), cx, cy);
        }
      }
    }

    if (!isFullCube) {
      for (const [a, b] of EDGES) {
        if ((tVerts[a][2] + tVerts[b][2]) / 2 >= 0) {
          ctx.beginPath();
          ctx.moveTo(pVerts[a].x, pVerts[a].y);
          ctx.lineTo(pVerts[b].x, pVerts[b].y);
          ctx.strokeStyle = 'rgba(244, 244, 245, 0.75)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }
    }
  }

  if (isDragging && dragMoved && dragZMode) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(canvas.width / 2, canvas.height / 2, Math.min(canvas.width, canvas.height) * 0.38, 0, Math.PI * 2);
    ctx.setLineDash([4, 6]);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }
}

// Screen-Space Trackball + Outer-Edge Z-Roll + Two-Finger Twist + Shift/Right-Click Z-Roll + Trackpad Wheel
let downX = 0, downY = 0;
let lastX = 0, lastY = 0;
let lastPinchAngle = null;

function getCanvasNormalizedCoords(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const radius = Math.min(rect.width, rect.height) * 0.38;
  return {
    nx: (clientX - cx) / radius,
    ny: (clientY - cy) / radius,
    cx,
    cy
  };
}

function applyTrackballDrag(prevClientX, prevClientY, currClientX, currClientY, forceZOnly = false) {
  const p0 = getCanvasNormalizedCoords(prevClientX, prevClientY);
  const p1 = getCanvasNormalizedCoords(currClientX, currClientY);
  const r = Math.hypot(p1.nx, p1.ny);

  let zWeight = forceZOnly ? 1 : Math.max(0, Math.min(1, (r - 0.85) / 0.30));
  dragZMode = zWeight > 0.35;

  const dx = currClientX - prevClientX;
  const dy = currClientY - prevClientY;

  const dRotY = (1 - zWeight) * dx * 0.012;
  const dRotX = (1 - zWeight) * dy * 0.012;

  let dRotZ = 0;
  if (zWeight > 0) {
    const a0 = Math.atan2(prevClientY - p0.cy, prevClientX - p0.cx);
    const a1 = Math.atan2(currClientY - p1.cy, currClientX - p1.cx);
    let da = a1 - a0;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    dRotZ = -zWeight * da;
  }

  applyScreenRotation(dRotX, dRotY, dRotZ);
  draw();
}

function handleCanvasTapCandidate(clientX, clientY) {
  const canTap = (typeof isFindOnCubeMode === 'function' && isFindOnCubeMode()) ||
                 (typeof isTraceMode === 'function' && isTraceMode() && !traceState.reviewing);
  if (!canTap) return;

  const rect = canvas.getBoundingClientRect();
  const cx = ((clientX - rect.left) / rect.width) * canvas.width;
  const cy = ((clientY - rect.top) / rect.height) * canvas.height;
  const hitSlot = hitTestStickerAtCanvasPos(cx, cy);
  if (hitSlot === -1) return;

  if (typeof handleStickerTap === 'function') {
    handleStickerTap(hitSlot);
  }
}

canvas.addEventListener('contextmenu', e => e.preventDefault());

canvas.addEventListener('mousedown', e => {
  isDragging = true;
  dragMoved = false;
  dragZMode = e.shiftKey || e.button === 2;
  downX = lastX = e.clientX;
  downY = lastY = e.clientY;
});
window.addEventListener('mousemove', e => {
  if (!isDragging) return;
  if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) dragMoved = true;
  const forceZ = e.shiftKey || (e.buttons & 2) !== 0;
  applyTrackballDrag(lastX, lastY, e.clientX, e.clientY, forceZ);
  lastX = e.clientX;
  lastY = e.clientY;
});
window.addEventListener('mouseup', e => {
  if (isDragging && !dragMoved && e.button === 0) {
    handleCanvasTapCandidate(e.clientX, e.clientY);
  }
  isDragging = false;
  dragZMode = false;
  draw();
});

canvas.addEventListener('touchstart', e => {
  if (e.touches.length === 2) {
    isDragging = true;
    dragMoved = true;
    dragZMode = true;
    lastPinchAngle = Math.atan2(
      e.touches[1].clientY - e.touches[0].clientY,
      e.touches[1].clientX - e.touches[0].clientX
    );
    return;
  }
  isDragging = true;
  dragMoved = false;
  dragZMode = false;
  lastPinchAngle = null;
  downX = lastX = e.touches[0].clientX;
  downY = lastY = e.touches[0].clientY;
});
window.addEventListener('touchmove', e => {
  if (!isDragging) return;
  if (e.touches.length === 2) {
    e.preventDefault();
    const angle = Math.atan2(
      e.touches[1].clientY - e.touches[0].clientY,
      e.touches[1].clientX - e.touches[0].clientX
    );
    if (lastPinchAngle !== null) {
      let da = angle - lastPinchAngle;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      dragZMode = true;
      applyScreenRotation(0, 0, -da);
      draw();
    }
    lastPinchAngle = angle;
    return;
  }
  if (Math.hypot(e.touches[0].clientX - downX, e.touches[0].clientY - downY) > 8) dragMoved = true;
  applyTrackballDrag(lastX, lastY, e.touches[0].clientX, e.touches[0].clientY, false);
  lastX = e.touches[0].clientX;
  lastY = e.touches[0].clientY;
}, { passive: false });
window.addEventListener('touchend', e => {
  if (e.touches.length === 0) {
    if (isDragging && !dragMoved && e.changedTouches && e.changedTouches.length > 0) {
      handleCanvasTapCandidate(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
    }
    isDragging = false;
    dragZMode = false;
    lastPinchAngle = null;
    draw();
  } else if (e.touches.length === 1) {
    lastPinchAngle = null;
    lastX = e.touches[0].clientX;
    lastY = e.touches[0].clientY;
  }
});

let wheelZRingTimer = null;
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  const delta = Math.abs(e.deltaX) >= Math.abs(e.deltaY) ? e.deltaX : -e.deltaY;
  applyScreenRotation(0, 0, -delta * 0.006);

  isDragging = true;
  dragMoved = true;
  dragZMode = true;
  draw();

  if (wheelZRingTimer) clearTimeout(wheelZRingTimer);
  wheelZRingTimer = setTimeout(() => {
    isDragging = false;
    dragMoved = false;
    dragZMode = false;
    draw();
  }, 180);
}, { passive: false });
