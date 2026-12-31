// Interactive Turning Mode: WCA/Syllable Converter, Unlimited Undo/Redo, Variance-Weighted Acoustic Classifier, Cross & F2L
const WCA_FACE_FOR_PRIME = { 2: 'U', 13: 'D', 7: 'F', 5: 'B', 3: 'R', 11: 'L' };
const PRIME_FOR_WCA_FACE = { U: 2, D: 13, F: 7, B: 5, R: 3, L: 11 };

const TURN_CONSONANT_ORDER = [
  { c: 'T', prime: 2,  name: 'White' },
  { c: 'R', prime: 3,  name: 'Red' },
  { c: 'B', prime: 5,  name: 'Blue' },
  { c: 'G', prime: 7,  name: 'Green' },
  { c: 'J', prime: 11, name: 'Orange' },
  { c: 'L', prime: 13, name: 'Yellow' }
];

const ALL_VOICE_LABELS = [
  'Ta', 'Ra', 'Ba', 'Ga', 'Ja', 'La',
  'Tu', 'Ru', 'Bu', 'Gu', 'Ju', 'Lu',
  'Ti', 'Ri', 'Bi', 'Gi', 'Ji', 'Li',
  'Go'
];

function isTurningMode() {
  const el = document.getElementById('quiz-mode');
  return el && el.value === 'turn';
}

function moveToSyllable(move) {
  const c = PRIME_TO_TURN_CONSONANT[FACES[move.faceIdx].prime];
  const v = move.turns === 1 ? 'a' : (move.turns === 2 ? 'u' : 'i');
  return c + v;
}

function moveToWCA(move) {
  const letter = WCA_FACE_FOR_PRIME[FACES[move.faceIdx].prime];
  const suffix = move.turns === 1 ? '' : (move.turns === 2 ? '2' : "'");
  return letter + suffix;
}

function formatMoveList(moves, notation) {
  if (!moves || moves.length === 0) return '';
  if (notation === 'wca') return moves.map(moveToWCA).join(' ');
  return moves.map(moveToSyllable).join('');
}

function parseMoveNotationString(rawText) {
  if (!rawText) return [];
  const cleaned = rawText.trim();
  if (!cleaned) return [];

  const hasSyllableVowels = /[TRBGJLtrbgjl][auiAUI]/.test(cleaned);
  const moves = [];

  if (hasSyllableVowels) {
    const regex = /([TRBGJLtrbgjl])\s*([auiAUI])/g;
    let m;
    while ((m = regex.exec(cleaned)) !== null) {
      const cons = m[1].toUpperCase();
      const vow = m[2].toLowerCase();
      const entry = TURN_CONSONANT_ORDER.find(x => x.c === cons);
      if (!entry) continue;
      const faceIdx = FACES.findIndex(f => f.prime === entry.prime);
      const turns = vow === 'a' ? 1 : (vow === 'u' ? 2 : 3);
      moves.push({ faceIdx, turns, syllable: cons + vow });
    }
    return moves;
  }

  const wcaRegex = /([UDFBRRudfbrl])\s*(['’2]?)/g;
  let m;
  while ((m = wcaRegex.exec(cleaned)) !== null) {
    const letter = m[1].toUpperCase();
    const mod = m[2];
    const prime = PRIME_FOR_WCA_FACE[letter];
    if (!prime) continue;
    const faceIdx = FACES.findIndex(f => f.prime === prime);
    const turns = mod === '2' ? 2 : (mod === "'" || mod === '’' ? 3 : 1);
    const cons = PRIME_TO_TURN_CONSONANT[prime];
    const vow = turns === 1 ? 'a' : (turns === 2 ? 'u' : 'i');
    moves.push({ faceIdx, turns, syllable: cons + vow });
  }
  return moves;
}

// ============================================================================
// Variance-Weighted Acoustic Syllable Classifier (v4 compatible)
// ============================================================================
const VOICE_PROFILE_KEY = 'rubiks_prime_acoustic_profile_v4';
let acousticTemplates = {};

function loadAcousticTemplates() {
  try {
    const raw = localStorage.getItem(VOICE_PROFILE_KEY);
    if (raw) acousticTemplates = JSON.parse(raw) || {};
  } catch (e) {
    acousticTemplates = {};
  }
}

function saveAcousticTemplates() {
  try {
    localStorage.setItem(VOICE_PROFILE_KEY, JSON.stringify(acousticTemplates));
  } catch (e) {}
}

function clearAcousticTemplates() {
  acousticTemplates = {};
  try { localStorage.removeItem(VOICE_PROFILE_KEY); } catch (e) {}
}

function computeNormalizedSpectrum(frameSlice, useDelta = false) {
  const numBands = 28;
  const vec = new Array(numBands).fill(0);

  if (useDelta && frameSlice.length >= 2) {
    for (let i = 1; i < frameSlice.length; i++) {
      for (let b = 0; b < numBands; b++) {
        vec[b] += Math.log1p(frameSlice[i][b]) - Math.log1p(frameSlice[i - 1][b]);
      }
    }
    const n = frameSlice.length - 1;
    for (let b = 0; b < numBands; b++) vec[b] /= n;
  } else {
    for (const frame of frameSlice) {
      for (let b = 0; b < numBands; b++) {
        vec[b] += Math.log1p(frame[b]);
      }
    }
    const n = frameSlice.length || 1;
    let mean = 0;
    for (let b = 0; b < numBands; b++) {
      vec[b] /= n;
      mean += vec[b];
    }
    mean /= numBands;
    for (let b = 0; b < numBands; b++) vec[b] -= mean;
  }

  let norm = 0;
  for (let b = 0; b < numBands; b++) norm += vec[b] * vec[b];
  norm = Math.sqrt(norm) || 1;
  for (let b = 0; b < numBands; b++) vec[b] /= norm;
  return vec;
}

function extractSyllableFingerprint(rawFrames) {
  if (!rawFrames || rawFrames.length < 7) return null;

  const energies = rawFrames.map(f => f.reduce((s, v) => s + v, 0));
  const peak = Math.max(...energies);
  if (peak < 25) return null;

  let onsetIdx = 0;
  while (onsetIdx < rawFrames.length - 5 && energies[onsetIdx] < peak * 0.22) onsetIdx++;
  const start = Math.max(0, onsetIdx - 1);

  let end = rawFrames.length - 1;
  while (end > start + 5 && energies[end] < peak * 0.20) end--;

  const active = rawFrames.slice(start, end + 1);
  if (active.length < 6) return null;

  const burstFrames = active.slice(0, 3);
  const transFrames = active.slice(1, Math.min(active.length, 6));
  const vowelStart = Math.min(active.length - 2, Math.max(3, Math.floor(active.length * 0.38)));
  const vowelFrames = active.slice(vowelStart);

  return {
    burst: computeNormalizedSpectrum(burstFrames, false),
    trans: computeNormalizedSpectrum(transFrames, false),
    delta: computeNormalizedSpectrum(transFrames, true),
    vowel: computeNormalizedSpectrum(vowelFrames, false)
  };
}

// Variance-weighted Z-score distance across a class's recorded templates
// Automatically emphasizes frequency bands where your voice is consistent and ignores noisy bands
function scoreAgainstClassTemplates(testVec, templateVecs) {
  const dim = testVec.length;
  const k = templateVecs.length;
  if (k === 0) return -Infinity;

  // Compute class mean per frequency band
  const mean = new Array(dim).fill(0);
  for (const v of templateVecs) {
    for (let b = 0; b < dim; b++) mean[b] += v[b];
  }
  for (let b = 0; b < dim; b++) mean[b] /= k;

  // Compute per-band variance (with floor so single-sample classes still work smoothly)
  const invVar = new Array(dim).fill(1);
  if (k >= 2) {
    for (let b = 0; b < dim; b++) {
      let sq = 0;
      for (const v of templateVecs) {
        const d = v[b] - mean[b];
        sq += d * d;
      }
      const variance = sq / (k - 1);
      invVar[b] = 1 / (variance + 0.012);
    }
  } else {
    for (let b = 0; b < dim; b++) invVar[b] = 1 / 0.02;
  }

  // Distance to class centroid + nearest individual template (handles multi-pronunciation like "ah" + "uh"!)
  let centroidDist = 0;
  let weightSum = 0;
  for (let b = 0; b < dim; b++) {
    const d = testVec[b] - mean[b];
    centroidDist += d * d * invVar[b];
    weightSum += invVar[b];
  }
  const normCentroidDist = centroidDist / (weightSum || 1);

  let minSampleDist = Infinity;
  for (const v of templateVecs) {
    let sDist = 0;
    for (let b = 0; b < dim; b++) {
      const d = testVec[b] - v[b];
      sDist += d * d * invVar[b];
    }
    const normSDist = sDist / (weightSum || 1);
    if (normSDist < minSampleDist) minSampleDist = normSDist;
  }

  // Blend nearest-template distance (70%, critical for dual "ah"/"uh" pronunciations) + centroid distance (30%)
  const blendedDist = 0.70 * minSampleDist + 0.30 * normCentroidDist;
  return Math.exp(-blendedDist * 18); // Convert distance to clean 0..1 similarity score
}

function classifySyllableFingerprint(fp) {
  if (!fp || !fp.vowel || !fp.burst) return null;

  const trainedEntries = Object.entries(acousticTemplates).filter(([, arr]) => Array.isArray(arr) && arr.length > 0);
  if (trainedEntries.length === 0) return null;

  let bestLabel = null;
  let bestScore = -Infinity;

  for (const [label, samples] of trainedEntries) {
    const validSamples = samples.filter(t => t && t.burst && t.vowel);
    if (validSamples.length === 0) continue;

    const sBurst = scoreAgainstClassTemplates(fp.burst, validSamples.map(t => t.burst));
    const sTrans = scoreAgainstClassTemplates(fp.trans, validSamples.map(t => t.trans));
    const sDelta = scoreAgainstClassTemplates(fp.delta, validSamples.map(t => t.delta || t.trans));
    const sVowel = scoreAgainstClassTemplates(fp.vowel, validSamples.map(t => t.vowel));

    // Weight Consonant Burst + Transition + Delta at 62% and Vowel at 38%
    const totalScore = 0.30 * sBurst + 0.17 * sTrans + 0.15 * sDelta + 0.38 * sVowel;
    if (totalScore > bestScore) {
      bestScore = totalScore;
      bestLabel = label;
    }
  }

  if (!bestLabel || bestScore < 0.35) return null;
  return { label: bestLabel, confidence: bestScore };
}

// ============================================================================
// Turning Mode Core State & Actions
// ============================================================================
let turnModeState = {
  startColors: [],
  scrambleMoves: [],
  appliedMoves: [],
  redoStack: [],
  bufferedMoves: [],
  animQueue: [],
  isPlayingAnim: false
};

let turnModeAnimRaf = null;

function cancelTurnModeAnim() {
  if (turnModeAnimRaf) {
    cancelAnimationFrame(turnModeAnimRaf);
    turnModeAnimRaf = null;
  }
  window.activeTurnAnim = null;
  turnModeState.isPlayingAnim = false;
  turnModeState.animQueue = [];
}

function recomputeBoardFromHistory() {
  let colors = [...turnModeState.startColors];
  for (const m of turnModeState.appliedMoves) {
    colors = applyMoveToMapping(colors, m.faceIdx, m.turns);
  }
  return colors;
}

function initTurnModeSession(customSetupMoves = null) {
  cancelTurnModeAnim();
  const startType = document.getElementById('tm-start-mode')?.value || 'solved';
  let colors = STICKERS.map(s => s.faceIdx);
  let scrambleMoves = [];

  if (startType === 'scramble') {
    scrambleMoves = generateTurnSequence(20, 22);
    for (const m of scrambleMoves) {
      colors = applyMoveToMapping(colors, m.faceIdx, m.turns);
    }
  } else if (startType === 'custom' && Array.isArray(customSetupMoves)) {
    scrambleMoves = [...customSetupMoves];
    for (const m of scrambleMoves) {
      colors = applyMoveToMapping(colors, m.faceIdx, m.turns);
    }
  }

  turnModeState = {
    startColors: [...colors],
    scrambleMoves,
    appliedMoves: [],
    redoStack: [],
    bufferedMoves: [],
    animQueue: [],
    isPlayingAnim: false
  };
  currentColors = [...colors];
  updateTurningModeUI();
  draw();
}

function applyCustomSetupFromInput() {
  const inp = document.getElementById('tm-custom-setup-input');
  if (!inp) return;
  const moves = parseMoveNotationString(inp.value);
  const fb = document.getElementById('tm-feedback');
  if (moves.length === 0) {
    if (fb) { fb.style.color = 'var(--bad)'; fb.textContent = 'No valid turns found in setup input.'; }
    return;
  }
  initTurnModeSession(moves);
  if (fb) { fb.style.color = 'var(--good)'; fb.textContent = `Loaded ${moves.length} setup move${moves.length === 1 ? '' : 's'}.`; }
}

function enqueueTurnModeAnimations(steps) {
  const animOn = document.getElementById('tm-anim')?.value !== 'off';
  if (!animOn) {
    for (const step of steps) {
      currentColors = [...step.afterColors];
    }
    updateTurningModeUI();
    draw();
    return;
  }

  turnModeState.animQueue.push(...steps);
  if (!turnModeState.isPlayingAnim) {
    playNextTurnModeAnim();
  }
}

function playNextTurnModeAnim() {
  if (turnModeState.animQueue.length === 0) {
    turnModeState.isPlayingAnim = false;
    window.activeTurnAnim = null;
    updateTurningModeUI();
    draw();
    return;
  }

  turnModeState.isPlayingAnim = true;
  const step = turnModeState.animQueue.shift();
  const { move, dir, beforeColors, afterColors } = step;
  currentColors = [...beforeColors];

  const baseAngle = move.turns === 2 ? Math.PI : (move.turns === 1 ? Math.PI / 2 : -Math.PI / 2);
  const targetAngle = dir * baseAngle;
  const duration = move.turns === 2 ? 260 : 190;
  const startTime = performance.now();

  function tick(now) {
    const rawT = Math.min(1, (now - startTime) / duration);
    const eased = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
    if (rawT < 1) {
      window.activeTurnAnim = { faceIdx: move.faceIdx, angleCW: targetAngle * eased, sourceStep: 0 };
      draw();
      turnModeAnimRaf = requestAnimationFrame(tick);
    } else {
      window.activeTurnAnim = null;
      currentColors = [...afterColors];
      updateTurningModeUI();
      draw();
      turnModeAnimRaf = requestAnimationFrame(playNextTurnModeAnim);
    }
  }

  turnModeAnimRaf = requestAnimationFrame(tick);
}

function handleTurnModeInput(move) {
  if (!isTurningMode()) return;
  const execMode = document.getElementById('tm-exec-mode')?.value || 'immediate';
  const startType = document.getElementById('tm-start-mode')?.value || 'solved';
  const customInput = document.getElementById('tm-custom-setup-input');

  if (startType === 'custom' && document.activeElement === customInput) {
    customInput.value += moveToSyllable(move);
    return;
  }

  if (execMode === 'buffered') {
    turnModeState.bufferedMoves.push(move);
    updateTurningModeUI();
    return;
  }

  // Always derive beforeColors from true history state so overlapping animations never corrupt the cube
  const beforeColors = recomputeBoardFromHistory();
  const afterColors = applyMoveToMapping(beforeColors, move.faceIdx, move.turns);
  turnModeState.appliedMoves.push(move);
  turnModeState.redoStack = [];
  updateTurningModeUI();
  enqueueTurnModeAnimations([{ move, dir: 1, beforeColors, afterColors }]);
}

function deleteBufferedTurn() {
  if (turnModeState.bufferedMoves.length === 0) return;
  turnModeState.bufferedMoves.pop();
  updateTurningModeUI();
}

function applyBufferedTurns() {
  if (turnModeState.bufferedMoves.length === 0) return;
  const batch = [...turnModeState.bufferedMoves];
  turnModeState.bufferedMoves = [];
  const batchMode = document.getElementById('tm-batch-style')?.value || 'step';

  let runningColors = recomputeBoardFromHistory();
  const steps = [];
  for (const m of batch) {
    const before = [...runningColors];
    const after = applyMoveToMapping(before, m.faceIdx, m.turns);
    turnModeState.appliedMoves.push(m);
    steps.push({ move: m, dir: 1, beforeColors: before, afterColors: after });
    runningColors = after;
  }
  turnModeState.redoStack = [];
  updateTurningModeUI();

  if (batchMode === 'instant') {
    cancelTurnModeAnim();
    currentColors = [...runningColors];
    draw();
  } else {
    enqueueTurnModeAnimations(steps);
  }
}

function undoTurnModeMove() {
  if (!isTurningMode() || turnModeState.appliedMoves.length === 0) return;
  cancelTurnModeAnim();
  const beforeUndoColors = recomputeBoardFromHistory();
  const lastMove = turnModeState.appliedMoves.pop();
  turnModeState.redoStack.push(lastMove);
  const prevColors = recomputeBoardFromHistory();

  updateTurningModeUI();
  enqueueTurnModeAnimations([{ move: lastMove, dir: -1, beforeColors: beforeUndoColors, afterColors: prevColors }]);
}

function redoTurnModeMove() {
  if (!isTurningMode() || turnModeState.redoStack.length === 0) return;
  cancelTurnModeAnim();
  const beforeColors = recomputeBoardFromHistory();
  const nextMove = turnModeState.redoStack.pop();
  const afterColors = applyMoveToMapping(beforeColors, nextMove.faceIdx, nextMove.turns);
  turnModeState.appliedMoves.push(nextMove);

  updateTurningModeUI();
  enqueueTurnModeAnimations([{ move: nextMove, dir: 1, beforeColors, afterColors }]);
}

// Cleanly replace the most recent voice-entered move with the corrected move (zero double-moves!)
function replaceLastVoiceMoveCleanly(wasBuffered, hadPreviousMove, replacementMove) {
  cancelTurnModeAnim();
  if (wasBuffered) {
    if (hadPreviousMove && turnModeState.bufferedMoves.length > 0) {
      turnModeState.bufferedMoves.pop();
    }
    if (replacementMove) {
      turnModeState.bufferedMoves.push(replacementMove);
    }
    currentColors = recomputeBoardFromHistory();
    updateTurningModeUI();
    draw();
    return;
  }

  if (hadPreviousMove && turnModeState.appliedMoves.length > 0) {
    turnModeState.appliedMoves.pop();
  }
  const undoneColors = recomputeBoardFromHistory();
  if (replacementMove) {
    const correctedColors = applyMoveToMapping(undoneColors, replacementMove.faceIdx, replacementMove.turns);
    turnModeState.appliedMoves.push(replacementMove);
    turnModeState.redoStack = [];
    updateTurningModeUI();
    enqueueTurnModeAnimations([{ move: replacementMove, dir: 1, beforeColors: undoneColors, afterColors: correctedColors }]);
  } else {
    currentColors = undoneColors;
    updateTurningModeUI();
    draw();
  }
}

function copyTurnModeText(mode) {
  const notation = document.getElementById('tm-notation')?.value || 'syllable';
  const scramStr = formatMoveList(turnModeState.scrambleMoves, notation);
  const movesStr = formatMoveList(turnModeState.appliedMoves, notation);
  let text = '';
  if (mode === 'scramble') text = scramStr;
  else if (mode === 'moves') text = movesStr;
  else text = [scramStr ? `Scramble: ${scramStr}` : '', movesStr ? `Moves: ${movesStr}` : ''].filter(Boolean).join('\n');

  const fb = document.getElementById('tm-feedback');
  if (!text) {
    if (fb) { fb.style.color = 'var(--muted)'; fb.textContent = 'Nothing to copy yet.'; }
    return;
  }
  navigator.clipboard?.writeText(text).then(() => {
    if (fb) { fb.style.color = 'var(--good)'; fb.textContent = 'Copied to clipboard!'; }
  }).catch(() => {
    if (fb) { fb.style.color = 'var(--accent)'; fb.textContent = text; }
  });
}

// Cross & F2L Solved Sticker Detection
function getSolvedCrossAndF2LSlots() {
  const result = new Set();
  if (!isTurningMode()) return result;
  const crossPrimeStr = document.getElementById('tm-cross-color')?.value || 'off';
  if (crossPrimeStr === 'off') return result;

  const crossPrime = parseInt(crossPrimeStr, 10);
  const crossFaceIdx = FACES.findIndex(f => f.prime === crossPrime);
  if (crossFaceIdx === -1) return result;

  const showCross = document.getElementById('tm-mark-cross')?.value !== 'off';
  const showF2L = document.getElementById('tm-mark-f2l')?.value !== 'off';
  if (!showCross && !showF2L) return result;

  const coords = STICKERS.map(getSticker3DCoords);
  function isPieceSolvedAtSlot(slotIdx) {
    const s = STICKERS[slotIdx];
    if (currentColors[slotIdx] !== s.faceIdx) return false;
    const p = coords[slotIdx].pos;
    for (let j = 0; j < 54; j++) {
      if (j === slotIdx || STICKERS[j].type !== s.type) continue;
      const pj = coords[j].pos;
      if (Math.hypot(p[0] - pj[0], p[1] - pj[1], p[2] - pj[2]) < 0.75) {
        if (currentColors[j] !== STICKERS[j].faceIdx) return false;
      }
    }
    return true;
  }

  const solvedCrossFaceNeighbors = new Set();
  for (let idx = 0; idx < 54; idx++) {
    const s = STICKERS[idx];
    if (s.type === 'edge' && s.faceIdx === crossFaceIdx) {
      if (isPieceSolvedAtSlot(idx)) {
        if (showCross) result.add(idx);
        const p = coords[idx].pos;
        for (let j = 0; j < 54; j++) {
          if (j !== idx && STICKERS[j].type === 'edge') {
            const pj = coords[j].pos;
            if (Math.hypot(p[0] - pj[0], p[1] - pj[1], p[2] - pj[2]) < 0.75) {
              solvedCrossFaceNeighbors.add(STICKERS[j].faceIdx);
            }
          }
        }
      }
    }
  }

  if (!showF2L) return result;

  const oppFaceIdx = crossFaceIdx ^ 1;

  for (let idx = 0; idx < 54; idx++) {
    const s = STICKERS[idx];
    if (s.type !== 'corner' || s.faceIdx !== crossFaceIdx) continue;
    const p = coords[idx].pos;
    const adjFaces = [];
    for (let j = 0; j < 54; j++) {
      if (j !== idx && STICKERS[j].type === 'corner') {
        const pj = coords[j].pos;
        if (Math.hypot(p[0] - pj[0], p[1] - pj[1], p[2] - pj[2]) < 0.85) {
          adjFaces.push(STICKERS[j].faceIdx);
        }
      }
    }
    if (adjFaces.length === 2 && solvedCrossFaceNeighbors.has(adjFaces[0]) && solvedCrossFaceNeighbors.has(adjFaces[1])) {
      if (isPieceSolvedAtSlot(idx)) result.add(idx);
    }
  }

  for (let idx = 0; idx < 54; idx++) {
    const s = STICKERS[idx];
    if (s.type !== 'edge' || s.faceIdx === crossFaceIdx || s.faceIdx === oppFaceIdx) continue;
    const p = coords[idx].pos;
    let partnerFace = -1;
    for (let j = 0; j < 54; j++) {
      if (j !== idx && STICKERS[j].type === 'edge') {
        const pj = coords[j].pos;
        if (Math.hypot(p[0] - pj[0], p[1] - pj[1], p[2] - pj[2]) < 0.75) {
          partnerFace = STICKERS[j].faceIdx;
          break;
        }
      }
    }
    if (partnerFace !== -1 && partnerFace !== crossFaceIdx && partnerFace !== oppFaceIdx) {
      if (solvedCrossFaceNeighbors.has(s.faceIdx) && solvedCrossFaceNeighbors.has(partnerFace)) {
        if (isPieceSolvedAtSlot(idx)) result.add(idx);
      }
    }
  }

  return result;
}
