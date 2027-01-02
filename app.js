const IS_TOUCH_DEVICE = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);

function focusInputIfDesktop(selectText = false) {
  if (IS_TOUCH_DEVICE) return;
  const input = document.getElementById('answer-input');
  if (!input) return;
  input.focus();
  if (selectText) input.select();
}

function isFindOnCubeMode() {
  const modeEl = document.getElementById('quiz-mode');
  return modeEl && modeEl.value === 'find';
}

function configureMobileInputSuppression() {
  const input = document.getElementById('answer-input');
  if (!input || !IS_TOUCH_DEVICE) return;
  input.setAttribute('inputmode', 'none');
  input.addEventListener('pointerdown', () => input.removeAttribute('inputmode'));
  input.addEventListener('blur', () => input.setAttribute('inputmode', 'none'));
}

// Quiz & Orientation State
let visibleCenters = [];
let targetSlotIndices = [];
let foundSlotsThisTurn = [];
let requiredAnswers = [];
let eitherOrderMode = false;
let completedTurnAnswers = [];
let completedCount = 0;
let deckQueue = [];
let deckTotal = 0;
let orientationDeck = [];
let turnLocked = false;
let rotX = 0.46, rotY = -0.58, rotZ = 0;

function areAdjacentFaces(f1, f2) {
  return f1 !== f2 && Math.floor(f1 / 2) !== Math.floor(f2 / 2);
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function populateOrientationDropdowns() {
  const topSel = document.getElementById('top-prime');
  const frontSel = document.getElementById('front-prime');
  const ordered = [...FACES].sort((a, b) => a.prime - b.prime);
  const optionsHtml = ordered.map(f => `<option value="${f.idx}">${f.prime} (${f.name})</option>`).join('');
  topSel.innerHTML = optionsHtml;
  frontSel.innerHTML = optionsHtml;
  syncAdjacentFrontOptions(false);
}

function syncAdjacentFrontOptions(triggerTurn = true) {
  const orientMode = document.getElementById('orientation-mode').value;
  const topIdx = parseInt(document.getElementById('top-prime').value, 10);
  const frontSel = document.getElementById('front-prime');
  const prevFront = parseInt(frontSel.value, 10);

  const ordered = [...FACES].sort((a, b) => a.prime - b.prime);
  if (orientMode === 'fixed_both') {
    const validFronts = ordered.filter(f => areAdjacentFaces(topIdx, f.idx));
    frontSel.innerHTML = validFronts.map(f => `<option value="${f.idx}">${f.prime} (${f.name})</option>`).join('');
    if (validFronts.some(f => f.idx === prevFront)) {
      frontSel.value = prevFront;
    } else if (validFronts.length > 0) {
      frontSel.value = validFronts[0].idx;
    }
  } else {
    frontSel.innerHTML = ordered.map(f => `<option value="${f.idx}">${f.prime} (${f.name})</option>`).join('');
    if (ordered.some(f => f.idx === prevFront)) frontSel.value = prevFront;
  }
  if (triggerTurn) onSettingsChange();
}

function onTopPrimeChange() { syncAdjacentFrontOptions(true); }

function onOrientationModeChange() {
  const display = document.getElementById('display-mode').value;
  const orientSel = document.getElementById('orientation-mode');
  if (display === 'nocenters' && orientSel.value === 'random') {
    orientSel.value = 'fixed_both';
  }
  syncAdjacentFrontOptions(true);
}

function toggleMirrorSliders() {
  const box = document.getElementById('mirror-sliders-box');
  if (box) box.classList.toggle('hidden');
}

function updateMirrorSlidersVisibility() {
  const display = document.getElementById('display-mode').value;
  const isFullCube = display === 'full_solved' || display === 'full_scrambled';
  const mirrorSel = document.getElementById('mirror-mode');
  const btn = document.getElementById('toggle-mirror-sliders-btn');
  const box = document.getElementById('mirror-sliders-box');
  if (!mirrorSel || !btn || !box) return;

  const isMirrors = isFullCube && (mirrorSel.value === 'mirrors' || mirrorSel.value === 'mirrors_colors');
  btn.classList.toggle('hidden', !isMirrors);
  if (!isMirrors) box.classList.add('hidden');
}

function onMirrorSliderChange() {
  const sizeSlider = document.getElementById('mirror-size-slider');
  const distSlider = document.getElementById('mirror-dist-slider');
  const sizeVal = document.getElementById('mirror-size-val');
  const distVal = document.getElementById('mirror-dist-val');
  if (!sizeSlider || !distSlider) return;

  const scale = parseFloat(sizeSlider.value);
  const dist = parseFloat(distSlider.value);
  if (sizeVal) sizeVal.textContent = scale.toFixed(2) + 'x';
  if (distVal) distVal.textContent = dist.toFixed(2);
  saveSettings();
  draw();
}

function syncInputContainersVisibility() {
  const turning = typeof isTurningMode === 'function' && isTurningMode();
  const findMode = isFindOnCubeMode();
  const hideQuizInputs = turning || findMode;
  const mode = document.getElementById('input-mode').value;
  const input = document.getElementById('answer-input');
  const inputRow = input ? input.parentElement : null;
  const voiceSel = document.getElementById('voice-continuous');
  const voiceGroup = voiceSel ? voiceSel.closest('.control-group') : null;
  const inputModeSel = document.getElementById('input-mode');
  const inputModeGroup = inputModeSel ? inputModeSel.closest('.control-group') : null;
  const inputModeLabel = inputModeGroup ? inputModeGroup.querySelector('label') : null;

  if (inputModeGroup) inputModeGroup.classList.toggle('hidden', turning);
  if (inputModeLabel) inputModeLabel.textContent = findMode ? 'Prompt Format' : 'Input Mode';
  if (voiceGroup) voiceGroup.classList.toggle('hidden', hideQuizInputs);
  if (inputRow) inputRow.classList.toggle('hidden', hideQuizInputs);
  document.getElementById('numpad-container').classList.toggle('hidden', hideQuizInputs || mode !== 'number');
  document.getElementById('keyboard-container').classList.toggle('hidden', hideQuizInputs || mode !== 'word');
}

function onSettingsChange() {
  const turning = typeof isTurningMode === 'function' && isTurningMode();
  const displaySel = document.getElementById('display-mode');
  const displayGroup = displaySel ? displaySel.closest('.control-group') : null;

  // Turning Mode always uses Full Cube display; Starting State handles Solved vs Scrambled
  if (turning && displaySel) {
    displaySel.value = 'full_solved';
  }
  if (displayGroup) {
    displayGroup.classList.toggle('hidden', turning);
  }

  const display = displaySel.value;
  const orientMode = document.getElementById('orientation-mode').value;
  const sessionMode = document.getElementById('session-mode').value;
  const pieceFilter = document.getElementById('piece-filter').value;
  const scramTarget = document.getElementById('scramble-target').value;
  const traceActive = isTraceMode();

  if (display === 'nocenters' && orientMode === 'random') {
    document.getElementById('orientation-mode').value = 'fixed_both';
    syncAdjacentFrontOptions(false);
  }

  const activeOrient = document.getElementById('orientation-mode').value;
  if (activeOrient === 'fixed_both') syncAdjacentFrontOptions(false);

  const isFullCube = display === 'full_solved' || display === 'full_scrambled';
  const isScrambledBoth = !turning && !traceActive && display === 'full_scrambled' && (scramTarget === 'solved_actual' || scramTarget === 'actual_solved');
  const showPairOrder = !turning && pieceFilter === 'pair' && isScrambledBoth;
  const showDeckBasis = !turning && sessionMode === 'deck' && display === 'full_scrambled';

  const scramSel = document.getElementById('scramble-target');
  if (scramSel) {
    [...scramSel.options].forEach(opt => {
      const isBothOpt = opt.value === 'solved_actual' || opt.value === 'actual_solved';
      opt.hidden = traceActive && isBothOpt;
      opt.disabled = traceActive && isBothOpt;
    });
    if (traceActive && (scramSel.value === 'solved_actual' || scramSel.value === 'actual_solved')) {
      scramSel.value = 'solved';
    }
  }

  const traceSettingsGroup = document.getElementById('trace-settings-group');
  if (traceSettingsGroup) traceSettingsGroup.classList.toggle('hidden', !traceActive);

  const styleGroup = document.getElementById('cube-style-group');
  if (styleGroup) styleGroup.classList.toggle('hidden', !isFullCube);
  if (typeof updateMirrorBlockControlsVisibility === 'function') {
    updateMirrorBlockControlsVisibility();
  }
  document.getElementById('full-cube-mirror-group').classList.toggle('hidden', !isFullCube);
  updateMirrorSlidersVisibility();
  document.getElementById('scramble-answer-group').classList.toggle('hidden', turning || display !== 'full_scrambled');

  const pieceGroup = document.getElementById('piece-filter')?.closest('.control-group');
  const sessionGroup = document.getElementById('session-mode')?.closest('.control-group');
  if (pieceGroup) pieceGroup.classList.toggle('hidden', turning);
  if (sessionGroup) sessionGroup.classList.toggle('hidden', turning);

  syncFactorFilterUI();
  if (turning) {
    const fGroup = document.getElementById('factor-filter-group');
    if (fGroup) fGroup.classList.add('hidden');
  }
  syncInputContainersVisibility();

  const deckBasisGroup = document.getElementById('deck-basis-group');
  if (deckBasisGroup) deckBasisGroup.classList.toggle('hidden', !showDeckBasis);

  const pairOrderGroup = document.getElementById('pair-order-group');
  if (pairOrderGroup) {
    pairOrderGroup.classList.toggle('hidden', !showPairOrder);
    updatePairPreviewText();
  }

  document.getElementById('random-orient-sub-group').classList.toggle('hidden', activeOrient !== 'random');

  const showTop = activeOrient === 'fixed_both' || activeOrient === 'fixed_top';
  const showFront = activeOrient === 'fixed_both' || activeOrient === 'fixed_front';
  const showViewAngle = activeOrient !== 'random';

  document.getElementById('fixed-top-group').classList.toggle('hidden', !showTop);
  document.getElementById('fixed-front-group').classList.toggle('hidden', !showFront);
  document.getElementById('fixed-view-group').classList.toggle('hidden', !showViewAngle);
  document.getElementById('endless-counter-group').classList.toggle('hidden', turning || sessionMode !== 'endless');

  if (typeof updateTurningModeUI === 'function') {
    updateTurningModeUI();
  }

  saveSettings();
  completedCount = 0;
  orientationDeck = shuffleArray(ALL_24_ORIENTATIONS);
  buildDeck();
  startTurn();
}

function onInputModeChange() {
  const mode = document.getElementById('input-mode').value;
  const input = document.getElementById('answer-input');
  syncInputContainersVisibility();
  input.placeholder = mode === 'number' ? 'Enter number...' : 'Enter word...';
  input.value = '';
  if (isFindOnCubeMode() || isTraceMode()) updatePromptLabel();
  else focusInputIfDesktop();
}

function pickDistinctPiecesFromPool(candidateSlots, count, existingUsedPieces = null) {
  if (count <= 0) return [];
  const shuffled = shuffleArray(candidateSlots);
  const picked = [];
  const usedPieces = existingUsedPieces || new Set();
  for (const idx of shuffled) {
    const pid = typeof getPhysicalPieceId === 'function' ? getPhysicalPieceId(idx) : idx;
    if (usedPieces.has(pid)) continue;
    usedPieces.add(pid);
    picked.push(idx);
    if (picked.length === count) break;
  }
  return picked;
}

function pickStartSlotsForTrace(pool) {
  const { reqC, reqE, reqAny } = typeof getTraceCounts === 'function'
    ? getTraceCounts()
    : { reqC: 0, reqE: 0, reqAny: 1 };

  const usedPieces = new Set();
  const corners = pickDistinctPiecesFromPool(pool.corners, reqC, usedPieces);
  const edges = pickDistinctPiecesFromPool(pool.edges, reqE, usedPieces);

  if (reqAny > 0) {
    const remCornerSlots = pool.corners.filter(idx => !usedPieces.has(getPhysicalPieceId(idx)));
    const remEdgeSlots = pool.edges.filter(idx => !usedPieces.has(getPhysicalPieceId(idx)));
    const combinedRem = shuffleArray([...remCornerSlots, ...remEdgeSlots]);

    for (const idx of combinedRem) {
      if ((corners.length + edges.length) >= (reqC + reqE + reqAny)) break;
      const pid = getPhysicalPieceId(idx);
      if (usedPieces.has(pid)) continue;
      if (STICKERS[idx].type === 'corner' && corners.length >= 8) continue;
      if (STICKERS[idx].type === 'edge' && edges.length >= 12) continue;
      usedPieces.add(pid);
      if (STICKERS[idx].type === 'corner') corners.push(idx);
      else edges.push(idx);
    }
  }

  const combined = [...corners, ...edges];
  if (combined.length === 0 && pool.items.length > 0) {
    return [pool.items[Math.floor(Math.random() * pool.items.length)]];
  }
  return combined;
}

function buildRandomTwoFromPools(poolA, poolB) {
  const a = poolA[Math.floor(Math.random() * poolA.length)];
  const bCandidates = poolB.filter(x => x !== a);
  const b = bCandidates[Math.floor(Math.random() * bCandidates.length)];
  return [a, b];
}

function pickStartSlotsForFilter(filter, pool) {
  if (isTraceMode()) return pickStartSlotsForTrace(pool);
  if (filter === 'pair') return buildRandomTwoFromPools(pool.corners, pool.edges);
  return [pool.items[Math.floor(Math.random() * pool.items.length)]];
}

function buildDeck() {
  const filter = document.getElementById('piece-filter').value;
  const pool = getPoolForPieceAndRules(filter, factorFilterEnabled, factorRules);

  if (isTraceMode()) {
    const { reqC, reqE, reqAny } = typeof getTraceCounts === 'function'
      ? getTraceCounts()
      : { reqC: 0, reqE: 0, reqAny: 1 };
    if (reqC + reqE + reqAny === 1) {
      const base = reqC === 1 ? pool.corners : (reqE === 1 ? pool.edges : pool.items);
      deckQueue = shuffleArray(base).map(idx => [idx]);
    } else {
      const deckSize = Math.max(12, Math.min(24, Math.max(pool.distinctCorners, pool.distinctEdges)));
      deckQueue = Array.from({ length: deckSize }, () => pickStartSlotsForTrace(pool));
    }
  } else if (filter === 'pair') {
    const corners = shuffleArray(pool.corners);
    const edges = shuffleArray(pool.edges);
    const len = Math.min(corners.length, edges.length);
    deckQueue = [];
    for (let i = 0; i < len; i++) deckQueue.push([corners[i], edges[i]]);
  } else {
    deckQueue = shuffleArray(pool.items).map(idx => [idx]);
  }
  deckTotal = deckQueue.length;
}

function findSlotHoldingActualNumber(targetNumber) {
  for (let idx = 0; idx < 54; idx++) {
    if (STICKERS[idx].type === 'center') continue;
    if (getActualStickerData(idx).number === targetNumber) return idx;
  }
  return -1;
}

function updateStatusBar() {
  const bar = document.getElementById('status-bar');
  if (typeof isTurningMode === 'function' && isTurningMode()) {
    bar.textContent = '';
    return;
  }
  const sessionMode = document.getElementById('session-mode').value;
  const showCounter = document.getElementById('show-counter').value;

  if (sessionMode === 'deck') {
    bar.textContent = `Completed: ${completedCount} / ${deckTotal}`;
  } else {
    bar.textContent = showCounter === 'show' ? `Completed: ${completedCount}` : '';
  }
}

function setBasisFromTopFront(topIdx, frontIdx) {
  const U = FACES[topIdx].normal;
  const F = FACES[frontIdx].normal;
  const R = [U[1]*F[2] - U[2]*F[1], U[2]*F[0] - U[0]*F[2], U[0]*F[1] - U[1]*F[0]];
  window.fixedBasis = { R, U, F };
}

function applyFixedViewAngle() {
  const viewAngle = document.getElementById('fixed-view-angle').value;
  if (viewAngle === 'front_right') {
    rotX = 0.45; rotY = -0.58; rotZ = 0;
  } else if (viewAngle === 'front_left') {
    rotX = 0.45; rotY = 0.58; rotZ = 0;
  } else {
    rotX = 0.30 + Math.random() * 0.36;
    const sideSign = Math.random() < 0.5 ? -1 : 1;
    rotY = sideSign * (0.34 + Math.random() * 0.44);
    rotZ = (Math.random() - 0.5) * 0.36;
  }
}

function applyChosenOrientation(display, orientMode) {
  let topIdx, frontIdx;
  if (orientMode === 'fixed_both') {
    topIdx = parseInt(document.getElementById('top-prime').value, 10);
    frontIdx = parseInt(document.getElementById('front-prime').value, 10);
    if (!areAdjacentFaces(topIdx, frontIdx)) {
      syncAdjacentFrontOptions(false);
      frontIdx = parseInt(document.getElementById('front-prime').value, 10);
    }
    setBasisFromTopFront(topIdx, frontIdx);
    applyFixedViewAngle();
  } else if (orientMode === 'fixed_top') {
    topIdx = parseInt(document.getElementById('top-prime').value, 10);
    const validFronts = [0, 1, 2, 3, 4, 5].filter(i => areAdjacentFaces(topIdx, i));
    frontIdx = validFronts[Math.floor(Math.random() * validFronts.length)];
    setBasisFromTopFront(topIdx, frontIdx);
    applyFixedViewAngle();
  } else if (orientMode === 'fixed_front') {
    frontIdx = parseInt(document.getElementById('front-prime').value, 10);
    const validTops = [0, 1, 2, 3, 4, 5].filter(i => areAdjacentFaces(frontIdx, i));
    topIdx = validTops[Math.floor(Math.random() * validTops.length)];
    setBasisFromTopFront(topIdx, frontIdx);
    applyFixedViewAngle();
  } else {
    const randOrder = document.getElementById('random-orient-order').value;
    if (randOrder === 'deck24') {
      if (orientationDeck.length === 0) orientationDeck = shuffleArray(ALL_24_ORIENTATIONS);
      [topIdx, frontIdx] = orientationDeck.pop();
      setBasisFromTopFront(topIdx, frontIdx);
      const signY = Math.random() < 0.5 ? -1 : 1;
      rotX = 0.44 + (Math.random() - 0.5) * 0.14;
      rotY = signY * (0.55 + (Math.random() - 0.5) * 0.2);
      rotZ = (Math.random() - 0.5) * 0.25;
    } else {
      topIdx = Math.floor(Math.random() * 6);
      const validFronts = [0, 1, 2, 3, 4, 5].filter(i => areAdjacentFaces(topIdx, i));
      frontIdx = validFronts[Math.floor(Math.random() * validFronts.length)];
      if (display === 'nocenters_header') {
        setBasisFromTopFront(topIdx, frontIdx);
        rotX = 0.45; rotY = -0.58; rotZ = 0;
      } else {
        window.fixedBasis = null;
        const signX = Math.random() < 0.5 ? 1 : -1;
        const signY = Math.random() < 0.5 ? 1 : -1;
        rotX = signX * (0.42 + Math.random() * 0.22);
        rotY = signY * (0.55 + Math.random() * 0.35);
        rotZ = Math.random() * Math.PI * 2;
      }
    }
  }
  if (typeof syncViewMatrixFromEuler === 'function') syncViewMatrixFromEuler();

  const banner = document.getElementById('orientation-banner');
  banner.textContent = display === 'nocenters_header'
    ? `Top: ${FACES[topIdx].prime}   |   Front: ${FACES[frontIdx].prime}`
    : '';
}

function getEligibleAnswers() {
  if (requiredAnswers.length === 0) return [];
  if (isTraceMode()) {
    const eligible = [];
    const firstCorner = requiredAnswers.find(a => a.pieceType === 'corner');
    const firstEdge = requiredAnswers.find(a => a.pieceType === 'edge');
    if (firstCorner) eligible.push(firstCorner);
    if (firstEdge) eligible.push(firstEdge);
    return eligible;
  }
  return eitherOrderMode ? requiredAnswers : [requiredAnswers[0]];
}

function buildRequiredAnswersForTurn(slots) {
  const display = document.getElementById('display-mode').value;
  const scramTarget = document.getElementById('scramble-target').value;
  eitherOrderMode = false;

  if (isTraceMode()) {
    const endSlots = traceState.stepPositions[traceState.sequence.length] || [];
    if (endSlots.length === 1) {
      const s = STICKERS[endSlots[0]];
      return [{
        slotIdx: endSlots[0],
        pieceType: s.type,
        typeOrder: 1,
        typeTotal: 1,
        kind: 'Destination',
        label: 'Enter destination sticker or tap it',
        number: s.number,
        word: s.word
      }];
    }
    return endSlots.map((destIdx, i) => {
      const s = STICKERS[destIdx];
      const meta = traceState.stickerMeta[i] || { pieceType: s.type, typeOrder: 1, typeTotal: 1 };
      const tag = getTraceTagForItem(i);
      return {
        slotIdx: destIdx,
        pieceType: meta.pieceType,
        typeOrder: meta.typeOrder,
        typeTotal: meta.typeTotal,
        kind: tag,
        label: tag,
        number: s.number,
        word: s.word
      };
    });
  }

  if (slots.length === 1) {
    const slotIdx = slots[0];
    const solvedSlot = STICKERS[slotIdx];
    if (display === 'full_scrambled') {
      const actualData = getActualStickerData(slotIdx);
      if (scramTarget === 'solved') {
        return [{ slotIdx, kind: 'Solved', label: 'Solved Position Sticker', number: solvedSlot.number, word: solvedSlot.word }];
      } else if (scramTarget === 'actual') {
        return [{ slotIdx, kind: 'Actual', label: 'Actual Scrambled Sticker', number: actualData.number, word: actualData.word }];
      } else if (scramTarget === 'actual_solved') {
        return [
          { slotIdx, kind: 'Actual', label: 'Step 1 of 2: Actual Scrambled Sticker', number: actualData.number, word: actualData.word },
          { slotIdx, kind: 'Solved', label: 'Step 2 of 2: Solved Position Sticker', number: solvedSlot.number, word: solvedSlot.word }
        ];
      } else {
        return [
          { slotIdx, kind: 'Solved', label: 'Step 1 of 2: Solved Position Sticker', number: solvedSlot.number, word: solvedSlot.word },
          { slotIdx, kind: 'Actual', label: 'Step 2 of 2: Actual Scrambled Sticker', number: actualData.number, word: actualData.word }
        ];
      }
    }
    return [{ slotIdx, kind: 'Solved', label: 'Identify the highlighted sticker', number: solvedSlot.number, word: solvedSlot.word }];
  }

  const [cornerIdx, edgeIdx] = slots;
  const cornerSolved = STICKERS[cornerIdx];
  const edgeSolved = STICKERS[edgeIdx];

  if (display !== 'full_scrambled' || scramTarget === 'solved' || scramTarget === 'actual') {
    eitherOrderMode = true;
    const isActual = display === 'full_scrambled' && scramTarget === 'actual';
    const cData = isActual ? getActualStickerData(cornerIdx) : cornerSolved;
    const eData = isActual ? getActualStickerData(edgeIdx) : edgeSolved;
    const prefix = display === 'full_scrambled' ? (isActual ? 'Actual ' : 'Solved ') : '';

    return [
      { slotIdx: cornerIdx, kind: `${prefix}Corner`, label: `${prefix}Corner Sticker`, number: cData.number, word: cData.word },
      { slotIdx: edgeIdx,   kind: `${prefix}Edge`,   label: `${prefix}Edge Sticker`,   number: eData.number, word: eData.word }
    ];
  }

  const cornerActual = getActualStickerData(cornerIdx);
  const edgeActual = getActualStickerData(edgeIdx);

  const pieces = pairPieceOrder === 'corner_edge'
    ? [
        { name: 'Corner', slotIdx: cornerIdx, solved: cornerSolved, actual: cornerActual },
        { name: 'Edge',   slotIdx: edgeIdx,   solved: edgeSolved,   actual: edgeActual }
      ]
    : [
        { name: 'Edge',   slotIdx: edgeIdx,   solved: edgeSolved,   actual: edgeActual },
        { name: 'Corner', slotIdx: cornerIdx, solved: cornerSolved, actual: cornerActual }
      ];

  const states = scramTarget === 'actual_solved'
    ? [{ key: 'actual', label: 'Actual' }, { key: 'solved', label: 'Solved' }]
    : [{ key: 'solved', label: 'Solved' }, { key: 'actual', label: 'Actual' }];

  const list = [];
  if (pairGroupBy === 'piece') {
    for (const p of pieces) {
      for (const st of states) {
        const d = p[st.key];
        list.push({ slotIdx: p.slotIdx, kind: `${st.label} ${p.name}`, label: `${st.label} ${p.name} Sticker`, number: d.number, word: d.word });
      }
    }
  } else {
    for (const st of states) {
      for (const p of pieces) {
        const d = p[st.key];
        list.push({ slotIdx: p.slotIdx, kind: `${st.label} ${p.name}`, label: `${st.label} ${p.name} Sticker`, number: d.number, word: d.word });
      }
    }
  }

  return list.map((item, i) => ({ ...item, label: `Step ${i + 1} of 4: ${item.label}` }));
}

function ensureRevealControl() {
  const promptEl = document.getElementById('prompt-label');
  if (!promptEl || document.getElementById('reveal-answer-wrap')) return;
  const wrap = document.createElement('div');
  wrap.id = 'reveal-answer-wrap';
  wrap.style.cssText = 'margin-top: 2px; text-align: center;';
  wrap.innerHTML = `<button type="button" id="reveal-answer-btn" onclick="revealAnswer()" style="background:none; border:none; color:var(--muted); opacity:0.65; font-size:0.76rem; text-decoration:underline; cursor:pointer; padding:2px 8px;">Reveal</button>`;
  promptEl.parentNode.insertBefore(wrap, promptEl.nextSibling);
}

function setRevealButtonVisible(visible) {
  ensureRevealControl();
  const wrap = document.getElementById('reveal-answer-wrap');
  if (wrap) wrap.classList.toggle('hidden', !visible);
}

function revealAnswer() {
  if (turnLocked || requiredAnswers.length === 0) return;
  turnLocked = true;
  setRevealButtonVisible(false);

  const allAnswers = [...completedTurnAnswers, ...requiredAnswers];
  for (const ans of requiredAnswers) {
    if (!foundSlotsThisTurn.includes(ans.slotIdx)) {
      foundSlotsThisTurn.push(ans.slotIdx);
    }
  }
  requiredAnswers = [];
  draw();

  const feedback = document.getElementById('feedback');
  feedback.style.color = 'var(--muted)';
  const summary = allAnswers.map(a => `${allAnswers.length > 1 ? a.kind + ': ' : ''}${a.number} (${a.word})`).join(' | ');

  if (isTraceMode() && traceState.active) {
    feedback.textContent = `Answer: ${summary}`;
    const flow = document.getElementById('trace-review-flow')?.value || 'end_first';
    const startStep = flow === 'step_first' ? 1 : traceState.sequence.length;
    enterTraceReviewMode(startStep, flow === 'step_first');
  } else {
    feedback.textContent = `Answer: ${summary}`;
    setTimeout(startTurn, 1300);
  }
}

function startTurn() {
  turnLocked = false;
  completedTurnAnswers = [];
  foundSlotsThisTurn = [];
  traceState.active = false;
  traceState.reviewing = false;
  const revBar = document.getElementById('trace-review-bar');
  if (revBar) revBar.classList.add('hidden');

  const input = document.getElementById('answer-input');
  input.value = '';
  document.getElementById('feedback').textContent = '';

  const display = document.getElementById('display-mode').value;
  const orientMode = document.getElementById('orientation-mode').value;

  if (display === 'centers6') {
    visibleCenters = [0, 1, 2, 3, 4, 5];
  } else if (display === 'centers2') {
    const c1 = Math.floor(Math.random() * 6);
    const adj = [0, 1, 2, 3, 4, 5].filter(i => areAdjacentFaces(c1, i));
    visibleCenters = [c1, adj[Math.floor(Math.random() * adj.length)]];
  } else {
    visibleCenters = [];
  }

  if (typeof isTurningMode === 'function' && isTurningMode()) {
    targetSlotIndices = [];
    requiredAnswers = [];
    setRevealButtonVisible(false);
    document.getElementById('prompt-label').textContent = '';
    updateStatusBar();
    applyChosenOrientation(display, orientMode);
    if (typeof initTurnModeSession === 'function') {
      initTurnModeSession();
    }
    return;
  }

  const sessionMode = document.getElementById('session-mode').value;
  const pieceFilter = document.getElementById('piece-filter').value;
  const scramTarget = document.getElementById('scramble-target').value;
  const deckBasisEl = document.getElementById('deck-basis');
  const deckTracksActual = sessionMode === 'deck' && display === 'full_scrambled' && deckBasisEl && deckBasisEl.value === 'actual';

  if (sessionMode === 'deck' && deckQueue.length === 0) {
    turnLocked = true;
    setRevealButtonVisible(false);
    document.getElementById('status-bar').textContent = `Completed: ${completedCount} / ${deckTotal} — Finished!`;
    document.getElementById('prompt-label').textContent = 'All items in this set completed!';
    document.getElementById('feedback').style.color = 'var(--good)';
    document.getElementById('feedback').innerHTML = `<button class="btn btn-primary" onclick="onSettingsChange()">Restart Deck</button>`;
    return;
  }

  if (display === 'full_scrambled') scrambleCube();
  else resetCubeColors();

  if (sessionMode === 'deck') {
    const deckItem = deckQueue.pop();
    targetSlotIndices = deckTracksActual
      ? deckItem.map(origIdx => findSlotHoldingActualNumber(STICKERS[origIdx].number))
      : deckItem;
  } else {
    const poolInfo = getPoolForPieceAndRules(pieceFilter, factorFilterEnabled, factorRules);
    const chosen = pickStartSlotsForFilter(pieceFilter, poolInfo);
    targetSlotIndices = (display === 'full_scrambled' && scramTarget === 'actual')
      ? chosen.map(origIdx => findSlotHoldingActualNumber(STICKERS[origIdx].number))
      : chosen;
  }
  updateStatusBar();
  applyChosenOrientation(display, orientMode);

  if (isTraceMode()) {
    const minLen = document.getElementById('trace-len-min')?.value || 2;
    const maxLen = document.getElementById('trace-len-max')?.value || 4;
    const activeOnly = document.getElementById('trace-active-only')?.value === 'active_only';
    const seq = generateTurnSequence(minLen, maxLen, targetSlotIndices, activeOnly);
    buildTraceHistory(targetSlotIndices, currentColors, seq);
  }

  requiredAnswers = buildRequiredAnswersForTurn(targetSlotIndices);
  setRevealButtonVisible(true);

  updatePromptLabel();
  draw();
  if (typeof isListening !== 'undefined' && !isListening && !isFindOnCubeMode()) focusInputIfDesktop();
}

function formatPromptValue(ans) {
  const fmt = document.getElementById('input-mode').value;
  return fmt === 'number' ? String(ans.number) : ans.word;
}

function formatTraceSequenceHtml(sequence) {
  const chunkSize = Math.max(0, parseInt(document.getElementById('trace-chunk-size')?.value, 10) || 0);
  const syllables = sequence.map(m => m.syllable);
  if (chunkSize === 0) {
    // Wrap each syllable in an inline-block span so long unspaced sequences wrap cleanly at syllable boundaries
    return syllables.map(syl => `<span style="display:inline-block;">${syl}</span>`).join('');
  }
  const chunks = [];
  for (let i = 0; i < syllables.length; i += chunkSize) {
    chunks.push(syllables.slice(i, i + chunkSize).join(''));
  }
  return chunks.map(c => `<span style="display:inline-block;">${c}</span>`).join(' ');
}

function updatePromptLabel() {
  const labelEl = document.getElementById('prompt-label');
  if (requiredAnswers.length === 0) return;

  if (isTraceMode() && traceState.active) {
    const seqHtml = formatTraceSequenceHtml(traceState.sequence);
    const startCue = getTraceCueSummaryForStep(0);
    const eligible = getEligibleAnswers();
    const nextHint = eligible.map(a => a.kind).join(' or ');
    const remTag = requiredAnswers.length > 1 ? ` (${requiredAnswers.length} left)` : '';

    labelEl.innerHTML = `
      ${startCue ? `<div style="font-size:0.84rem; color:var(--muted); margin-bottom:2px; line-height:1.35;">Start: <strong style="color:var(--text);">${startCue}</strong></div>` : ''}
      <div style="font-size:1.3rem; font-weight:800; letter-spacing:0.06em; color:var(--accent); margin:2px auto; max-width:100%; line-height:1.4; word-spacing:0.22em;">${seqHtml}</div>
      <div style="font-size:0.82rem; color:var(--muted);">Next: <strong>${nextHint}</strong>${remTag}</div>
    `;
    return;
  }

  if (isFindOnCubeMode()) {
    const display = document.getElementById('display-mode').value;
    const scramTarget = document.getElementById('scramble-target').value;
    const contextTag = display === 'full_scrambled'
      ? (scramTarget === 'actual' ? ' (Actual)' : scramTarget === 'solved' ? ' (Solved)' : '')
      : '';

    if (eitherOrderMode && requiredAnswers.length === 2) {
      const a = formatPromptValue(requiredAnswers[0]);
      const b = formatPromptValue(requiredAnswers[1]);
      labelEl.innerHTML = `Tap${contextTag}: <strong style="color:var(--accent); font-size:1.15em;">${a}</strong> &amp; <strong style="color:var(--accent); font-size:1.15em;">${b}</strong>`;
    } else if (eitherOrderMode && requiredAnswers.length === 1) {
      const rem = formatPromptValue(requiredAnswers[0]);
      labelEl.innerHTML = `Remaining${contextTag}: <strong style="color:var(--accent); font-size:1.15em;">${rem}</strong>`;
    } else {
      const ans = requiredAnswers[0];
      const val = formatPromptValue(ans);
      const stepPrefix = ans.label.startsWith('Step ') ? `${ans.label.split(':')[0]} (${ans.kind}): ` : `Tap${contextTag}: `;
      labelEl.innerHTML = `${stepPrefix}<strong style="color:var(--accent); font-size:1.15em;">${val}</strong>`;
    }
    return;
  }

  if (eitherOrderMode) {
    if (requiredAnswers.length === 2) {
      const display = document.getElementById('display-mode').value;
      const scramTarget = document.getElementById('scramble-target').value;
      const prefix = display === 'full_scrambled' ? (scramTarget === 'actual' ? 'Actual ' : 'Solved ') : '';
      labelEl.textContent = `Step 1 of 2: Enter ${prefix}Corner or ${prefix}Edge`;
    } else {
      labelEl.textContent = `Step 2 of 2: Enter ${requiredAnswers[0].label}`;
    }
  } else {
    labelEl.textContent = requiredAnswers[0].label;
  }
}

function handleSolvedAnswerMatch(matched) {
  const feedback = document.getElementById('feedback');
  completedTurnAnswers.push(matched);
  if (!foundSlotsThisTurn.includes(matched.slotIdx)) {
    foundSlotsThisTurn.push(matched.slotIdx);
  }
  draw();

  if (requiredAnswers.length > 0) {
    feedback.style.color = 'var(--good)';
    feedback.textContent = `Got ${matched.kind}: ${matched.number} (${matched.word})!`;
    updatePromptLabel();
    if (!isFindOnCubeMode()) focusInputIfDesktop();
    return;
  }

  turnLocked = true;
  setRevealButtonVisible(false);
  completedCount++;
  updateStatusBar();
  feedback.style.color = 'var(--good)';
  const summary = completedTurnAnswers.map(a => `${a.number} (${a.word})`).join(' → ');

  if (isTraceMode() && traceState.active) {
    feedback.textContent = `Correct! ${summary}`;
    const flow = document.getElementById('trace-review-flow')?.value || 'end_first';
    const startStep = flow === 'step_first' ? 1 : traceState.sequence.length;
    enterTraceReviewMode(startStep, flow === 'step_first');
  } else {
    feedback.textContent = `${isFindOnCubeMode() ? 'Found' : 'Correct'}! ${summary}`;
    setTimeout(startTurn, 750);
  }
}

function handleStickerTap(tappedSlotIdx) {
  const canTap = isFindOnCubeMode() || (isTraceMode() && !traceState.reviewing);
  if (!canTap || turnLocked || requiredAnswers.length === 0) return;

  const feedback = document.getElementById('feedback');
  const eligible = getEligibleAnswers();
  const hit = eligible.find(ans => ans.slotIdx === tappedSlotIdx);

  if (hit) {
    const idxInReq = requiredAnswers.indexOf(hit);
    if (idxInReq !== -1) requiredAnswers.splice(idxInReq, 1);
    handleSolvedAnswerMatch(hit);
  } else {
    const outOfOrder = requiredAnswers.find(ans => ans.slotIdx === tappedSlotIdx);
    const display = document.getElementById('display-mode').value;
    const scramTarget = document.getElementById('scramble-target').value;
    const tappedInfo = (!isTraceMode() && display === 'full_scrambled' && scramTarget === 'actual')
      ? getActualStickerData(tappedSlotIdx)
      : STICKERS[tappedSlotIdx];

    if (typeof flashWrongTapOnCube === 'function') {
      flashWrongTapOnCube(tappedSlotIdx);
    }
    feedback.style.color = 'var(--bad)';
    feedback.textContent = outOfOrder
      ? `That's ${outOfOrder.kind} — answer ${eligible.map(a => a.kind).join(' or ')} first!`
      : `That's ${tappedInfo.number} (${tappedInfo.word}) — try again!`;
  }
}

// Self-Healing Init
function initApp() {
  ensureDynamicUI();
  configureMobileInputSuppression();
  populateOrientationDropdowns();
  buildQwertyKeyboard();
  loadSettings();
  onMirrorSliderChange();
  onInputModeChange();
  onSettingsChange();
}

(async function bootstrap() {
  const v = Date.now();
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = `${src}?v=${v}`;
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  await loadScript('data.js');
  await loadScript('render.js');
  await loadScript('ui.js');
  await loadScript('input.js');
  await loadScript('trace.js');
  await loadScript('turn_mode.js');
  await loadScript('turn_mode_ui.js');
  initApp();
})();
