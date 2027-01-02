// Interactive Turning Mode: WCA/Syllable Converter, Unlimited Undo/Redo, Custom CTC ONNX Engine & Dataset Recorder, Cross & F2L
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

const TURN_SYLLABLES_ONLY = [
  'Ta', 'Ra', 'Ba', 'Ga', 'Ja', 'La',
  'Tu', 'Ru', 'Bu', 'Gu', 'Ju', 'Lu',
  'Ti', 'Ri', 'Bi', 'Gi', 'Ji', 'Li'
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
// Personal CTC ONNX Runtime-Web Inference Engine (Offline IndexedDB + Repo)
// ============================================================================
const ORT_CDN_BASE = ['https:', '//', 'cdn.', 'jsdelivr', '.net', '/npm/onnxruntime-web@1.20.1/dist/'].join('');
const ORT_SCRIPT_URL = ORT_CDN_BASE + 'ort.min.js';
const CTC_ONNX_DB_NAME = 'rubiks_ctc_onnx_model_db_v1';
const CTC_ONNX_STORE = 'models';

let ortSession = null;
let ortLoadPromise = null;
let lastCtcDiag = '';

function loadScriptOnceForOrt(src) {
  return new Promise((resolve, reject) => {
    if (window.ort) { resolve(); return; }
    if ([...document.scripts].some(s => s.src === src && s.dataset.loaded === '1')) {
      resolve();
      return;
    }
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => { s.dataset.loaded = '1'; resolve(); };
    s.onerror = () => reject(new Error('Failed to load ONNX Runtime Web'));
    document.head.appendChild(s);
  });
}

function openCtcOnnxModelDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(CTC_ONNX_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(CTC_ONNX_STORE)) {
        db.createObjectStore(CTC_ONNX_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveOnnxBytesToIndexedDB(arrayBuffer) {
  const db = await openCtcOnnxModelDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CTC_ONNX_STORE, 'readwrite');
    tx.objectStore(CTC_ONNX_STORE).put(arrayBuffer, 'my_syllable_ctc');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function loadOnnxBytesFromIndexedDB() {
  try {
    const db = await openCtcOnnxModelDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(CTC_ONNX_STORE, 'readonly');
      const req = tx.objectStore(CTC_ONNX_STORE).get('my_syllable_ctc');
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch (e) {
    return null;
  }
}

async function createOrtSessionFromBuffer(arrayBuffer) {
  await loadScriptOnceForOrt(ORT_SCRIPT_URL);
  window.ort.env.wasm.wasmPaths = ORT_CDN_BASE;
  window.ort.env.wasm.numThreads = 1;
  if (ortSession) {
    try { await ortSession.release(); } catch (e) {}
    ortSession = null;
  }
  ortSession = await window.ort.InferenceSession.create(new Uint8Array(arrayBuffer), {
    executionProviders: ['wasm']
  });
  return ortSession;
}

async function ensureCtcOnnxReady() {
  if (ortSession) return ortSession;
  if (ortLoadPromise) return ortLoadPromise;

  ortLoadPromise = (async () => {
    const fb = document.getElementById('tm-feedback');
    if (fb) {
      fb.style.color = 'var(--muted)';
      fb.textContent = 'Loading your CTC syllable model...';
    }

    let modelBytes = await loadOnnxBytesFromIndexedDB();

    if (!modelBytes) {
      try {
        const resp = await fetch('./my_syllable_ctc.onnx');
        if (resp.ok) {
          modelBytes = await resp.arrayBuffer();
          await saveOnnxBytesToIndexedDB(modelBytes).catch(() => {});
        }
      } catch (e) {}
    }

    if (!modelBytes) {
      throw new Error('No .ONNX model loaded yet — tap "Load .ONNX" and select your .onnx file!');
    }

    const sess = await createOrtSessionFromBuffer(modelBytes);
    if (fb) {
      fb.style.color = 'var(--good)';
      fb.textContent = 'CTC Syllable Model loaded & ready! Tap Mic to speak.';
    }
    return sess;
  })();

  try {
    const res = await ortLoadPromise;
    ortLoadPromise = null;
    return res;
  } catch (err) {
    ortLoadPromise = null;
    throw err;
  }
}

function preprocessAudioForCtcOnnx(audio16k) {
  if (!audio16k || audio16k.length < 1600) {
    lastCtcDiag = `len=${audio16k ? audio16k.length : 0}`;
    return { norm: null, rawTrimLen: 0 };
  }

  const win = 320;
  let maxRms = 0;
  for (let i = 0; i + win <= audio16k.length; i += win) {
    let s = 0;
    for (let j = 0; j < win; j++) s += audio16k[i + j] * audio16k[i + j];
    const r = Math.sqrt(s / win);
    if (r > maxRms) maxRms = r;
  }

  let start = 0;
  let end = audio16k.length;
  if (maxRms > 1e-4) {
    const rmsThresh = maxRms * 0.02;
    let firstWin = -1;
    let lastWin = -1;
    for (let i = 0; i + win <= audio16k.length; i += win) {
      let s = 0;
      for (let j = 0; j < win; j++) s += audio16k[i + j] * audio16k[i + j];
      if (Math.sqrt(s / win) > rmsThresh) {
        if (firstWin === -1) firstWin = i;
        lastWin = i + win;
      }
    }
    if (firstWin !== -1) {
      start = Math.max(0, firstWin - 2400);
      end = Math.min(audio16k.length, lastWin + 2400);
    }
  }

  const trimmed = audio16k.subarray(start, end);
  if (trimmed.length < 1600) {
    lastCtcDiag = `trim=${trimmed.length}`;
    return { norm: null, rawTrimLen: trimmed.length };
  }

  // Pad single syllables up to 12,800 samples (0.80s) using natural room-tone from the clip edges
  // so Wav2Vec2 + BiGRU receives the same temporal context & noise floor as multi-syllable bursts
  const targetLen = Math.max(12800, trimmed.length);
  const padded = new Float32Array(targetLen);
  const leftPad = Math.floor((targetLen - trimmed.length) / 2);
  padded.set(trimmed, leftPad);

  const edgeSpan = Math.min(800, Math.floor(trimmed.length / 4));
  if (edgeSpan > 32) {
    for (let i = 0; i < leftPad; i++) {
      padded[i] = trimmed[i % edgeSpan];
    }
    const rightStart = leftPad + trimmed.length;
    const tailOffset = trimmed.length - edgeSpan;
    for (let i = rightStart; i < targetLen; i++) {
      padded[i] = trimmed[tailOffset + ((i - rightStart) % edgeSpan)];
    }
  }

  let sum = 0;
  for (let i = 0; i < padded.length; i++) sum += padded[i];
  const mean = sum / padded.length;

  let sqSum = 0;
  for (let i = 0; i < padded.length; i++) {
    const d = padded[i] - mean;
    sqSum += d * d;
  }
  const std = Math.sqrt(sqSum / padded.length) + 1e-6;

  const norm = new Float32Array(padded.length);
  for (let i = 0; i < padded.length; i++) {
    norm[i] = (padded[i] - mean) / std;
  }
  return { norm, rawTrimLen: trimmed.length };
}

function decodeLogitsWithBlankOffset(data, numFrames, numClasses, blankOffset) {
  const frameTokens = [];
  for (let t = 0; t < numFrames; t++) {
    const base = t * numClasses;
    let bestTok = 0;
    let bestVal = data[base] - blankOffset;
    for (let c = 1; c < numClasses; c++) {
      const v = data[base + c];
      if (v > bestVal) {
        bestVal = v;
        bestTok = c;
      }
    }
    frameTokens.push(bestTok);
  }

  // Bridge single-frame (20ms) blank flickers inside a held vowel
  for (let t = 1; t < frameTokens.length - 1; t++) {
    if (frameTokens[t] === 0 && frameTokens[t - 1] !== 0 && frameTokens[t - 1] === frameTokens[t + 1]) {
      frameTokens[t] = frameTokens[t - 1];
    }
  }

  const decodedLabels = [];
  let prevTok = 0;
  for (let t = 0; t < frameTokens.length; t++) {
    const tok = frameTokens[t];
    if (tok !== 0 && tok !== prevTok) {
      const lbl = ALL_VOICE_LABELS[tok - 1];
      if (lbl) decodedLabels.push(lbl);
    }
    prevTok = tok;
  }
  return decodedLabels;
}

async function runCtcOnnxInference(audio16k) {
  const sess = await ensureCtcOnnxReady();
  const { norm, rawTrimLen } = preprocessAudioForCtcOnnx(audio16k);
  if (!norm) return [];

  const inName = sess.inputNames[0] || 'input_values';
  const outName = sess.outputNames[0] || 'logits';
  const inputTensor = new window.ort.Tensor('float32', norm, [1, norm.length]);
  const outputs = await sess.run({ [inName]: inputTensor });
  const logits = outputs[outName];
  const dims = logits.dims;
  const data = logits.data;
  const numFrames = dims[1];
  const numClasses = dims[2];

  let maxBlank = -Infinity;
  let maxNonBlank = -Infinity;
  let maxNonBlankLbl = '';
  for (let t = 0; t < numFrames; t++) {
    const base = t * numClasses;
    if (data[base] > maxBlank) maxBlank = data[base];
    for (let c = 1; c < numClasses; c++) {
      if (data[base + c] > maxNonBlank) {
        maxNonBlank = data[base + c];
        maxNonBlankLbl = ALL_VOICE_LABELS[c - 1] || '';
      }
    }
  }

  let decodedLabels = decodeLogitsWithBlankOffset(data, numFrames, numClasses, 0.0);

  // If a single-syllable utterance returned empty because blank slightly dominated, rescue top syllable
  if (decodedLabels.length === 0 && rawTrimLen < 11000 && maxNonBlank > -1.0) {
    const rescued = decodeLogitsWithBlankOffset(data, numFrames, numClasses, 2.2);
    if (rescued.length >= 1) {
      decodedLabels = [rescued[0]];
    }
  }

  lastCtcDiag = `n=${norm.length}, f=${numFrames}, b=${maxBlank.toFixed(1)}, top=${maxNonBlankLbl}(${maxNonBlank.toFixed(1)})`;
  return decodedLabels;
}

// ============================================================================
// 230 Coverage-Balanced CTC Training Prompts
// ============================================================================
function buildBalancedCtcPrompts() {
  const prompts = [];
  for (const lbl of ALL_VOICE_LABELS) {
    prompts.push([lbl]);
  }

  let seed = 20270101;
  function rand() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  const counts = {};
  for (const s of TURN_SYLLABLES_ONLY) counts[s] = 1;
  counts['Go'] = 1;

  const lengths = [2, 3, 3, 4, 4, 5];
  for (let i = 0; i < 81; i++) {
    const len = lengths[i % lengths.length];
    const pool = [...TURN_SYLLABLES_ONLY]
      .map(s => ({ s, c: counts[s] || 0, r: rand() }))
      .sort((a, b) => (a.c - b.c) || (a.r - b.r));

    const seq = [];
    let prevCons = '';
    for (let slot = 0; slot < len; slot++) {
      let idx = pool.findIndex(x => x.s[0] !== prevCons);
      if (idx === -1) idx = 0;
      const picked = pool.splice(idx, 1)[0];
      seq.push(picked.s);
      counts[picked.s] = (counts[picked.s] || 0) + 1;
      prevCons = picked.s[0];
    }
    if (i % 12 === 5) {
      seq.push('Go');
      counts['Go'] = (counts['Go'] || 0) + 1;
    }
    prompts.push(seq);
  }

  for (const lbl of ALL_VOICE_LABELS) {
    prompts.push([lbl]);
  }
  for (let i = 0; i < 81; i++) {
    const len = [3, 4, 4, 5][i % 4];
    const pool = [...TURN_SYLLABLES_ONLY]
      .map(s => ({ s, c: counts[s] || 0, r: rand() }))
      .sort((a, b) => (a.c - b.c) || (a.r - b.r));

    const seq = [];
    let prevCons = '';
    for (let slot = 0; slot < len; slot++) {
      let idx = pool.findIndex(x => x.s[0] !== prevCons);
      if (idx === -1) idx = 0;
      const picked = pool.splice(idx, 1)[0];
      seq.push(picked.s);
      counts[picked.s] = (counts[picked.s] || 0) + 1;
      prevCons = picked.s[0];
    }
    if (i % 10 === 4) {
      seq.push('Go');
      counts['Go'] = (counts['Go'] || 0) + 1;
    }
    prompts.push(seq);
  }

  const hardExtras = [
    ['La'], ['Lu'], ['Li'], ['La'], ['Lu'], ['Li'],
    ['Ra'], ['Ru'], ['Ri'], ['Gi'], ['Ji'], ['Tu'],
    ['La', 'Ta'], ['Lu', 'Tu'], ['Li', 'Ti'],
    ['Ta', 'La'], ['Tu', 'Lu'], ['Ti', 'Li'],
    ['Ra', 'La'], ['Ru', 'Lu'], ['Ri', 'Li'],
    ['La', 'Ru', 'Li'], ['Lu', 'Ra', 'La'], ['Li', 'Tu', 'Lu'],
    ['Ja', 'La', 'Ji', 'Li'], ['Gi', 'La', 'Ju', 'Lu'],
    ['Ba', 'La', 'Gu', 'Li'], ['Ta', 'Lu', 'Ri', 'La'],
    ['La', 'Lu', 'Li'], ['Tu', 'Tu']
  ];
  for (const p of hardExtras) prompts.push(p);

  return prompts;
}

const CTC_DRILL_PROMPTS = buildBalancedCtcPrompts();

// ============================================================================
// Pure-JS 16kHz WAV Encoder & Zero-Dependency ZIP Archive Builder
// ============================================================================
function encodeFloat32ToWavBytes(samples16k, sampleRate = 16000) {
  const numSamples = samples16k.length;
  const dataBytes = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  function writeStr(offset, str) {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  }

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, samples16k[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
    offset += 2;
  }
  return new Uint8Array(buffer);
}

const CRC32_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    tbl[i] = c >>> 0;
  }
  return tbl;
})();

function crc32Bytes(uint8Arr) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < uint8Arr.length; i++) {
    crc = CRC32_TABLE[(crc ^ uint8Arr[i]) & 0xFF] ^ (crc >>> 8);
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function buildUncompressedZipBlob(files) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const data = file.bytes;
    const crc = crc32Bytes(data);
    const size = data.length;

    const localHeader = new ArrayBuffer(30 + nameBytes.length);
    const lv = new DataView(localHeader);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    new Uint8Array(localHeader, 30).set(nameBytes);

    localParts.push(new Uint8Array(localHeader), data);

    const centralHeader = new ArrayBuffer(46 + nameBytes.length);
    const cv = new DataView(centralHeader);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    new Uint8Array(centralHeader, 46).set(nameBytes);

    centralParts.push(new Uint8Array(centralHeader));
    offset += 30 + nameBytes.length + size;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new ArrayBuffer(22);
  const ev = new DataView(eocd);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...localParts, ...centralParts, new Uint8Array(eocd)], { type: 'application/zip' });
}

const CTC_DB_NAME = 'rubiks_ctc_dataset_db_v1';
const CTC_STORE_NAME = 'clips';

function openCtcDatasetDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(CTC_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(CTC_STORE_NAME)) {
        db.createObjectStore(CTC_STORE_NAME, { keyPath: 'promptIdx' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveCtcClipToDB(record) {
  const db = await openCtcDatasetDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CTC_STORE_NAME, 'readwrite');
    tx.objectStore(CTC_STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getAllCtcClipsFromDB() {
  const db = await openCtcDatasetDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CTC_STORE_NAME, 'readonly');
    const req = tx.objectStore(CTC_STORE_NAME).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

async function clearAllCtcClipsFromDB() {
  const db = await openCtcDatasetDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(CTC_STORE_NAME, 'readwrite');
    tx.objectStore(CTC_STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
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
