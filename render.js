// 3D Canvas Rendering + Dynamic Back Mirrors + Drag-to-Rotate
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

function transformPoint([x, y, z]) {
  let bx = x, by = y, bz = z;
  if (window.fixedBasis) {
    const { R, U, F } = window.fixedBasis;
    bx = x * R[0] + y * R[1] + z * R[2];
    by = x * U[0] + y * U[1] + z * U[2];
    bz = x * F[0] + y * F[1] + z * F[2];
  }
  let y1 = by * Math.cos(rotX) - bz * Math.sin(rotX);
  let z1 = by * Math.sin(rotX) + bz * Math.cos(rotX);

  let x2 = bx * Math.cos(rotY) + z1 * Math.sin(rotY);
  let z2 = -bx * Math.sin(rotY) + z1 * Math.cos(rotY);

  let x3 = x2 * Math.cos(rotZ) - y1 * Math.sin(rotZ);
  let y3 = x2 * Math.sin(rotZ) + y1 * Math.cos(rotZ);
  return [x3, y3, z2];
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
  if (!useMirrorFov) {
    const fov = 430 / (5.5 - z);
    return { x: canvas.width / 2 + x * fov, y: canvas.height / 2 - y * fov, z };
  }
  const { scale, dist } = getMirrorParams();
  // Exact original mirror camera at scale=1.05, dist=2.65 -> camZ=6.6, fov=395/(6.6-z)
  const camZ = 6.6 + (dist - 2.65) * 0.65 + (scale - 1.05) * 0.9;
  const fov = 395 / (camZ - z);
  return { x: canvas.width / 2 + x * fov, y: canvas.height / 2 - y * fov, z };
}

function getStickerQuad3D(s, pad = 0.055) {
  const face = FACES[s.faceIdx];
  const step = 2 / 3;
  const u0 = s.col * step - step / 2 + pad;
  const u1 = s.col * step + step / 2 - pad;
  const v0 = s.row * step - step / 2 + pad;
  const v1 = s.row * step + step / 2 - pad;

  return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([cu, cv]) => [
    face.normal[0] + cu * face.u[0] + cv * face.v[0],
    face.normal[1] + cu * face.u[1] + cv * face.v[1],
    face.normal[2] + cu * face.u[2] + cv * face.v[2]
  ]);
}

function getMirroredQuad3D(s, pad = 0.04) {
  const { scale, dist } = getMirrorParams();
  const face = FACES[s.faceIdx];
  const n = face.normal;
  const raw = getStickerQuad3D(s, pad);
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

function drawStickerHighlight(q2D, isMirror = false) {
  ctx.lineWidth = isMirror ? 3.5 : 4;
  ctx.strokeStyle = '#18181b';
  ctx.stroke();
  ctx.lineWidth = isMirror ? 1.8 : 2;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  const cx = q2D.reduce((sum, p) => sum + p.x, 0) / 4;
  const cy = q2D.reduce((sum, p) => sum + p.y, 0) / 4;
  ctx.beginPath();
  ctx.arc(cx, cy, isMirror ? 6.5 : 7.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(24, 24, 27, 0.85)';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
}

function isStickerStillHighlighted(slotIdx) {
  if (turnLocked) return targetSlotIndices.includes(slotIdx);
  return requiredAnswers.some(ans => ans.slotIdx === slotIdx);
}

function draw() {
  const display = document.getElementById('display-mode').value;
  const isFullCube = display === 'full_solved' || display === 'full_scrambled';
  const useMirrors = isFullCube && document.getElementById('mirror-mode').value === 'mirrors';

  if (canvas.width !== 340 || canvas.height !== 340) {
    canvas.width = 340;
    canvas.height = 340;
  }
  const boxPx = useMirrors ? '340px' : '255px';
  canvas.style.setProperty('width', boxPx, 'important');
  canvas.style.setProperty('height', boxPx, 'important');
  canvas.style.setProperty('max-width', '92vw', 'important');
  canvas.style.setProperty('aspect-ratio', '1 / 1', 'important');
  canvas.style.setProperty('align-self', 'center', 'important');
  canvas.style.setProperty('flex-shrink', '0', 'important');

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const tVerts = BASE_VERTS.map(transformPoint);
  const pVerts = tVerts.map(v => project(v, useMirrors));
  const origin3D = transformPoint([0, 0, 0]);

  const faceFacing = FACES.map(f => {
    const n3D = transformPoint(f.normal);
    return (n3D[2] - origin3D[2]) > 0;
  });

  if (useMirrors) {
    const { scale, dist } = getMirrorParams();
    for (let f = 0; f < 6; f++) {
      if (faceFacing[f]) continue;
      const face = FACES[f];
      const n = face.normal;
      const plateCorners = [[-1.02,-1.02],[1.02,-1.02],[1.02,1.02],[-1.02,1.02]].map(([cu, cv]) => {
        const p = [
          n[0] * dist + cu * face.u[0] * scale + cv * face.v[0] * scale,
          n[1] * dist + cu * face.u[1] * scale + cv * face.v[1] * scale,
          n[2] * dist + cu * face.u[2] * scale + cv * face.v[2] * scale
        ];
        return project(transformPoint(p), true);
      });

      ctx.beginPath();
      ctx.moveTo(plateCorners[0].x, plateCorners[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(plateCorners[i].x, plateCorners[i].y);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(161, 161, 170, 0.32)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      for (let idx = 0; idx < 54; idx++) {
        const s = STICKERS[idx];
        if (s.faceIdx !== f) continue;

        const mq2D = getMirroredQuad3D(s, 0.04).map(transformPoint).map(v => project(v, true));
        const cFace = FACES[currentColors[idx]];
        const isTarget = isStickerStillHighlighted(idx);

        ctx.beginPath();
        ctx.moveTo(mq2D[0].x, mq2D[0].y);
        for (let i = 1; i < 4; i++) ctx.lineTo(mq2D[i].x, mq2D[i].y);
        ctx.closePath();

        ctx.fillStyle = `rgba(${cFace.rgb}, ${isTarget ? 0.72 : 0.42})`;
        ctx.fill();

        if (isTarget) drawStickerHighlight(mq2D, true);
        else {
          ctx.lineWidth = 1.2;
          ctx.strokeStyle = 'rgba(9, 9, 11, 0.55)';
          ctx.stroke();
        }
      }
    }
  }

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

  const items = STICKERS.map((s, idx) => {
    const quad3D = getStickerQuad3D(s, isFullCube ? 0.035 : 0.055).map(transformPoint);
    const avgZ = quad3D.reduce((sum, p) => sum + p[2], 0) / 4;
    return { s, idx, quad3D, avgZ, dotFront: faceFacing[s.faceIdx] };
  }).sort((a, b) => a.avgZ - b.avgZ);

  for (const item of items) {
    const { s, idx, quad3D, dotFront } = item;
    const isTarget = isStickerStillHighlighted(idx);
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

      if (isTarget) drawStickerHighlight(q2D, false);
      else {
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#09090b';
        ctx.stroke();
      }
    } else {
      if (!isCenterVisible && !isTarget) continue;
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
      } else if (isTarget) {
        ctx.fillStyle = `rgba(161, 161, 170, ${dotFront ? 0.42 : 0.3})`;
        ctx.fill();
        ctx.save();
        ctx.setLineDash([4, 3]);
        ctx.lineWidth = dotFront ? 2.5 : 2;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
        ctx.restore();

        const cx = q2D.reduce((sum, p) => sum + p.x, 0) / 4;
        const cy = q2D.reduce((sum, p) => sum + p.y, 0) / 4;
        ctx.fillStyle = '#ffffff';
        ctx.font = `bold ${dotFront ? 16 : 14}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('?', cx, cy);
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

let isDragging = false;
let lastX = 0, lastY = 0;

canvas.addEventListener('mousedown', e => { isDragging = true; lastX = e.clientX; lastY = e.clientY; });
window.addEventListener('mousemove', e => {
  if (!isDragging) return;
  rotY += (e.clientX - lastX) * 0.012;
  rotX += (e.clientY - lastY) * 0.012;
  lastX = e.clientX; lastY = e.clientY;
  draw();
});
window.addEventListener('mouseup', () => isDragging = false);

canvas.addEventListener('touchstart', e => { isDragging = true; lastX = e.touches[0].clientX; lastY = e.touches[0].clientY; });
window.addEventListener('touchmove', e => {
  if (!isDragging) return;
  rotY += (e.touches[0].clientX - lastX) * 0.012;
  rotX += (e.touches[0].clientY - lastY) * 0.012;
  lastX = e.touches[0].clientX; lastY = e.touches[0].clientY;
  draw();
});
window.addEventListener('touchend', () => isDragging = false);
