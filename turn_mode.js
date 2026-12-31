// Interactive Turning Mode: WCA/Syllable Converter, Unlimited Undo/Redo, Local Whisper ASR + Phonetic CV Decoder, Cross & F2L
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
// High-Precision English-to-CV Syllable Phonetic Decoder for Whisper
// ============================================================================
function parseWhisperSyllableOutput(transcript) {
  if (!transcript) return [];
  // Strip Whisper bracketed non-speech tags like [BLANK_AUDIO], (music), etc.
  const noTags = transcript.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ');
  const words = noTags.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);
  const parsed = [];

  function pushSyllable(syl) {
    const moves = parseMoveNotationString(syl);
    if (moves.length > 0) parsed.push({ move: moves[0], label: syl });
  }

  function mapConsonant(onset) {
    if (/^(th|t|d)/.test(onset)) return 'T';
    if (/^(wr|r)/.test(onset)) return 'R';
    if (/^b/.test(onset)) return 'B';
    if (/^(gh|g|k|c)/.test(onset)) return 'G';
    if (/^(ch|j)/.test(onset)) return 'J';
    if (/^l/.test(onset)) return 'L';
    return null;
  }

  // Map English vowel clusters accurately to CV vowels:
  // 'u' = long /uː/ ("oo", "ew", "ue", "ui", final "o" like "to"/"do")
  // 'i' = long /iː/ or /ɪ/ ("ee", "ea", "ie", "i", "y")
  // 'a' = open /ɑː/, /ʌ/ ("uh"), /ɔː/, /ʊ/ ("good"), /æ/
  function mapVowel(vStr, isFinalSyllable) {
    if (/^(oo|ou|ew|ue|ui)/.test(vStr)) return 'u';
    if (vStr === 'o' && isFinalSyllable) return 'u';
    if (/^(ee|ea|ei|ie|y|i)/.test(vStr)) return 'i';
    if (vStr === 'e' && !isFinalSyllable) return 'i';
    return 'a';
  }

  // Exact phonetic mappings for how Whisper spells each CV syllable in English words
  const wordOverrides = {
    // T-row: Ta (tah/tuh), Tu (too), Ti (tea)
    the: ['Ta'], a: ['Ta'], uh: ['Ta'], ah: ['Ta'], ta: ['Ta'], tah: ['Ta'], tuh: ['Ta'],
    tub: ['Ta'], tug: ['Ta'], touch: ['Ta'], tough: ['Ta'], ton: ['Ta'], top: ['Ta'],
    to: ['Tu'], too: ['Tu'], two: ['Tu'], tu: ['Tu'], through: ['Tu'], true: ['Tu'], tube: ['Tu'], tune: ['Tu'],
    tea: ['Ti'], tee: ['Ti'], t: ['Ti'], ti: ['Ti'], team: ['Ti'], teen: ['Ti'], teeth: ['Ti'],

    // R-row: Ra (rah/ruh), Ru (roo), Ri (ree)
    are: ['Ra'], our: ['Ra'], raw: ['Ra'], ra: ['Ra'], rah: ['Ra'], ruh: ['Ra'],
    run: ['Ra'], rub: ['Ra'], rug: ['Ra'], rough: ['Ra'], rock: ['Ra'], rod: ['Ra'],
    rue: ['Ru'], ru: ['Ru'], roo: ['Ru'], room: ['Ru'], rude: ['Ru'], roof: ['Ru'], root: ['Ru'],
    re: ['Ri'], ri: ['Ri'], ree: ['Ri'], read: ['Ri'], reed: ['Ri'], real: ['Ri'], reach: ['Ri'],

    // B-row: Ba (bah/buh), Bu (boo), Bi (bee)
    bar: ['Ba'], bah: ['Ba'], ba: ['Ba'], buh: ['Ba'],
    but: ['Ba'], bug: ['Ba'], bus: ['Ba'], bud: ['Ba'], buck: ['Ba'], box: ['Ba'], bob: ['Ba'],
    boo: ['Bu'], bu: ['Bu'], boom: ['Bu'], boot: ['Bu'], blue: ['Bu'], blew: ['Bu'],
    be: ['Bi'], bee: ['Bi'], b: ['Bi'], bi: ['Bi'], beat: ['Bi'], bean: ['Bi'], beach: ['Bi'],

    // G-row (hard G): Ga (gah/guh), Gu (goo), Gi (ghee/gear)
    got: ['Ga'], ga: ['Ga'], gah: ['Ga'], guh: ['Ga'], good: ['Ga'],
    gum: ['Ga'], gun: ['Ga'], gut: ['Ga'], guy: ['Ga'], god: ['Ga'], golf: ['Ga'],
    goo: ['Gu'], gu: ['Gu'], goop: ['Gu'], goof: ['Gu'], goose: ['Gu'],
    ghee: ['Gi'], gi: ['Gi'], gui: ['Gi'], geek: ['Gi'], gear: ['Gi'], geese: ['Gi'], give: ['Gi'], key: ['Gi'], ki: ['Gi'],

    // J-row (soft J/G): Ja (jah/juh), Ju (joo), Ji (jee/G)
    ja: ['Ja'], jah: ['Ja'], juh: ['Ja'], job: ['Ja'], jar: ['Ja'], jaw: ['Ja'], jog: ['Ja'], john: ['Ja'],
    jeff: ['Ja'], just: ['Ja'], judge: ['Ja'], jug: ['Ja'], jump: ['Ja'], junk: ['Ja'],
    jew: ['Ju'], ju: ['Ju'], joo: ['Ju'], june: ['Ju'], juice: ['Ju'], jute: ['Ju'], you: ['Ju'],
    jee: ['Ji'], ji: ['Ji'], g: ['Ji'], gee: ['Ji'], jeep: ['Ji'], jean: ['Ji'], gene: ['Ji'],

    // L-row: La (lah/luh), Lu (loo), Li (lee)
    la: ['La'], lah: ['La'], luh: ['La'], law: ['La'], lot: ['La'], lock: ['La'], log: ['La'],
    love: ['La'], luck: ['La'], lug: ['La'], lump: ['La'], lunch: ['La'],
    lou: ['Lu'], lu: ['Lu'], loo: ['Lu'], lieu: ['Lu'], loop: ['Lu'], luke: ['Lu'], loose: ['Lu'],
    lee: ['Li'], li: ['Li'], lea: ['Li'], lead: ['Li'], leave: ['Li'], leaf: ['Li'], leap: ['Li'],

    // Command word
    go: ['Go'],

    // Common 2-syllable merged words Whisper produces on rapid bursts
    taboo: ['Ta', 'Bu'], tarry: ['Ta', 'Ri'], terry: ['Ta', 'Ri'], tully: ['Ta', 'Li'],
    ruby: ['Ru', 'Bi'], rudy: ['Ru', 'Di'], riley: ['Ri', 'Li'],
    bally: ['Ba', 'Li'], billy: ['Bi', 'Li'], bully: ['Bu', 'Li'],
    jolly: ['Ja', 'Li'], julie: ['Ju', 'Li'], gally: ['Ga', 'Li'], gully: ['Ga', 'Li'],
    jiga: ['Ji', 'Ga'], giga: ['Gi', 'Ga'], riga: ['Ri', 'Ga'], ragi: ['Ra', 'Gi']
  };

  for (const w of words) {
    if (w === 'go' || w === 'apply' || w === 'execute') {
      parsed.push({ command: 'go', label: 'Go' });
      continue;
    }

    if (wordOverrides[w]) {
      for (const syl of wordOverrides[w]) pushSyllable(syl);
      continue;
    }

    // Fallback CV chunker for multi-syllable merged words (e.g., "ragiriga" -> Ra Gi Ri Ga)
    const chunkRegex = /(th|wr|gh|ch|[trbgjldkc])([aeiouy]+)/g;
    const chunks = [];
    let match;
    while ((match = chunkRegex.exec(w)) !== null) {
      chunks.push({ onset: match[1], vowels: match[2] });
    }

    if (chunks.length > 0) {
      for (let cIdx = 0; cIdx < chunks.length; cIdx++) {
        const ch = chunks[cIdx];
        // Soft 'g' before 'e'/'i'/'y' in English words (like "gee", "geese" handled above, "giraffe" -> Ji)
        let cons = mapConsonant(ch.onset);
        if (ch.onset === 'g' && /^[eiy]/.test(ch.vowels) && !/^ge[ea]/.test(w)) {
          cons = 'J';
        }
        if (!cons) continue;
        // Skip silent trailing 'e'
        if (cIdx > 0 && cIdx === chunks.length - 1 && ch.vowels === 'e' && w.endsWith('e') && chunks[cIdx - 1].vowels !== 'e') {
          continue;
        }
        const isLast = cIdx === chunks.length - 1;
        const vow = mapVowel(ch.vowels, isLast);
        pushSyllable(cons + vow);
      }
    }
  }
  return parsed;
}

// ============================================================================
// Local Whisper (@huggingface/transformers) Pipeline Loader & Transcriber
// ============================================================================
const TRANSFORMERS_ESM_URL = [
  'https:', '//', 'cdn.', 'jsdelivr', '.net', '/npm/@huggingface/transformers@3.4.0/dist/transformers.min.js'
].join('');

let whisperTranscriber = null;
let whisperLoadedModelId = null;
let whisperLoadPromise = null;
let whisperPromptTokenIds = null;

function getSelectedWhisperModelId() {
  return document.getElementById('tm-whisper-model')?.value || 'Xenova/whisper-tiny.en';
}

async function ensureWhisperTinyReady() {
  const targetModelId = getSelectedWhisperModelId();
  if (whisperTranscriber && whisperLoadedModelId === targetModelId) return whisperTranscriber;
  if (whisperLoadPromise) return whisperLoadPromise;

  whisperLoadPromise = (async () => {
    const fb = document.getElementById('tm-feedback');
    const shortName = targetModelId.includes('base') ? 'Whisper Base (~55MB)' : 'Whisper Tiny (~40MB)';
    if (fb) {
      fb.style.color = 'var(--muted)';
      fb.textContent = `Loading ${shortName} (cached after first download)...`;
    }

    const transformers = await import(TRANSFORMERS_ESM_URL);
    if (transformers.env) {
      transformers.env.allowLocalModels = false;
      transformers.env.useBrowserCache = true;
    }

    whisperTranscriber = await transformers.pipeline(
      'automatic-speech-recognition',
      targetModelId,
      {
        dtype: 'q8',
        device: 'wasm',
        progress_callback: (info) => {
          if (!fb || !info) return;
          if (info.status === 'progress' && typeof info.progress === 'number') {
            fb.style.color = 'var(--muted)';
            fb.textContent = `Downloading ${shortName}: ${Math.round(info.progress)}%...`;
          } else if (info.status === 'ready') {
            fb.style.color = 'var(--muted)';
            fb.textContent = `Initializing ${shortName}...`;
          }
        }
      }
    );
    whisperLoadedModelId = targetModelId;

    try {
      if (whisperTranscriber.tokenizer && typeof whisperTranscriber.tokenizer.get_prompt_ids === 'function') {
        whisperPromptTokenIds = whisperTranscriber.tokenizer.get_prompt_ids(
          'Ta Tu Ti Ra Ru Ri Ba Bu Bi Ga Gu Gi Ja Ju Ji La Lu Li Go.'
        );
      }
    } catch (e) {
      whisperPromptTokenIds = null;
    }

    if (fb) {
      fb.style.color = 'var(--good)';
      fb.textContent = `${shortName} ready! Tap Mic to speak single turns or rapid bursts.`;
    }
    return whisperTranscriber;
  })();

  try {
    const res = await whisperLoadPromise;
    whisperLoadPromise = null;
    return res;
  } catch (err) {
    whisperLoadPromise = null;
    const fb = document.getElementById('tm-feedback');
    if (fb) {
      fb.style.color = 'var(--bad)';
      fb.textContent = 'Whisper load failed: ' + (err.message || err);
    }
    throw err;
  }
}

async function transcribeFloat32AudioWithWhisper(audio16k) {
  const pipe = await ensureWhisperTinyReady();
  const opts = {
    chunk_length_s: 10,
    stride_length_s: 2,
    return_timestamps: false
  };
  if (whisperPromptTokenIds) {
    opts.prompt_ids = whisperPromptTokenIds;
  }
  const out = await pipe(audio16k, opts);
  return (out && out.text) ? out.text.trim() : '';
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
