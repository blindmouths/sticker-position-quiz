// 1. Prime & Color Definitions
const FACES = [
  { idx: 0, name: 'Red',    prime: 3,  rgb: '185, 0, 0',     normal: [ 1,  0,  0], u: [ 0,  0, -1], v: [ 0,  1,  0] },
  { idx: 1, name: 'Orange', prime: 11, rgb: '255, 89, 0',    normal: [-1,  0,  0], u: [ 0,  0,  1], v: [ 0,  1,  0] },
  { idx: 2, name: 'White',  prime: 2,  rgb: '255, 255, 255', normal: [ 0,  1,  0], u: [ 1,  0,  0], v: [ 0,  0, -1] },
  { idx: 3, name: 'Yellow', prime: 13, rgb: '255, 213, 0',   normal: [ 0, -1,  0], u: [ 1,  0,  0], v: [ 0,  0,  1] },
  { idx: 4, name: 'Green',  prime: 7,  rgb: '0, 155, 72',    normal: [ 0,  0,  1], u: [ 1,  0,  0], v: [ 0,  1,  0] },
  { idx: 5, name: 'Blue',   prime: 5,  rgb: '0, 69, 173',    normal: [ 0,  0, -1], u: [-1,  0,  0], v: [ 0,  1,  0] }
];

const MNEMONICS = {
  60: "towrs", 84: "new", 220: "fight", 308: "vicissitude",
  90: "bowre", 126: "god", 150: "space", 294: "fear",
  1210: "chain'd", 550: "alone", 1694: "babel", 1078: "mercie",
  585: "appetite", 819: "starrs", 2535: "clouds", 975: "satan",
  3549: "metropolis", 1911: "almightie", 7865: "harmonie", 9295: "attempt",
  3575: "center", 11011: "powers", 13013: "fruit", 7007: "secret",
  12: "tree", 20: "summons", 28: "insatiate", 44: "furious",
  18: "seed", 45: "earth", 63: "hand", 117: "spirit",
  50: "murmuring", 75: "meaning", 275: "motion", 325: "orbs",
  98: "disobedience", 147: "perdition", 539: "cool", 637: "conquest",
  242: "debate", 605: "sweet", 847: "toucht", 1573: "man",
  507: "hope", 845: "bloom", 1183: "pale", 1859: "wrauth"
};

const VOICE_ALIASES = {
  towers: "towrs", tower: "towrs",
  bower: "bowre", bowers: "bowre", bauer: "bowre",
  wrath: "wrauth",
  mercy: "mercie",
  stars: "starrs", star: "starrs",
  harmony: "harmonie",
  almighty: "almightie",
  chained: "chaind", chain: "chaind",
  touched: "toucht", touch: "toucht",
  pail: "pale", suite: "sweet",
  knew: "new", gnu: "new",
  men: "man",
  centre: "center", orb: "orbs",
  cloud: "clouds", power: "powers",
  trees: "tree",
  seeds: "seed", hands: "hand",
  summon: "summons", insatiable: "insatiate",
  babels: "babel", babble: "babel"
};

const NORM_WORD_TO_REAL = {};
for (const w of Object.values(MNEMONICS)) {
  NORM_WORD_TO_REAL[w.toLowerCase().replace(/[^a-z]/g, '')] = w;
}

function resolveSpokenWord(rawStr) {
  const cleaned = rawStr.toLowerCase().trim().replace(/[^a-z]/g, '');
  const canonical = VOICE_ALIASES[cleaned] || cleaned;
  return NORM_WORD_TO_REAL[canonical] || null;
}

const IS_TOUCH_DEVICE = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);

function focusInputIfDesktop(selectText = false) {
  if (IS_TOUCH_DEVICE) return;
  const input = document.getElementById('answer-input');
  if (!input) return;
  input.focus();
  if (selectText) input.select();
}

const ALL_24_ORIENTATIONS = [];
for (let t = 0; t < 6; t++) {
  for (let f = 0; f < 6; f++) {
    if (t !== f && Math.floor(t / 2) !== Math.floor(f / 2)) {
      ALL_24_ORIENTATIONS.push([t, f]);
    }
  }
}

// 2. Build all 54 Sticker Slots
const STICKERS = [];
for (let f = 0; f < 6; f++) {
  for (let row = -1; row <= 1; row++) {
    for (let col = -1; col <= 1; col++) {
      const face = FACES[f];
      const pos = [
        face.normal[0] + col * face.u[0] + row * face.v[0],
        face.normal[1] + col * face.u[1] + row * face.v[1],
        face.normal[2] + col * face.u[2] + row * face.v[2]
      ];
      const nonZero = Math.abs(pos[0]) + Math.abs(pos[1]) + Math.abs(pos[2]);
      const type = nonZero === 1 ? 'center' : (nonZero === 2 ? 'edge' : 'corner');

      const pieceFaces = [];
      if (pos[0] ===  1) pieceFaces.push(0);
      if (pos[0] === -1) pieceFaces.push(1);
      if (pos[1] ===  1) pieceFaces.push(2);
      if (pos[1] === -1) pieceFaces.push(3);
      if (pos[2] ===  1) pieceFaces.push(4);
      if (pos[2] === -1) pieceFaces.push(5);

      let number = null;
      let word = null;
      if (type !== 'center') {
        const pieceProd = pieceFaces.reduce((acc, idx) => acc * FACES[idx].prime, 1);
        number = pieceProd * face.prime;
        word = MNEMONICS[number];
      }

      STICKERS.push({ id: `${f}_${row}_${col}`, faceIdx: f, row, col, pos, type, number, word });
    }
  }
}

// Build/normalize Mirror Sliders UI
function ensureMirrorSlidersUI() {
  const group = document.getElementById('full-cube-mirror-group');
  const mirrorSel = document.getElementById('mirror-mode');
  const canvasEl = document.getElementById('cubeCanvas');
  if (!group || !mirrorSel || !canvasEl) return;

  const existingBox = document.getElementById('mirror-sliders-box');
  if (existingBox) existingBox.remove();

  let btn = document.getElementById('toggle-mirror-sliders-btn');
  if (!btn) {
    const row = document.createElement('div');
    row.style.cssText = 'display: flex; gap: 6px; width: 100%; min-width: 0;';
    mirrorSel.parentNode.insertBefore(row, mirrorSel);
    row.appendChild(mirrorSel);

    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn';
    btn.id = 'toggle-mirror-sliders-btn';
    btn.textContent = 'Sliders';
    btn.onclick = toggleMirrorSliders;
    row.appendChild(btn);
  } else if (btn.parentElement) {
    btn.parentElement.style.cssText = 'display: flex; gap: 6px; width: 100%; min-width: 0;';
  }

  mirrorSel.style.flex = '1';
  mirrorSel.style.minWidth = '0';
  mirrorSel.onchange = () => {
    saveSettings();
    updateMirrorSlidersVisibility();
    draw();
  };

  btn.style.cssText = 'padding: 6px 8px; font-size: 0.82rem; flex-shrink: 0; white-space: nowrap;';

  const box = document.createElement('div');
  box.id = 'mirror-sliders-box';
  box.className = 'hidden';
  box.style.cssText = 'width: 100%; max-width: 340px; margin: 4px 0 8px 0; display: flex; flex-direction: column; gap: 6px; background: var(--panel); padding: 8px 12px; border-radius: 8px; border: 1px solid var(--border);';
  box.innerHTML = `
    <div style="display: flex; justify-content: space-between; font-size: 0.78rem; color: var(--muted);">
      <span>Mirror Size</span>
      <span id="mirror-size-val">1.65x</span>
    </div>
    <input type="range" id="mirror-size-slider" min="0.8" max="2.6" step="0.05" value="1.65" oninput="onMirrorSliderChange()" />
    <div style="display: flex; justify-content: space-between; font-size: 0.78rem; color: var(--muted);">
      <span>Mirror Distance</span>
      <span id="mirror-dist-val">3.65</span>
    </div>
    <input type="range" id="mirror-dist-slider" min="1.8" max="5.5" step="0.05" value="3.65" oninput="onMirrorSliderChange()" />
  `;
  canvasEl.parentNode.insertBefore(box, canvasEl.nextSibling);
}

// Prevent iOS system keyboard from popping up when using on-page keypad,
// while still allowing direct tap on the input box if desired
function configureMobileInputSuppression() {
  const input = document.getElementById('answer-input');
  if (!input || !IS_TOUCH_DEVICE) return;

  input.setAttribute('inputmode', 'none');
  input.addEventListener('pointerdown', () => {
    input.removeAttribute('inputmode');
  });
  input.addEventListener('blur', () => {
    input.setAttribute('inputmode', 'none');
  });
}

// 3. Settings Persistence
const STORAGE_KEY = 'rubiks_prime_trainer_settings_v1';
const SETTING_IDS = [
  'display-mode', 'mirror-mode', 'mirror-size-slider', 'mirror-dist-slider',
  'scramble-target', 'orientation-mode', 'random-orient-order', 'top-prime',
  'front-prime', 'fixed-view-angle', 'piece-filter', 'session-mode',
  'show-counter', 'input-mode', 'voice-continuous'
];

function saveSettings() {
  try {
    const data = {};
    for (const id of SETTING_IDS) {
      const el = document.getElementById(id);
      if (el) data[id] = el.value;
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (e) {}
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);

    for (const id of SETTING_IDS) {
      if (id === 'front-prime') continue;
      const el = document.getElementById(id);
      if (el && data[id] !== undefined) el.value = data[id];
    }
    syncAdjacentFrontOptions(false);
    if (data['front-prime'] !== undefined) {
      const frontEl = document.getElementById('front-prime');
      if (frontEl && [...frontEl.options].some(o => o.value === String(data['front-prime']))) {
        frontEl.value = data['front-prime'];
      }
    }
  } catch (e) {}
}

function resetSavedSettings() {
  try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
  location.reload();
}

// 4. Scramble Engine
let currentColors = STICKERS.map(s => s.faceIdx);

function resetCubeColors() {
  currentColors = STICKERS.map(s => s.faceIdx);
}

function applyQuarterTurn(axis, layerSign) {
  const nextColors = [...currentColors];
  for (let i = 0; i < 54; i++) {
    const s = STICKERS[i];
    if (s.pos[axis] !== layerSign) continue;

    let [x, y, z] = s.pos;
    let [nx, ny, nz] = FACES[s.faceIdx].normal;

    function rotVec([vx, vy, vz]) {
      if (axis === 0) return [vx, -vz, vy];
      if (axis === 1) return [vz, vy, -vx];
      return [-vy, vx, vz];
    }

    const [rx, ry, rz] = rotVec([x, y, z]);
    const [rnx, rny, rnz] = rotVec([nx, ny, nz]);
    const targetFace = rnx === 1 ? 0 : rnx === -1 ? 1 : rny === 1 ? 2 : rny === -1 ? 3 : rnz === 1 ? 4 : 5;

    const destIdx = STICKERS.findIndex(d =>
      d.faceIdx === targetFace && d.pos[0] === rx && d.pos[1] === ry && d.pos[2] === rz
    );
    nextColors[destIdx] = currentColors[i];
  }
  currentColors = nextColors;
}

function scrambleCube() {
  resetCubeColors();
  const axes = [0, 1, 2];
  const layers = [-1, 1];
  let lastAxis = -1;
  for (let m = 0; m < 25; m++) {
    let axis = axes[Math.floor(Math.random() * 3)];
    if (axis === lastAxis) axis = (axis + 1) % 3;
    lastAxis = axis;
    const layer = layers[Math.floor(Math.random() * 2)];
    const turns = 1 + Math.floor(Math.random() * 3);
    for (let t = 0; t < turns; t++) applyQuarterTurn(axis, layer);
  }
}

function getActualStickerData(slotIdx) {
  const slot = STICKERS[slotIdx];
  const siblingIndices = STICKERS
    .map((s, idx) => ({ s, idx }))
    .filter(item => item.s.pos[0] === slot.pos[0] && item.s.pos[1] === slot.pos[1] && item.s.pos[2] === slot.pos[2])
    .map(item => item.idx);

  const pieceProd = siblingIndices.reduce((acc, idx) => acc * FACES[currentColors[idx]].prime, 1);
  const stickerPrime = FACES[currentColors[slotIdx]].prime;
  const number = pieceProd * stickerPrime;
  return { number, word: MNEMONICS[number] };
}

// 5. Quiz & Orientation State
let visibleCenters = [];
let targetSlotIdx = 0;
let requiredAnswers = [];
let answerStep = 0;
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
    if (validFronts.some(f => f.idx === prevFront)) frontSel.value = prevFront;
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

  const isMirrors = isFullCube && mirrorSel.value === 'mirrors';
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

function onSettingsChange() {
  const display = document.getElementById('display-mode').value;
  const orientMode = document.getElementById('orientation-mode').value;
  const sessionMode = document.getElementById('session-mode').value;

  if (display === 'nocenters' && orientMode === 'random') {
    document.getElementById('orientation-mode').value = 'fixed_both';
  }

  const activeOrient = document.getElementById('orientation-mode').value;
  const isFullCube = display === 'full_solved' || display === 'full_scrambled';

  document.getElementById('full-cube-mirror-group').classList.toggle('hidden', !isFullCube);
  updateMirrorSlidersVisibility();
  document.getElementById('scramble-answer-group').classList.toggle('hidden', display !== 'full_scrambled');
  document.getElementById('random-orient-sub-group').classList.toggle('hidden', activeOrient !== 'random');

  const showTop = activeOrient === 'fixed_both' || activeOrient === 'fixed_top';
  const showFront = activeOrient === 'fixed_both' || activeOrient === 'fixed_front';
  const showViewAngle = activeOrient !== 'random';

  document.getElementById('fixed-top-group').classList.toggle('hidden', !showTop);
  document.getElementById('fixed-front-group').classList.toggle('hidden', !showFront);
  document.getElementById('fixed-view-group').classList.toggle('hidden', !showViewAngle);
  document.getElementById('endless-counter-group').classList.toggle('hidden', sessionMode !== 'endless');

  saveSettings();
  completedCount = 0;
  orientationDeck = shuffleArray(ALL_24_ORIENTATIONS);
  buildDeck();
  startTurn();
}

function onInputModeChange() {
  const mode = document.getElementById('input-mode').value;
  const input = document.getElementById('answer-input');
  document.getElementById('numpad-container').classList.toggle('hidden', mode !== 'number');
  document.getElementById('keyboard-container').classList.toggle('hidden', mode !== 'word');
  input.placeholder = mode === 'number' ? 'Enter number...' : 'Enter word...';
  input.value = '';
  focusInputIfDesktop();
}

function getFilteredStickerIndices() {
  const filter = document.getElementById('piece-filter').value;
  return STICKERS
    .map((s, idx) => ({ s, idx }))
    .filter(item => {
      if (item.s.type === 'center') return false;
      if (filter === 'edges') return item.s.type === 'edge';
      if (filter === 'corners') return item.s.type === 'corner';
      return true;
    })
    .map(item => item.idx);
}

function buildDeck() {
  deckQueue = shuffleArray(getFilteredStickerIndices());
  deckTotal = deckQueue.length;
}

function updateStatusBar() {
  const sessionMode = document.getElementById('session-mode').value;
  const showCounter = document.getElementById('show-counter').value;
  const bar = document.getElementById('status-bar');

  if (sessionMode === 'deck') {
    bar.textContent = `Completed: ${completedCount} / ${deckTotal}`;
  } else {
    bar.textContent = showCounter === 'show' ? `Completed: ${completedCount}` : '';
  }
}

function setBasisFromTopFront(topIdx, frontIdx) {
  const U = FACES[topIdx].normal;
  const F = FACES[frontIdx].normal;
  const R = [
    U[1]*F[2] - U[2]*F[1],
    U[2]*F[0] - U[0]*F[2],
    U[0]*F[1] - U[1]*F[0]
  ];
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

function startTurn() {
  turnLocked = false;
  answerStep = 0;
  const input = document.getElementById('answer-input');
  input.value = '';
  document.getElementById('feedback').textContent = '';

  const display = document.getElementById('display-mode').value;
  const orientMode = document.getElementById('orientation-mode').value;
  const sessionMode = document.getElementById('session-mode').value;

  if (sessionMode === 'deck' && deckQueue.length === 0) {
    turnLocked = true;
    document.getElementById('status-bar').textContent = `Completed: ${completedCount} / ${deckTotal} — Finished!`;
    document.getElementById('prompt-label').textContent = 'All stickers in this set completed!';
    document.getElementById('feedback').style.color = 'var(--good)';
    document.getElementById('feedback').innerHTML = `<button class="btn btn-primary" onclick="onSettingsChange()">Restart Deck</button>`;
    return;
  }

  if (sessionMode === 'deck') {
    targetSlotIdx = deckQueue.pop();
  } else {
    const pool = getFilteredStickerIndices();
    targetSlotIdx = pool[Math.floor(Math.random() * pool.length)];
  }
  updateStatusBar();

  if (display === 'full_scrambled') scrambleCube();
  else resetCubeColors();

  if (display === 'centers6') {
    visibleCenters = [0, 1, 2, 3, 4, 5];
  } else if (display === 'centers2') {
    const c1 = Math.floor(Math.random() * 6);
    const adj = [0, 1, 2, 3, 4, 5].filter(i => areAdjacentFaces(c1, i));
    visibleCenters = [c1, adj[Math.floor(Math.random() * adj.length)]];
  } else {
    visibleCenters = [];
  }

  let topIdx, frontIdx;
  if (orientMode === 'fixed_both') {
    topIdx = parseInt(document.getElementById('top-prime').value, 10);
    frontIdx = parseInt(document.getElementById('front-prime').value, 10);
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

  const banner = document.getElementById('orientation-banner');
  banner.textContent = display === 'nocenters_header'
    ? `Top: ${FACES[topIdx].prime}   |   Front: ${FACES[frontIdx].prime}`
    : '';

  const solvedSlot = STICKERS[targetSlotIdx];
  if (display === 'full_scrambled') {
    const scramTarget = document.getElementById('scramble-target').value;
    const actualData = getActualStickerData(targetSlotIdx);
    if (scramTarget === 'solved') {
      requiredAnswers = [{ label: 'Solved Position Sticker', number: solvedSlot.number, word: solvedSlot.word }];
    } else if (scramTarget === 'actual') {
      requiredAnswers = [{ label: 'Actual Scrambled Sticker', number: actualData.number, word: actualData.word }];
    } else if (scramTarget === 'actual_solved') {
      requiredAnswers = [
        { label: 'Step 1 of 2: Actual Scrambled Sticker', number: actualData.number, word: actualData.word },
        { label: 'Step 2 of 2: Solved Position Sticker', number: solvedSlot.number, word: solvedSlot.word }
      ];
    } else {
      requiredAnswers = [
        { label: 'Step 1 of 2: Solved Position Sticker', number: solvedSlot.number, word: solvedSlot.word },
        { label: 'Step 2 of 2: Actual Scrambled Sticker', number: actualData.number, word: actualData.word }
      ];
    }
  } else {
    requiredAnswers = [{ label: 'Identify the highlighted sticker', number: solvedSlot.number, word: solvedSlot.word }];
  }

  updatePromptLabel();
  draw();
  if (!isListening) focusInputIfDesktop();
}

function updatePromptLabel() {
  document.getElementById('prompt-label').textContent = requiredAnswers[answerStep].label;
}

// 6. 3D Canvas Rendering + Dynamic Back Mirrors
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
    scale: scaleEl ? parseFloat(scaleEl.value) : 1.65,
    dist: distEl ? parseFloat(distEl.value) : 3.65
  };
}

function project([x, y, z], useMirrorFov = false) {
  if (!useMirrorFov) {
    const fov = 430 / (5.5 - z);
    return { x: canvas.width / 2 + x * fov, y: canvas.height / 2 - y * fov, z };
  }
  const { scale, dist } = getMirrorParams();
  const camZ = 5.6 + (dist - 1.8) * 0.75 + (scale - 0.8) * 1.15;
  const fov = 410 / (camZ - z);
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

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const display = document.getElementById('display-mode').value;
  const isFullCube = display === 'full_solved' || display === 'full_scrambled';
  const useMirrors = isFullCube && document.getElementById('mirror-mode').value === 'mirrors';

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
        const isTarget = idx === targetSlotIdx;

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
    const isTarget = idx === targetSlotIdx;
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

// 7. Drag-to-Rotate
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

// 8. Keyboard & Submission
function buildQwertyKeyboard() {
  const rows = [
    ['Q','W','E','R','T','Y','U','I','O','P'],
    ['A','S','D','F','G','H','J','K','L',"'"],
    ['Z','X','C','V','B','N','M','⌫','Clear']
  ];
  rows.forEach((keys, idx) => {
    const container = document.getElementById(`row-${idx + 1}`);
    container.innerHTML = keys.map(k => {
      if (k === '⌫') return `<button type="button" class="btn" style="max-width:52px" onclick="backspaceInput()">⌫</button>`;
      if (k === 'Clear') return `<button type="button" class="btn" style="max-width:64px" onclick="clearInput()">Clear</button>`;
      return `<button type="button" class="btn" onclick="appendChar('${k.toLowerCase()}')">${k}</button>`;
    }).join('');
  });
}

function appendChar(ch) {
  const input = document.getElementById('answer-input');
  input.value += ch;
  focusInputIfDesktop();
}
function backspaceInput() {
  const input = document.getElementById('answer-input');
  input.value = input.value.slice(0, -1);
  focusInputIfDesktop();
}
function clearInput() {
  const input = document.getElementById('answer-input');
  input.value = '';
  focusInputIfDesktop();
}

document.getElementById('answer-input').addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); submitGuess(); }
});

function normalizeWord(str) {
  return str.toLowerCase().trim().replace(/[^a-z]/g, '');
}

function submitGuess(fromVoice = false) {
  if (turnLocked) return;
  const input = document.getElementById('answer-input');
  const raw = input.value.trim();
  if (!raw) return;

  const mode = document.getElementById('input-mode').value;
  const target = requiredAnswers[answerStep];
  const feedback = document.getElementById('feedback');

  let isCorrect = false;
  if (mode === 'number') {
    const parsed = parseInt(raw.replace(/\D/g, ''), 10);
    isCorrect = parsed === target.number;
  } else {
    const resolved = resolveSpokenWord(raw);
    isCorrect = normalizeWord(resolved || raw) === normalizeWord(target.word);
  }

  if (isCorrect) {
    answerStep++;
    input.value = '';
    if (answerStep < requiredAnswers.length) {
      feedback.style.color = 'var(--good)';
      feedback.textContent = `First part right (${target.number} / ${target.word})! Now enter the second.`;
      updatePromptLabel();
      focusInputIfDesktop();
    } else {
      turnLocked = true;
      completedCount++;
      updateStatusBar();
      feedback.style.color = 'var(--good)';
      const summary = requiredAnswers.map(a => `${a.number} (${a.word})`).join(' → ');
      feedback.textContent = `Correct! ${summary}`;
      setTimeout(startTurn, 750);
    }
  } else if (!fromVoice) {
    feedback.style.color = 'var(--bad)';
    feedback.textContent = `Not "${raw}" — try again!`;
    focusInputIfDesktop(true);
  }
}

// 9. Voice Recognition
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;
let isListening = false;
let wantContinuous = false;
let lastProcessedTranscript = '';

if (SpeechRecognition) {
  recognition = new SpeechRecognition();
  recognition.lang = 'en-US';
  recognition.interimResults = true;
  recognition.maxAlternatives = 5;

  recognition.onstart = () => {
    isListening = true;
    lastProcessedTranscript = '';
    const btn = document.getElementById('mic-btn');
    btn.classList.add('listening');
    btn.textContent = 'Stop';
  };

  recognition.onend = () => {
    isListening = false;
    const btn = document.getElementById('mic-btn');
    btn.classList.remove('listening');
    btn.textContent = 'Mic';
    if (wantContinuous && document.getElementById('voice-continuous').value === 'continuous') {
      try { recognition.start(); } catch (e) {}
    }
  };

  recognition.onresult = (event) => {
    if (turnLocked) return;
    const mode = document.getElementById('input-mode').value;
    const input = document.getElementById('answer-input');
    const target = requiredAnswers[answerStep];

    let latestText = '';
    let isFinal = false;

    for (let i = event.resultIndex; i < event.results.length; i++) {
      const res = event.results[i];
      if (res.isFinal) isFinal = true;

      for (let alt = 0; alt < res.length; alt++) {
        const candidate = res[alt].transcript.trim();
        latestText = candidate;

        if (mode === 'number') {
          const num = parseSpokenNumber(candidate);
          if (num !== null && num === target.number) {
            input.value = String(num);
            submitGuess(true);
            if (document.getElementById('voice-continuous').value === 'single') {
              wantContinuous = false;
              recognition.stop();
            } else {
              try { recognition.stop(); } catch (e) {}
            }
            return;
          }
        } else {
          const wordsToTest = [candidate, ...candidate.split(/\s+/)];
          for (const w of wordsToTest) {
            const resolved = resolveSpokenWord(w);
            if (resolved && normalizeWord(resolved) === normalizeWord(target.word)) {
              input.value = target.word;
              submitGuess(true);
              if (document.getElementById('voice-continuous').value === 'single') {
                wantContinuous = false;
                recognition.stop();
              } else {
                try { recognition.stop(); } catch (e) {}
              }
              return;
            }
          }
        }
      }
    }

    if (mode === 'number') {
      const parsed = parseSpokenNumber(latestText);
      input.value = parsed !== null ? String(parsed) : latestText;
    } else {
      const resolved = resolveSpokenWord(latestText);
      input.value = resolved || latestText.toLowerCase();
    }

    if (isFinal && latestText !== lastProcessedTranscript) {
      lastProcessedTranscript = latestText;
      submitGuess(false);
      if (document.getElementById('voice-continuous').value === 'single') {
        wantContinuous = false;
        recognition.stop();
      }
    }
  };
}

function toggleVoice() {
  if (!recognition) {
    document.getElementById('feedback').style.color = 'var(--bad)';
    document.getElementById('feedback').textContent = 'Voice input is not supported in this browser.';
    return;
  }
  if (isListening || wantContinuous) {
    wantContinuous = false;
    recognition.stop();
  } else {
    wantContinuous = document.getElementById('voice-continuous').value === 'continuous';
    recognition.start();
  }
}

function parseSpokenNumber(text) {
  const directDigits = text.replace(/[^0-9]/g, '');
  if (directDigits.length > 0) return parseInt(directDigits, 10);

  const small = {
    zero:0, one:1, two:2, to:2, too:2, three:3, four:4, for:4, five:5,
    six:6, seven:7, eight:8, ate:8, nine:9, ten:10, eleven:11, twelve:12,
    thirteen:13, fourteen:14, fifteen:15, sixteen:16, seventeen:17,
    eighteen:18, nineteen:19, twenty:20, thirty:30, forty:40, fifty:50,
    sixty:60, seventy:70, eighty:80, ninety:90
  };
  const words = text.toLowerCase().replace(/-/g, ' ').split(/\s+/);
  let total = 0, current = 0, found = false;
  for (const w of words) {
    if (w in small) { current += small[w]; found = true; }
    else if (w === 'hundred') { current = (current || 1) * 100; found = true; }
    else if (w === 'thousand') { total += (current || 1) * 1000; current = 0; found = true; }
  }
  return found ? total + current : null;
}

// Init
ensureMirrorSlidersUI();
configureMobileInputSuppression();
populateOrientationDropdowns();
buildQwertyKeyboard();
loadSettings();
onMirrorSliderChange();
onInputModeChange();
onSettingsChange();
