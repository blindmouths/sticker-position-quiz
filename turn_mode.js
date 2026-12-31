// Interactive Turning Mode: WCA/Syllable Converter, Unlimited Undo/Redo, 2-Stage Vowel->Consonant Classifier, Cross & F2L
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
// 2-Stage Hierarchical Vowel -> Consonant Acoustic Classifier (v4)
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
    // Frame-to-frame spectral change highlights fast consonant transitions (T, R, B, G, J, L)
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

// Extract 4 distinct phonetic descriptors:
// - burst: consonant release (first 3 frames)
// - trans: consonant-to-vowel formant glide (frames 1..5)
// - delta: frame-to-frame spectral velocity across onset (separates plosives T/B/G/J from glides R/L)
// - vowel: steady-state vowel core (middle-to-end frames)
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

function dotVec(a, b) {
  if (!a || !b || a.length !== b.length) return -1;
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}

function getVowelGroup(label) {
  if (label === 'Go') return 'go';
  return label.slice(1); // 'a', 'u', or 'i'
}

// 2-Stage Hierarchical Classifier:
// Stage 1 picks the winning vowel group ('a', 'u', 'i', or 'Go') using steady-state vowel formants
// Stage 2 picks the winning consonant within that vowel group using onset burst + transition + spectral delta
function classifySyllableFingerprint(fp) {
  if (!fp || !fp.vowel || !fp.burst) return null;

  const trainedEntries = Object.entries(acousticTemplates).filter(([, arr]) => Array.isArray(arr) && arr.length > 0);
  if (trainedEntries.length === 0) return null;

  // Stage 1: Score each vowel group ('a', 'u', 'i', 'go')
  const groupBestVowel = {};
  for (const [label, samples] of trainedEntries) {
    const grp = getVowelGroup(label);
    for (const tmpl of samples) {
      if (!tmpl.vowel) continue;
      const vScore = dotVec(fp.vowel, tmpl.vowel);
      if (groupBestVowel[grp] === undefined || vScore > groupBestVowel[grp]) {
        groupBestVowel[grp] = vScore;
      }
    }
  }

  let winningGroup = null;
  let bestVowelScore = -Infinity;
  for (const [grp, score] of Object.entries(groupBestVowel)) {
    if (score > bestVowelScore) {
      bestVowelScore = score;
      winningGroup = grp;
    }
  }

  if (!winningGroup || bestVowelScore < 0.62) return null;
  if (winningGroup === 'go') {
    return { label: 'Go', confidence: bestVowelScore, vowelScore: bestVowelScore };
  }

  // Stage 2: Among trained syllables in winningGroup, find the best consonant match
  let bestLabel = null;
  let bestConsScore = -Infinity;

  for (const [label, samples] of trainedEntries) {
    if (getVowelGroup(label) !== winningGroup) continue;
    const cScores = samples.map(tmpl => {
      const sBurst = dotVec(fp.burst, tmpl.burst);
      const sTrans = dotVec(fp.trans, tmpl.trans);
      const sDelta = tmpl.delta ? dotVec(fp.delta, tmpl.delta) : sTrans;
      return 0.45 * sBurst + 0.30 * sTrans + 0.25 * sDelta;
    }).sort((a, b) => b - a);

    const groupLabelScore = cScores.length >= 2 ? (cScores[0] * 0.7 + cScores[1] * 0.3) : cScores[0];
    if (groupLabelScore > bestConsScore) {
      bestConsScore = groupLabelScore;
      bestLabel = label;
    }
  }

  if (!bestLabel) return null;
  const combinedConfidence = 0.5 * bestVowelScore + 0.5 * bestConsScore;
  if (combinedConfidence < 0.60) return null;

  return { label: bestLabel, confidence: combinedConfidence, vowelScore: bestVowelScore };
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

  const beforeColors = [...currentColors];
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

  let runningColors = [...currentColors];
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
  const lastMove = turnModeState.appliedMoves.pop();
  turnModeState.redoStack.push(lastMove);

  let prevColors = [...turnModeState.startColors];
  for (const m of turnModeState.appliedMoves) {
    prevColors = applyMoveToMapping(prevColors, m.faceIdx, m.turns);
  }
  const beforeUndoColors = [...currentColors];
  updateTurningModeUI();
  enqueueTurnModeAnimations([{ move: lastMove, dir: -1, beforeColors: beforeUndoColors, afterColors: prevColors }]);
}

function redoTurnModeMove() {
  if (!isTurningMode() || turnModeState.redoStack.length === 0) return;
  cancelTurnModeAnim();
  const nextMove = turnModeState.redoStack.pop();
  const beforeColors = [...currentColors];
  const afterColors = applyMoveToMapping(beforeColors, nextMove.faceIdx, nextMove.turns);
  turnModeState.appliedMoves.push(nextMove);
  updateTurningModeUI();
  enqueueTurnModeAnimations([{ move: nextMove, dir: 1, beforeColors, afterColors }]);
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
