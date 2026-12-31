// Interactive Turning Mode: WCA/Syllable Converter, Unlimited Undo/Redo, 48kHz PCM Phonetic Landmark Vowel+Consonant Classifier, Cross & F2L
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

const VOWEL_CLASSES = ['a', 'u', 'i', 'Go'];
const CONSONANT_CLASSES = ['T', 'R', 'B', 'G', 'J', 'L'];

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
// Pure-JS Radix-2 FFT + Mel Filterbank + MFCC & Phonetic Burst Extractor
// ============================================================================
const PHONETIC_PROFILE_KEY = 'rubiks_phonetic_landmark_v1';
let phoneticSamples = {}; // { 'Ta': [ { vowelVec, consVec }, ... ], ... }
let trainedVowelModel = null;
let trainedConsonantModel = null;

function loadPhoneticProfile() {
  try {
    const raw = localStorage.getItem(PHONETIC_PROFILE_KEY);
    if (raw) {
      phoneticSamples = JSON.parse(raw) || {};
      retrainPhoneticModels();
    }
  } catch (e) {
    phoneticSamples = {};
  }
}

function savePhoneticProfile() {
  try {
    localStorage.setItem(PHONETIC_PROFILE_KEY, JSON.stringify(phoneticSamples));
  } catch (e) {}
}

// Fast in-place Radix-2 FFT for N=512
function computePowerSpectrum512(frame512) {
  const N = 512;
  const re = new Float32Array(N);
  const im = new Float32Array(N);

  // Pre-emphasis (boosts consonant bursts/fricatives) + Hamming window
  for (let i = 0; i < N; i++) {
    const pre = i === 0 ? frame512[0] : (frame512[i] - 0.95 * frame512[i - 1]);
    const win = 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (N - 1));
    re[i] = pre * win;
  }

  // Bit-reversal permutation
  let j = 0;
  for (let i = 0; i < N; i++) {
    if (i < j) {
      const tr = re[i]; re[i] = re[j]; re[j] = tr;
    }
    let m = N >> 1;
    while (m >= 1 && j >= m) {
      j -= m;
      m >>= 1;
    }
    j += m;
  }

  // Butterfly stages
  for (let len = 2; len <= N; len <<= 1) {
    const half = len >> 1;
    const step = (2 * Math.PI) / len;
    const wStepRe = Math.cos(step);
    const wStepIm = -Math.sin(step);
    for (let i = 0; i < N; i += len) {
      let wRe = 1;
      let wIm = 0;
      for (let k = 0; k < half; k++) {
        const evenIdx = i + k;
        const oddIdx = evenIdx + half;
        const tRe = wRe * re[oddIdx] - wIm * im[oddIdx];
        const tIm = wRe * im[oddIdx] + wIm * re[oddIdx];
        re[oddIdx] = re[evenIdx] - tRe;
        im[oddIdx] = im[evenIdx] - tIm;
        re[evenIdx] += tRe;
        im[evenIdx] += tIm;
        const nextWRe = wRe * wStepRe - wIm * wStepIm;
        wIm = wRe * wStepIm + wIm * wStepRe;
        wRe = nextWRe;
      }
    }
  }

  const bins = N >> 1;
  const power = new Float32Array(bins);
  for (let k = 0; k < bins; k++) {
    power[k] = (re[k] * re[k] + im[k] * im[k]) / N;
  }
  return power;
}

// Cache Mel filterbank + DCT matrix per sampleRate
let cachedMelConfig = null;
function getMelDctTables(sampleRate) {
  if (cachedMelConfig && cachedMelConfig.sampleRate === sampleRate) return cachedMelConfig;
  const numFilters = 24;
  const numCepstra = 13;
  const fftBins = 256;
  const minMel = 2595 * Math.log10(1 + 120 / 700);
  const maxMel = 2595 * Math.log10(1 + Math.min(7800, sampleRate / 2) / 700);

  const melPoints = new Float32Array(numFilters + 2);
  for (let i = 0; i < numFilters + 2; i++) {
    const m = minMel + (i / (numFilters + 1)) * (maxMel - minMel);
    const hz = 700 * (Math.pow(10, m / 2595) - 1);
    melPoints[i] = Math.floor(((fftBins * 2) * hz) / sampleRate);
  }

  const filters = [];
  for (let m = 1; m <= numFilters; m++) {
    const f = new Float32Array(fftBins);
    const left = melPoints[m - 1];
    const center = melPoints[m];
    const right = melPoints[m + 1];
    for (let k = Math.max(1, Math.floor(left)); k < Math.min(fftBins, Math.ceil(right)); k++) {
      if (k <= center && center > left) f[k] = (k - left) / (center - left);
      else if (k > center && right > center) f[k] = (right - k) / (right - center);
    }
    filters.push(f);
  }

  const dct = [];
  for (let c = 0; c < numCepstra; c++) {
    const row = new Float32Array(numFilters);
    for (let m = 0; m < numFilters; m++) {
      row[m] = Math.cos((Math.PI * c * (m + 0.5)) / numFilters);
    }
    dct.push(row);
  }

  cachedMelConfig = { sampleRate, numFilters, numCepstra, filters, dct };
  return cachedMelConfig;
}

function extractFrameMfccAndProsody(pcmSegment, offset, sampleRate) {
  const N = 512;
  const frame = new Float32Array(N);
  let zcr = 0;
  let energy = 0;

  for (let i = 0; i < N; i++) {
    const idx = offset + i;
    const s = idx >= 0 && idx < pcmSegment.length ? pcmSegment[idx] : 0;
    frame[i] = s;
    energy += s * s;
    if (i > 0) {
      const prev = (idx - 1) >= 0 && (idx - 1) < pcmSegment.length ? pcmSegment[idx - 1] : 0;
      if ((s >= 0 && prev < 0) || (s < 0 && prev >= 0)) zcr++;
    }
  }
  zcr /= N;
  const logEnergy = Math.log1p(energy * 100);

  const power = computePowerSpectrum512(frame);
  const { numFilters, numCepstra, filters, dct } = getMelDctTables(sampleRate);

  // Spectral centroid & high-vs-low band ratio (distinguishes T/J bursts from B/G/R/L)
  let weightedFreq = 0;
  let totalPow = 1e-9;
  let lowPow = 1e-9;
  let midPow = 1e-9;
  let highPow = 1e-9;
  const hzPerBin = sampleRate / N;

  for (let k = 1; k < power.length; k++) {
    const hz = k * hzPerBin;
    const p = power[k];
    weightedFreq += hz * p;
    totalPow += p;
    if (hz < 900) lowPow += p;
    else if (hz < 2600) midPow += p;
    else if (hz < 7500) highPow += p;
  }
  const centroidNorm = (weightedFreq / totalPow) / 4000;
  const highLowRatio = Math.log(highPow / lowPow);
  const midLowRatio = Math.log(midPow / lowPow);

  const melLogs = new Float32Array(numFilters);
  for (let m = 0; m < numFilters; m++) {
    let sum = 1e-8;
    const filt = filters[m];
    for (let k = 1; k < 256; k++) sum += power[k] * filt[k];
    melLogs[m] = Math.log(sum);
  }

  const mfcc = new Array(numCepstra);
  for (let c = 0; c < numCepstra; c++) {
    let acc = 0;
    const row = dct[c];
    for (let m = 0; m < numFilters; m++) acc += melLogs[m] * row[m];
    mfcc[c] = acc;
  }

  return { mfcc, zcr, logEnergy, centroidNorm, highLowRatio, midLowRatio };
}

// Landmark-aligned phonetic feature extraction from raw 48kHz PCM clip
function extractPhoneticLandmarks(pcm, sampleRate) {
  if (!pcm || pcm.length < Math.floor(sampleRate * 0.08)) return null;

  // Step through audio in 5ms hops to find exact consonant onset & vowel peak
  const hop = Math.max(1, Math.floor(sampleRate * 0.005));
  const win = Math.max(1, Math.floor(sampleRate * 0.010));
  const env = [];
  for (let pos = 0; pos + win < pcm.length; pos += hop) {
    let s = 0;
    for (let i = 0; i < win; i++) s += pcm[pos + i] * pcm[pos + i];
    env.push(Math.sqrt(s / win));
  }
  if (env.length < 12) return null;

  let peakVal = 0;
  let peakIdx = 0;
  for (let i = 0; i < env.length; i++) {
    if (env[i] > peakVal) {
      peakVal = env[i];
      peakIdx = i;
    }
  }
  if (peakVal < 0.012) return null;

  // Walk backward from vowel peak to find exact consonant release / onset (15% of peak)
  let onsetIdx = peakIdx;
  while (onsetIdx > 1 && env[onsetIdx] > peakVal * 0.15) onsetIdx--;

  // Voice Onset Time (VOT) in ms: separates voiceless/affricate T,J from voiced B,G,R,L
  const votMs = Math.min(120, (peakIdx - onsetIdx) * 5) / 60;

  const onsetSample = onsetIdx * hop;
  const peakSample = peakIdx * hop;

  // 1. Consonant onset trajectory: 5 sub-frames at [-8ms, 0ms, +8ms, +18ms, +30ms] around onset
  const cOffsets = [-0.008, 0.0, 0.008, 0.018, 0.030].map(sec => Math.floor(onsetSample + sec * sampleRate));
  const cFrames = cOffsets.map(off => extractFrameMfccAndProsody(pcm, off, sampleRate));

  const consVec = [];
  // Normalize c1..c12 MFCCs (skip c0 overall loudness) + prosodic burst features
  for (let fIdx = 0; fIdx < cFrames.length; fIdx++) {
    const fr = cFrames[fIdx];
    for (let c = 1; c < 13; c++) consVec.push(fr.mfcc[c] * 0.12);
    consVec.push(fr.zcr * 4.0);
    consVec.push(fr.centroidNorm * 1.5);
    consVec.push(fr.highLowRatio * 0.35);
    consVec.push(fr.midLowRatio * 0.35);
  }
  // Delta-MFCCs between onset and +18ms / +30ms (captures R vs L vs B vs G formant sweep!)
  for (let c = 1; c < 13; c++) {
    consVec.push((cFrames[3].mfcc[c] - cFrames[1].mfcc[c]) * 0.15);
    consVec.push((cFrames[4].mfcc[c] - cFrames[0].mfcc[c]) * 0.15);
  }
  consVec.push(votMs);

  // 2. Vowel steady-state nucleus: 3 frames centered at vowel peak [-10ms, 0ms, +15ms]
  const vOffsets = [-0.010, 0.0, 0.015].map(sec => Math.floor(peakSample + sec * sampleRate));
  const vFrames = vOffsets.map(off => extractFrameMfccAndProsody(pcm, off, sampleRate));

  const vowelVec = new Array(12).fill(0);
  let vHighLow = 0;
  let vMidLow = 0;
  let vCentroid = 0;
  for (const fr of vFrames) {
    for (let c = 1; c < 13; c++) vowelVec[c - 1] += (fr.mfcc[c] * 0.15) / vFrames.length;
    vHighLow += fr.highLowRatio / vFrames.length;
    vMidLow += fr.midLowRatio / vFrames.length;
    vCentroid += fr.centroidNorm / vFrames.length;
  }
  vowelVec.push(vHighLow * 0.5, vMidLow * 0.5, vCentroid * 2.0);

  return { vowelVec, consVec };
}

// ============================================================================
// Instant Closed-Form Regularized Ridge / LDA Solver (< 10ms in Pure JS)
// ============================================================================
function solveLinearSystem(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let maxRow = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(M[row][col]) > Math.abs(M[maxRow][col])) maxRow = row;
    }
    const tmp = M[col]; M[col] = M[maxRow]; M[maxRow] = tmp;
    const pivot = M[col][col];
    if (Math.abs(pivot) < 1e-10) continue;

    for (let j = col; j <= n; j++) M[col][j] /= pivot;
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = M[row][col];
      for (let j = col; j <= n; j++) M[row][j] -= factor * M[col][j];
    }
  }
  return M.map(row => row[n]);
}

function fitRidgeClassifier(X, yIndices, numClasses, lambda = 0.35) {
  const N = X.length;
  if (N === 0) return null;
  const D = X[0].length;

  // Standardize features across training set so all acoustic cues contribute cleanly
  const mean = new Float64Array(D);
  const std = new Float64Array(D);
  for (let i = 0; i < N; i++) {
    for (let d = 0; d < D; d++) mean[d] += X[i][d];
  }
  for (let d = 0; d < D; d++) mean[d] /= N;

  for (let i = 0; i < N; i++) {
    for (let d = 0; d < D; d++) {
      const diff = X[i][d] - mean[d];
      std[d] += diff * diff;
    }
  }
  for (let d = 0; d < D; d++) std[d] = Math.sqrt(std[d] / N) || 1;

  // Build (D+1) x (D+1) regularized Gram matrix X^T X + lambda*I (with bias term)
  const dim = D + 1;
  const XtX = Array.from({ length: dim }, () => new Float64Array(dim));
  const XtY = Array.from({ length: numClasses }, () => new Float64Array(dim));

  const zRow = new Float64Array(dim);
  for (let i = 0; i < N; i++) {
    for (let d = 0; d < D; d++) zRow[d] = (X[i][d] - mean[d]) / std[d];
    zRow[D] = 1; // bias
    const cTarget = yIndices[i];

    for (let r = 0; r < dim; r++) {
      const zr = zRow[r];
      XtY[cTarget][r] += zr;
      for (let c = r; c < dim; c++) {
        XtX[r][c] += zr * zRow[c];
      }
    }
  }
  for (let r = 0; r < dim; r++) {
    for (let c = 0; c < r; c++) XtX[r][c] = XtX[c][r];
    if (r < D) XtX[r][r] += lambda;
    else XtX[r][r] += 1e-4;
  }

  const weights = [];
  for (let c = 0; c < numClasses; c++) {
    weights.push(solveLinearSystem(XtX, XtY[c]));
  }

  return { mean, std, weights };
}

function predictWithRidge(model, vec) {
  if (!model || !vec) return null;
  const { mean, std, weights } = model;
  const D = mean.length;
  const scores = new Float64Array(weights.length);

  for (let c = 0; c < weights.length; c++) {
    const w = weights[c];
    let s = w[D]; // bias
    for (let d = 0; d < D; d++) {
      s += w[d] * ((vec[d] - mean[d]) / std[d]);
    }
    scores[c] = s;
  }

  // Softmax probabilities
  let maxLogit = -Infinity;
  for (let c = 0; c < scores.length; c++) if (scores[c] > maxLogit) maxLogit = scores[c];
  let sumExp = 0;
  const probs = new Float64Array(scores.length);
  for (let c = 0; c < scores.length; c++) {
    probs[c] = Math.exp((scores[c] - maxLogit) * 3.0);
    sumExp += probs[c];
  }
  let bestIdx = 0;
  for (let c = 0; c < probs.length; c++) {
    probs[c] /= sumExp;
    if (probs[c] > probs[bestIdx]) bestIdx = c;
  }
  return { idx: bestIdx, prob: probs[bestIdx], probs };
}

function retrainPhoneticModels() {
  const vowelX = [];
  const vowelY = [];
  const consX = [];
  const consY = [];

  for (const [label, samples] of Object.entries(phoneticSamples)) {
    if (!Array.isArray(samples) || samples.length === 0) continue;
    const vClass = label === 'Go' ? 'Go' : label.slice(1);
    const vIdx = VOWEL_CLASSES.indexOf(vClass);

    const cClass = label === 'Go' ? null : label[0];
    const cIdx = cClass ? CONSONANT_CLASSES.indexOf(cClass) : -1;

    for (const s of samples) {
      if (!s || !s.vowelVec || !s.consVec) continue;
      if (vIdx !== -1) {
        vowelX.push(s.vowelVec);
        vowelY.push(vIdx);
      }
      if (cIdx !== -1) {
        consX.push(s.consVec);
        consY.push(cIdx);
      }
    }
  }

  trainedVowelModel = vowelX.length >= 2 ? fitRidgeClassifier(vowelX, vowelY, VOWEL_CLASSES.length, 0.30) : null;
  trainedConsonantModel = consX.length >= 2 ? fitRidgeClassifier(consX, consY, CONSONANT_CLASSES.length, 0.45) : null;
}

function classifyPhoneticLandmarks(landmarks) {
  if (!landmarks || !trainedVowelModel) return null;
  const vPred = predictWithRidge(trainedVowelModel, landmarks.vowelVec);
  if (!vPred) return null;

  const winningVowel = VOWEL_CLASSES[vPred.idx];
  if (winningVowel === 'Go') {
    return { label: 'Go', confidence: vPred.prob };
  }

  if (!trainedConsonantModel) return null;
  const cPred = predictWithRidge(trainedConsonantModel, landmarks.consVec);
  if (!cPred) return null;

  const winningCons = CONSONANT_CLASSES[cPred.idx];
  const label = winningCons + winningVowel;
  const confidence = Math.sqrt(vPred.prob * cPred.prob);
  return { label, confidence };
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
