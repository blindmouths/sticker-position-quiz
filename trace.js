// Move Notation & Sticker Tracing Engine (T=White, L=Yellow, B=Blue, G=Green, R=Red, J=Orange; a=CW, i=CCW, u=180)
const FACE_SYLLABLE_CONSONANTS = {
  0: 'T', // White
  1: 'L', // Yellow
  2: 'R', // Red
  3: 'J', // Orange
  4: 'B', // Blue
  5: 'G'  // Green
};

const TURN_VOWELS = [
  { vowel: 'a', quarters: 1 }, // CW 90
  { vowel: 'i', quarters: 3 }, // CCW 90
  { vowel: 'u', quarters: 2 }  // 180
];

function isTraceMode() {
  const modeEl = document.getElementById('quiz-mode');
  return modeEl && modeEl.value === 'trace';
}

// Rotate a 3D integer point [x,y,z] around axis ('x'|'y'|'z') by `quarters` CW turns looking from +axis
function rotateVec3Quarters([x, y, z], axis, quarters) {
  let rx = x, ry = y, rz = z;
  const q = ((quarters % 4) + 4) % 4;
  for (let i = 0; i < q; i++) {
    if (axis === 'x') {
      // Looking from +X (Red): +Y (White) -> -Z (Green), -Z -> -Y, -Y -> +Z, +Z -> +Y
      const ny = rz, nz = -ry;
      ry = ny; rz = nz;
    } else if (axis === 'y') {
      // Looking from +Y (White): +Z (Blue) -> -X (Orange), -X -> -Z, -Z -> +X, +X -> +Z
      const nz = rx, nx = -rz;
      rx = nx; rz = nz;
    } else if (axis === 'z') {
      // Looking from +Z (Blue): +Y (White) -> +X (Red), +X -> -Y, -Y -> -X, -X -> +Y
      const nx = ry, ny = -rx;
      rx = nx; ry = ny;
    }
  }
  return [rx, ry, rz];
}

function getSticker3DCoords(s) {
  const face = FACES[s.faceIdx];
  return [
    face.normal[0] + s.col * face.u[0] + s.row * face.v[0],
    face.normal[1] + s.col * face.u[1] + s.row * face.v[1],
    face.normal[2] + s.col * face.u[2] + s.row * face.v[2]
  ];
}

function getStickerNormal3D(s) {
  return [...FACES[s.faceIdx].normal];
}

// Precompute 54-element permutation table for each face (0..5) CW quarter turn
const FACE_CW_PERM = (() => {
  const perms = [];
  const allCoords = STICKERS.map(s => ({
    pos: getSticker3DCoords(s),
    norm: getStickerNormal3D(s)
  }));

  for (let f = 0; f < 6; f++) {
    const fn = FACES[f].normal;
    const axis = fn[0] !== 0 ? 'x' : (fn[1] !== 0 ? 'y' : 'z');
    const dir = fn[0] + fn[1] + fn[2]; // +1 or -1
    const quarters = dir > 0 ? 1 : 3;

    const map = new Array(54);
    for (let i = 0; i < 54; i++) {
      const { pos, norm } = allCoords[i];
      // Check if sticker lies on the turning layer (dot(pos, fn) === 1)
      const onLayer = (pos[0] * fn[0] + pos[1] * fn[1] + pos[2] * fn[2]) === 1;
      if (!onLayer) {
        map[i] = i;
        continue;
      }
      const nPos = rotateVec3Quarters(pos, axis, quarters);
      const nNorm = rotateVec3Quarters(norm, axis, quarters);
      const dest = allCoords.findIndex(c =>
        c.pos[0] === nPos[0] && c.pos[1] === nPos[1] && c.pos[2] === nPos[2] &&
        c.norm[0] === nNorm[0] && c.norm[1] === nNorm[1] && c.norm[2] === nNorm[2]
      );
      map[i] = dest !== -1 ? dest : i;
    }
    perms.push(map);
  }
  return perms;
})();

function applySingleMoveToState(colorsArr, trackedSlots, move) {
  const nextColors = [...colorsArr];
  let nextSlots = [...trackedSlots];
  const perm = FACE_CW_PERM[move.faceIdx];

  for (let q = 0; q < move.quarters; q++) {
    const stepColors = [...nextColors];
    for (let i = 0; i < 54; i++) {
      stepColors[perm[i]] = nextColors[i];
    }
    for (let i = 0; i < 54; i++) nextColors[i] = stepColors[i];
    nextSlots = nextSlots.map(slot => perm[slot]);
  }
  return { colors: nextColors, slots: nextSlots };
}

function generateTraceSequence(minLen, maxLen) {
  const lo = Math.max(1, Math.floor(minLen) || 1);
  const hi = Math.max(lo, Math.floor(maxLen) || lo);
  const len = lo + Math.floor(Math.random() * (hi - lo + 1));

  const seq = [];
  let prevFace = -1;
  let prevPrevFace = -1;

  for (let i = 0; i < len; i++) {
    const validFaces = [0, 1, 2, 3, 4, 5].filter(f => {
      if (f === prevFace) return false;
      // Avoid F B F (turning face f, then its opposite face, then f again with nothing between)
      if (prevPrevFace === f && Math.floor(prevFace / 2) === Math.floor(f / 2)) return false;
      return true;
    });
    const faceIdx = validFaces[Math.floor(Math.random() * validFaces.length)];
    const tv = TURN_VOWELS[Math.floor(Math.random() * TURN_VOWELS.length)];
    seq.push({
      faceIdx,
      quarters: tv.quarters,
      syllable: FACE_SYLLABLE_CONSONANTS[faceIdx] + tv.vowel
    });
    prevPrevFace = prevFace;
    prevFace = faceIdx;
  }
  return seq;
}

// Trace Session State
let traceState = {
  moves: [],
  sequenceStr: '',
  history: [],      // [{ colors, slots, moveLabel }] at step 0..N
  startSlots: [],
  endSlots: [],
  orderedRequired: false,
  reviewMode: false,
  reviewStep: 0
};

function selectTraceStartSlots() {
  const count = parseInt(document.getElementById('trace-count')?.value || '1', 10);
  const typeOpt = document.getElementById('trace-types')?.value || 'any';

  const poolInfo = getPoolForPieceAndRules('both', factorFilterEnabled, factorRules);
  const allValid = poolInfo.items;
  const corners = allValid.filter(idx => STICKERS[idx].type === 'corner');
  const edges = allValid.filter(idx => STICKERS[idx].type === 'edge');

  const pickOne = (arr, exclude = []) => {
    const avail = arr.filter(x => !exclude.includes(x));
    const src = avail.length > 0 ? avail : arr;
    return src[Math.floor(Math.random() * src.length)];
  };

  if (count === 1) {
    if (typeOpt === 'corner' && corners.length > 0) return [pickOne(corners)];
    if (typeOpt === 'edge' && edges.length > 0) return [pickOne(edges)];
    return [pickOne(allValid)];
  }

  // 2 Stickers
  if (typeOpt === 'corner' && corners.length >= 2) {
    const c1 = pickOne(corners);
    return [c1, pickOne(corners, [c1])];
  }
  if (typeOpt === 'edge' && edges.length >= 2) {
    const e1 = pickOne(edges);
    return [e1, pickOne(edges, [e1])];
  }
  if (typeOpt === 'corner_edge' && corners.length > 0 && edges.length > 0) {
    return [pickOne(corners), pickOne(edges)];
  }
  if (typeOpt === 'corner_any' && corners.length > 0 && allValid.length >= 2) {
    const c1 = pickOne(corners);
    return [c1, pickOne(allValid, [c1])];
  }
  if (typeOpt === 'edge_any' && edges.length > 0 && allValid.length >= 2) {
    const e1 = pickOne(edges);
    return [e1, pickOne(allValid, [e1])];
  }
  const s1 = pickOne(allValid);
  return [s1, pickOne(allValid, [s1])];
}

function setupTraceTurn() {
  const minMoves = parseInt(document.getElementById('trace-min-moves')?.value || '2', 10);
  const maxMoves = parseInt(document.getElementById('trace-max-moves')?.value || '4', 10);
  const display = document.getElementById('display-mode').value;
  const basis = document.getElementById('trace-basis')?.value || 'solved';

  const startSlots = selectTraceStartSlots();
  const moves = generateTraceSequence(minMoves, maxMoves);
  const sequenceStr = moves.map(m => m.syllable).join('');

  const history = [{
    colors: [...currentColors],
    slots: [...startSlots],
    moveLabel: 'Start'
  }];

  let curColors = [...currentColors];
  let curSlots = [...startSlots];
  for (let i = 0; i < moves.length; i++) {
    const res = applySingleMoveToState(curColors, curSlots, moves[i]);
    curColors = res.colors;
    curSlots = res.slots;
    history.push({
      colors: [...curColors],
      slots: [...curSlots],
      moveLabel: `After ${i + 1}: ${moves[i].syllable}`
    });
  }

  const endSlots = curSlots;
  const sameType = startSlots.length === 2 &&
    STICKERS[startSlots[0]].type === STICKERS[startSlots[1]].type;
  const writtenMode = document.getElementById('trace-written')?.value || 'both';
  const highlightMode = document.getElementById('trace-highlight')?.value || 'on';

  // Order matters whenever two stickers share the same piece type (whether indicated by text or numbered highlight)
  const orderedRequired = sameType && (writtenMode !== 'none' || highlightMode === 'on');

  traceState = {
    moves,
    sequenceStr,
    history,
    startSlots,
    endSlots,
    orderedRequired,
    reviewMode: false,
    reviewStep: 0
  };

  targetSlotIndices = [...startSlots];
  eitherOrderMode = (startSlots.length === 2 && !orderedRequired);

  // Build required answers corresponding to the destination slots (endSlots)
  // If display is scrambled and basis is 'actual', the sticker's destination slot is still `endSlots[i]`,
  // and its destination is identified by that destination slot's solved position or tapped slot.
  requiredAnswers = endSlots.map((destSlotIdx, i) => {
    const startSlotIdx = startSlots[i];
    const startInfo = (display === 'full_scrambled' && basis === 'actual')
      ? getActualStickerData(startSlotIdx)
      : STICKERS[startSlotIdx];
    const destSolved = STICKERS[destSlotIdx];
    const kind = STICKERS[startSlotIdx].type === 'corner' ? 'Corner' : 'Edge';

    return {
      slotIdx: destSlotIdx,
      startSlotIdx,
      startInfo,
      kind,
      label: orderedRequired ? `Destination ${i + 1} of 2 (${kind})` : `Destination (${kind})`,
      number: destSolved.number,
      word: destSolved.word
    };
  });
}

function getTraceVisibleSlots() {
  if (!isTraceMode()) return [];
  if (traceState.reviewMode) {
    return traceState.history[traceState.reviewStep]?.slots || [];
  }
  const highlightOn = (document.getElementById('trace-highlight')?.value || 'on') === 'on';
  if (!highlightOn) return [...foundSlotsThisTurn];
  // Show starting slots plus any destination slots already found mid-turn
  return [...new Set([...traceState.startSlots, ...foundSlotsThisTurn])];
}

function getTraceSlotBadge(slotIdx) {
  if (!isTraceMode()) return null;
  if (traceState.reviewMode) {
    if (!traceState.orderedRequired) return null;
    const stepSlots = traceState.history[traceState.reviewStep]?.slots || [];
    const idx = stepSlots.indexOf(slotIdx);
    return idx !== -1 ? String(idx + 1) : null;
  }
  if (!traceState.orderedRequired) return null;
  const idx = traceState.startSlots.indexOf(slotIdx);
  return idx !== -1 ? String(idx + 1) : null;
}

function formatTraceItemText(info, writtenMode) {
  if (writtenMode === 'number') return String(info.number);
  if (writtenMode === 'word') return info.word;
  if (writtenMode === 'both') return `${info.number} (${info.word})`;
  return '';
}

function renderTracePromptAndControls() {
  const labelEl = document.getElementById('prompt-label');
  const feedbackEl = document.getElementById('feedback');
  const display = document.getElementById('display-mode').value;
  const basis = document.getElementById('trace-basis')?.value || 'solved';
  const writtenMode = document.getElementById('trace-written')?.value || 'both';
  const highlightOn = (document.getElementById('trace-highlight')?.value || 'on') === 'on';

  if (traceState.reviewMode) {
    const step = traceState.reviewStep;
    const totalSteps = traceState.moves.length;
    const stepData = traceState.history[step];
    currentColors = [...stepData.colors];
    draw();

    const writtenParts = stepData.slots.map((slotIdx, i) => {
      const info = (display === 'full_scrambled' && basis === 'actual')
        ? getActualStickerData(slotIdx)
        : STICKERS[slotIdx];
      const txt = formatTraceItemText(info, writtenMode);
      return traceState.orderedRequired ? `#${i + 1}: ${txt}` : txt;
    }).filter(Boolean);

    const stepHeading = step === 0
      ? 'Start Position'
      : (step === totalSteps ? `End State (${traceState.sequenceStr})` : `Step ${step} of ${totalSteps}: ${traceState.moves[step - 1].syllable}`);

    const posLine = writtenParts.length > 0
      ? `<div style="margin-top:4px; font-size:0.95rem; color:var(--accent);">${writtenParts.join('  |  ')}</div>`
      : '';

    labelEl.innerHTML = `<div>${stepHeading}</div>${posLine}`;
    feedbackEl.style.color = 'var(--good)';
    feedbackEl.innerHTML = `
      <div style="display:flex; gap:6px; justify-content:center; flex-wrap:wrap; margin-top:4px;">
        <button type="button" class="btn" style="padding:6px 10px;" onclick="stepTraceReview(-1)" ${step === 0 ? 'disabled' : ''}>◀ Prev</button>
        <button type="button" class="btn" style="padding:6px 10px;" onclick="stepTraceReview(1)" ${step === totalSteps ? 'disabled' : ''}>Next ▶</button>
        <button type="button" class="btn" style="padding:6px 10px;" onclick="setTraceReviewStep(${totalSteps})" ${step === totalSteps ? 'disabled' : ''}>End State</button>
        <button type="button" class="btn btn-primary" style="padding:6px 12px;" onclick="startTurn()">Next Puzzle →</button>
      </div>
    `;
    return;
  }

  // Active Solving State
  const startTexts = traceState.startSlots.map((slotIdx, i) => {
    const info = (display === 'full_scrambled' && basis === 'actual')
      ? getActualStickerData(slotIdx)
      : STICKERS[slotIdx];
    const txt = formatTraceItemText(info, writtenMode);
    return traceState.orderedRequired ? `#${i + 1}: ${txt}` : txt;
  }).filter(Boolean);

  const basisNote = (display === 'full_scrambled' && basis === 'actual') ? ' [Actual Piece]' : '';
  const clueHtml = startTexts.length > 0
    ? `<div style="font-size:0.95rem; color:var(--text); margin-bottom:2px;">Start${basisNote}: <strong style="color:var(--accent);">${startTexts.join('  &  ')}</strong></div>`
    : (highlightOn ? `<div style="font-size:0.85rem; color:var(--muted); margin-bottom:2px;">Trace highlighted sticker${traceState.startSlots.length > 1 ? 's' : ''}:</div>` : '');

  const seqHtml = `<div style="font-size:1.35rem; font-weight:800; letter-spacing:0.06em; color:#facc15; margin:2px 0;">${traceState.sequenceStr}</div>`;

  let statusSub = '';
  if (requiredAnswers.length === 1 && traceState.startSlots.length === 2) {
    statusSub = `<div style="font-size:0.82rem; color:var(--muted);">1 found — enter or tap remaining sticker</div>`;
  } else if (traceState.orderedRequired) {
    const stepNum = 3 - requiredAnswers.length;
    statusSub = `<div style="font-size:0.82rem; color:var(--muted);">Enter or tap destination #${stepNum} of 2 in order</div>`;
  }

  labelEl.innerHTML = `${clueHtml}${seqHtml}${statusSub}`;
}

function finishTraceTurn() {
  turnLocked = true;
  completedCount++;
  updateStatusBar();

  const postMode = document.getElementById('trace-post-mode')?.value || 'end';
  traceState.reviewMode = true;
  traceState.reviewStep = (postMode === 'step') ? 0 : traceState.moves.length;
  renderTracePromptAndControls();
}

function stepTraceReview(delta) {
  if (!traceState.reviewMode) return;
  const next = Math.max(0, Math.min(traceState.moves.length, traceState.reviewStep + delta));
  traceState.reviewStep = next;
  renderTracePromptAndControls();
}

function setTraceReviewStep(stepIdx) {
  if (!traceState.reviewMode) return;
  traceState.reviewStep = Math.max(0, Math.min(traceState.moves.length, stepIdx));
  renderTracePromptAndControls();
}
