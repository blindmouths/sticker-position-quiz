// Interactive Turning Mode: WCA/Syllable Converter, Unlimited Undo/Redo, Onset-Aligned 2D Spectrogram CNN, Cross & F2L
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
// Onset-Aligned 2D Spectrogram Convolutional Neural Network (TensorFlow.js)
// ============================================================================
const CNN_MODEL_URL = 'indexeddb://rubiks-onset-cnn-v1';
const CNN_SAMPLES_KEY = 'rubiks_onset_cnn_samples_v1';
const NPM_CDN_PREFIX = ['https:', '//', 'cdn.', 'jsdelivr', '.net', '/npm/'].join('');
const TFJS_CDN_URL = NPM_CDN_PREFIX + '@tensorflow/tfjs@4.22.0/dist/tf.min.js';

const SPEC_TIME_STEPS = 24; // Fixed 24 frames (~380ms) aligned cleanly on consonant onset
const SPEC_FREQ_BINS = 32;  // 32 log-spaced frequency bands (130Hz - 7.5kHz)

let cnnModel = null;
let cnnSamples = {}; // { label: [ flatFloatArray(24*32), ... ] }
let tfLoadPromise = null;

function loadExternalScriptOnce(src) {
  return new Promise((resolve, reject) => {
    if ([...document.scripts].some(s => s.src === src && s.dataset.loaded === '1')) {
      resolve();
      return;
    }
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => {
      s.dataset.loaded = '1';
      resolve();
    };
    s.onerror = () => reject(new Error('Failed to download ' + src));
    document.head.appendChild(s);
  });
}

function loadSavedCnnSamples() {
  try {
    const raw = localStorage.getItem(CNN_SAMPLES_KEY);
    if (raw) cnnSamples = JSON.parse(raw) || {};
  } catch (e) {
    cnnSamples = {};
  }
}

function saveCnnSamplesToStorage() {
  try {
    localStorage.setItem(CNN_SAMPLES_KEY, JSON.stringify(cnnSamples));
  } catch (e) {}
}

async function ensureOnsetCnnReady() {
  loadSavedCnnSamples();
  if (window.tf && cnnModel) return cnnModel;
  if (tfLoadPromise) return tfLoadPromise;

  tfLoadPromise = (async () => {
    const fb = document.getElementById('tm-feedback');
    if (fb && !window.tf) {
      fb.style.color = 'var(--muted)';
      fb.textContent = 'Downloading TensorFlow.js neural engine...';
    }
    await loadExternalScriptOnce(TFJS_CDN_URL);

    try {
      cnnModel = await tf.loadLayersModel(CNN_MODEL_URL);
      if (fb) {
        fb.style.color = 'var(--good)';
        fb.textContent = 'Onset CNN voice model loaded! Tap Mic to start.';
      }
    } catch (e) {
      cnnModel = null;
      if (fb) {
        fb.style.color = 'var(--muted)';
        fb.textContent = 'Neural engine ready! Record syllables in Train & tap Train & Save.';
      }
    }
    if (typeof renderTrainerPills === 'function') renderTrainerPills();
    return cnnModel;
  })();

  try {
    return await tfLoadPromise;
  } catch (err) {
    tfLoadPromise = null;
    throw err;
  }
}

// Convert captured raw FFT frames into an onset-aligned, zero-mean unit-variance 24x32 2D spectrogram
function buildOnsetAlignedSpectrogram(rawFrames) {
  if (!rawFrames || rawFrames.length < 6) return null;

  const energies = rawFrames.map(f => f.reduce((s, v) => s + v, 0));
  const peak = Math.max(...energies);
  if (peak < 25) return null;

  // Align strictly to exact consonant onset (where energy rises past 22% of peak, minus 2 pre-roll frames)
  let onsetIdx = 0;
  while (onsetIdx < rawFrames.length - 5 && energies[onsetIdx] < peak * 0.22) onsetIdx++;
  const start = Math.max(0, onsetIdx - 2);
  const aligned = rawFrames.slice(start, start + SPEC_TIME_STEPS);

  // Pad trailing frames with quiet baseline if utterance was shorter than 24 frames
  const out = new Array(SPEC_TIME_STEPS * SPEC_FREQ_BINS).fill(0);
  let sum = 0;
  let count = 0;

  for (let t = 0; t < SPEC_TIME_STEPS; t++) {
    const frame = t < aligned.length ? aligned[t] : null;
    for (let f = 0; f < SPEC_FREQ_BINS; f++) {
      const val = frame ? Math.log1p(frame[f]) : 0;
      out[t * SPEC_FREQ_BINS + f] = val;
      sum += val;
      count++;
    }
  }

  // Z-score normalize across the 2D spectrogram so volume differences don't affect CNN
  const mean = sum / count;
  let sqSum = 0;
  for (let i = 0; i < out.length; i++) {
    const d = out[i] - mean;
    out[i] = d;
    sqSum += d * d;
  }
  const std = Math.sqrt(sqSum / count) || 1;
  for (let i = 0; i < out.length; i++) {
    out[i] /= std;
  }
  return out;
}

// Build & train a compact 2D Convolutional Neural Network over the 24x32 spectrograms
async function trainOnsetCnnModel(onEpochProgress = null) {
  await ensureOnsetCnnReady();

  const xsList = [];
  const ysList = [];

  for (let classIdx = 0; classIdx < ALL_VOICE_LABELS.length; classIdx++) {
    const lbl = ALL_VOICE_LABELS[classIdx];
    const samples = cnnSamples[lbl] || [];
    for (const spec of samples) {
      if (!Array.isArray(spec) || spec.length !== SPEC_TIME_STEPS * SPEC_FREQ_BINS) continue;
      xsList.push(spec);
      ysList.push(classIdx);

      // Data augmentation: +1 and -1 time-frame shift so slight onset jitter never fools the CNN
      const shiftPlus = new Array(spec.length).fill(0);
      const shiftMinus = new Array(spec.length).fill(0);
      for (let t = 0; t < SPEC_TIME_STEPS; t++) {
        for (let f = 0; f < SPEC_FREQ_BINS; f++) {
          if (t > 0) shiftPlus[t * SPEC_FREQ_BINS + f] = spec[(t - 1) * SPEC_FREQ_BINS + f];
          if (t < SPEC_TIME_STEPS - 1) shiftMinus[t * SPEC_FREQ_BINS + f] = spec[(t + 1) * SPEC_FREQ_BINS + f];
        }
      }
      xsList.push(shiftPlus, shiftMinus);
      ysList.push(classIdx, classIdx);
    }
  }

  const distinctClasses = new Set(ysList).size;
  if (distinctClasses < 2) {
    throw new Error('Record samples for at least 2 different syllables before training.');
  }

  if (cnnModel) {
    try { cnnModel.dispose(); } catch (e) {}
    cnnModel = null;
  }

  const model = tf.sequential();
  model.add(tf.layers.conv2d({
    inputShape: [SPEC_TIME_STEPS, SPEC_FREQ_BINS, 1],
    filters: 16,
    kernelSize: [3, 3],
    activation: 'relu',
    padding: 'same'
  }));
  model.add(tf.layers.maxPooling2d({ poolSize: [2, 2] }));
  model.add(tf.layers.conv2d({
    filters: 32,
    kernelSize: [3, 3],
    activation: 'relu',
    padding: 'same'
  }));
  model.add(tf.layers.maxPooling2d({ poolSize: [2, 2] }));
  model.add(tf.layers.flatten());
  model.add(tf.layers.dropout({ rate: 0.3 }));
  model.add(tf.layers.dense({ units: 48, activation: 'relu' }));
  model.add(tf.layers.dense({ units: ALL_VOICE_LABELS.length, activation: 'softmax' }));

  model.compile({
    optimizer: tf.train.adam(0.002),
    loss: 'sparseCategoricalCrossentropy',
    metrics: ['accuracy']
  });

  const numExamples = xsList.length;
  const xData = new Float32Array(numExamples * SPEC_TIME_STEPS * SPEC_FREQ_BINS);
  for (let i = 0; i < numExamples; i++) {
    xData.set(xsList[i], i * SPEC_TIME_STEPS * SPEC_FREQ_BINS);
  }

  const xsTensor = tf.tensor4d(xData, [numExamples, SPEC_TIME_STEPS, SPEC_FREQ_BINS, 1]);
  const ysTensor = tf.tensor1d(new Float32Array(ysList), 'float32');

  const totalEpochs = 35;
  try {
    await model.fit(xsTensor, ysTensor, {
      epochs: totalEpochs,
      batchSize: Math.min(16, numExamples),
      shuffle: true,
      callbacks: {
        onEpochEnd: async (epoch, logs) => {
          if (onEpochProgress) onEpochProgress(epoch + 1, totalEpochs, logs);
        }
      }
    });
  } finally {
    xsTensor.dispose();
    ysTensor.dispose();
  }

  cnnModel = model;
  try {
    await cnnModel.save(CNN_MODEL_URL);
  } catch (e) {}
}

function predictOnsetSpectrogram(spec) {
  if (!cnnModel || !window.tf || !spec) return null;
  return tf.tidy(() => {
    const input = tf.tensor4d(new Float32Array(spec), [1, SPEC_TIME_STEPS, SPEC_FREQ_BINS, 1]);
    const probs = cnnModel.predict(input).dataSync();
    let bestIdx = 0;
    let secondProb = -Infinity;
    for (let i = 1; i < probs.length; i++) {
      if (probs[i] > probs[bestIdx]) {
        secondProb = probs[bestIdx];
        bestIdx = i;
      } else if (probs[i] > secondProb) {
        secondProb = probs[i];
      }
    }
    return {
      label: ALL_VOICE_LABELS[bestIdx],
      confidence: probs[bestIdx],
      margin: probs[bestIdx] - (secondProb === -Infinity ? 0 : secondProb)
    };
  });
}

async function clearAllCnnData() {
  cnnSamples = {};
  saveCnnSamplesToStorage();
  if (cnnModel) {
    try { cnnModel.dispose(); } catch (e) {}
    cnnModel = null;
  }
  if (window.tf) {
    try { await tf.io.removeModel(CNN_MODEL_URL); } catch (e) {}
  }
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
  const duration = move.turns === 2 ? 240 : 175;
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
