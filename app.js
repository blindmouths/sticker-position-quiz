const IS_TOUCH_DEVICE = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);

function focusInputIfDesktop(selectText = false) {
  if (IS_TOUCH_DEVICE) return;
  const input = document.getElementById('answer-input');
  if (!input) return;
  input.focus();
  if (selectText) input.select();
}

// Factor Filter State
const PRIME_FACES_ORDERED = [
  { prime: 2,  name: 'White',  rgb: '255, 255, 255' },
  { prime: 3,  name: 'Red',    rgb: '185, 0, 0' },
  { prime: 5,  name: 'Blue',   rgb: '0, 69, 173' },
  { prime: 7,  name: 'Green',  rgb: '0, 155, 72' },
  { prime: 11, name: 'Orange', rgb: '255, 89, 0' },
  { prime: 13, name: 'Yellow', rgb: '255, 213, 0' }
];
let factorFilterEnabled = false;
let factorRules = { 2: 'any', 3: 'any', 5: 'any', 7: 'any', 11: 'any', 13: 'any' };

function stickerMatchesRules(num, rules) {
  if (!num) return false;
  for (const { prime } of PRIME_FACES_ORDERED) {
    const rule = rules[prime] || 'any';
    if (rule === 'any') continue;
    const divP = (num % prime) === 0;
    const divP2 = (num % (prime * prime)) === 0;
    if (rule === 'div_p' && !divP) return false;
    if (rule === 'div_p2' && !divP2) return false;
    if (rule === 'not_p2' && (!divP || divP2)) return false;
    if (rule === 'no_p' && divP) return false;
  }
  return true;
}

function getPoolForPieceAndRules(pieceFilter, useFactors, rules) {
  const edges = STICKERS
    .map((s, idx) => ({ s, idx }))
    .filter(item => item.s.type === 'edge' && (!useFactors || stickerMatchesRules(item.s.number, rules)))
    .map(item => item.idx);

  const corners = STICKERS
    .map((s, idx) => ({ s, idx }))
    .filter(item => item.s.type === 'corner' && (!useFactors || stickerMatchesRules(item.s.number, rules)))
    .map(item => item.idx);

  if (pieceFilter === 'edges') return { items: edges, valid: edges.length > 0, countText: `${edges.length} edge${edges.length === 1 ? '' : 's'}` };
  if (pieceFilter === 'corners') return { items: corners, valid: corners.length > 0, countText: `${corners.length} corner${corners.length === 1 ? '' : 's'}` };
  if (pieceFilter === 'pair') {
    const pairCount = Math.min(corners.length, edges.length);
    return {
      corners,
      edges,
      valid: pairCount > 0,
      countText: `${pairCount} pair${pairCount === 1 ? '' : 's'} (${corners.length}C, ${edges.length}E)`
    };
  }
  const both = [...edges, ...corners];
  return { items: both, valid: both.length > 0, countText: `${both.length} sticker${both.length === 1 ? '' : 's'}` };
}

// 1. Dynamic UI Setup
function ensureDynamicUI() {
  const mirrorSel = document.getElementById('mirror-mode');
  if (mirrorSel) {
    const mirrorOpt = [...mirrorSel.options].find(o => o.value === 'mirrors');
    if (mirrorOpt) mirrorOpt.textContent = 'Mirrors';
  }

  // Keep Sticker Set focused on Piece Type (Edges, Corners, Both, Corner + Edge Pair)
  const pieceSel = document.getElementById('piece-filter');
  const pieceGroup = pieceSel ? pieceSel.closest('.control-group') : null;
  if (pieceSel && ![...pieceSel.options].some(o => o.value === 'pair')) {
    const opt = document.createElement('option');
    opt.value = 'pair';
    opt.textContent = 'Corner + Edge Pair (24)';
    pieceSel.appendChild(opt);
  }

  // Add independent "Prime Factor Filter" toggle button right beside Sticker Set
  if (pieceGroup && !document.getElementById('toggle-factor-btn')) {
    const row = document.createElement('div');
    row.style.cssText = 'display: flex; gap: 6px; width: 100%; min-width: 0;';
    pieceSel.parentNode.insertBefore(row, pieceSel);
    row.appendChild(pieceSel);
    pieceSel.style.flex = '1';
    pieceSel.style.minWidth = '0';

    const fBtn = document.createElement('button');
    fBtn.type = 'button';
    fBtn.className = 'btn';
    fBtn.id = 'toggle-factor-btn';
    fBtn.textContent = 'Factors: Off';
    fBtn.style.cssText = 'padding: 6px 8px; font-size: 0.8rem; flex-shrink: 0; white-space: nowrap;';
    fBtn.onclick = toggleFactorFilter;
    row.appendChild(fBtn);
  }

  // Add Compact Prime Factor Matrix right below Sticker Set
  if (pieceGroup && !document.getElementById('factor-filter-group')) {
    const fGroup = document.createElement('div');
    fGroup.className = 'control-group hidden';
    fGroup.id = 'factor-filter-group';
    fGroup.style.gridColumn = '1 / -1';

    const rowsHtml = PRIME_FACES_ORDERED.map(({ prime, name, rgb }) => {
      const p2 = prime * prime;
      return `
        <div class="fac-row" data-prime="${prime}">
          <div class="fac-label">
            <span class="fac-dot" style="background: rgb(${rgb});"></span>
            <span><strong>${prime}</strong> <small style="color:var(--muted)">(${name})</small></span>
          </div>
          <div class="seg-row fac-btns">
            <button type="button" class="seg-btn active" data-rule="any" onclick="setFactorRule(${prime}, 'any')">Any</button>
            <button type="button" class="seg-btn" data-rule="div_p" onclick="setFactorRule(${prime}, 'div_p')">÷${prime}</button>
            <button type="button" class="seg-btn" data-rule="div_p2" onclick="setFactorRule(${prime}, 'div_p2')">÷${p2}</button>
            <button type="button" class="seg-btn" data-rule="not_p2" onclick="setFactorRule(${prime}, 'not_p2')">÷${prime} ¬${p2}</button>
            <button type="button" class="seg-btn" data-rule="no_p" onclick="setFactorRule(${prime}, 'no_p')">No ${prime}</button>
          </div>
        </div>
      `;
    }).join('');

    fGroup.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2px;">
        <label style="margin:0;">Factor Filter (<span id="factor-match-count" style="color:var(--accent); text-transform:none;">48 stickers</span>)</label>
        <button type="button" class="btn" style="padding:2px 8px; font-size:0.74rem;" onclick="resetFactorRules()">Clear All</button>
      </div>
      <div class="fac-grid">${rowsHtml}</div>
    `;
    pieceGroup.parentNode.insertBefore(fGroup, pieceGroup.nextSibling);
  }

  // Add "Deck Tracks" dropdown next to Session Mode
  const sessionSel = document.getElementById('session-mode');
  const sessionGroup = sessionSel ? sessionSel.closest('.control-group') : null;
  if (sessionGroup && !document.getElementById('deck-basis-group')) {
    const deckGroup = document.createElement('div');
    deckGroup.className = 'control-group hidden';
    deckGroup.id = 'deck-basis-group';
    deckGroup.innerHTML = `
      <label>Deck Tracks</label>
      <select id="deck-basis" onchange="onSettingsChange()">
        <option value="solved">Solved Positions</option>
        <option value="actual">Actual Scrambled Stickers</option>
      </select>
    `;
    sessionGroup.parentNode.insertBefore(deckGroup, sessionGroup.nextSibling);
  }

  // Inject Styles & Segmented Pill Controls for 4-Answer Pair Order
  const scrambleGroup = document.getElementById('scramble-answer-group');
  if (scrambleGroup && !document.getElementById('pair-order-group')) {
    const style = document.createElement('style');
    style.textContent = `
      button, .btn, .seg-btn, select, input { touch-action: manipulation; }
      .seg-row { display: flex; gap: 3px; background: #18181b; padding: 3px; border-radius: 6px; border: 1px solid var(--border); min-width: 0; }
      .seg-btn { flex: 1; background: transparent; color: var(--muted); border: none; border-radius: 4px; padding: 5px 5px; font-size: 0.76rem; font-weight: 600; cursor: pointer; transition: all 0.12s; white-space: nowrap; }
      .seg-btn.active { background: #0284c7; color: #ffffff; }
      .seg-btn:hover:not(.active):not(:disabled) { color: var(--text); background: #27272a; }
      .seg-btn:disabled { opacity: 0.28; cursor: not-allowed; }
      .fac-grid { display: flex; flex-direction: column; gap: 5px; background: #121215; padding: 7px; border-radius: 8px; border: 1px solid var(--border); }
      .fac-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      .fac-label { display: flex; align-items: center; gap: 6px; font-size: 0.8rem; min-width: 82px; white-space: nowrap; }
      .fac-dot { width: 10px; height: 10px; border-radius: 50%; border: 1px solid rgba(255,255,255,0.4); flex-shrink: 0; }
      .fac-btns { flex: 1; }
    `;
    document.head.appendChild(style);

    const group = document.createElement('div');
    group.className = 'control-group hidden';
    group.id = 'pair-order-group';
    group.style.gridColumn = '1 / -1';
    group.innerHTML = `
      <label>4-Answer Pair Sequence (<span id="pair-seq-preview" style="color: var(--accent); text-transform: none;"></span>)</label>
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 6px;">
        <div class="seg-row" id="seg-group-by">
          <button type="button" class="seg-btn active" data-val="piece" onclick="setPairPref('group', 'piece')">Piece First</button>
          <button type="button" class="seg-btn" data-val="state" onclick="setPairPref('group', 'state')">State First</button>
        </div>
        <div class="seg-row" id="seg-piece-order">
          <button type="button" class="seg-btn active" data-val="corner_edge" onclick="setPairPref('order', 'corner_edge')">Corner → Edge</button>
          <button type="button" class="seg-btn" data-val="edge_corner" onclick="setPairPref('order', 'edge_corner')">Edge → Corner</button>
        </div>
      </div>
    `;
    scrambleGroup.parentNode.insertBefore(group, scrambleGroup.nextSibling);
  }

  // Mirror Sliders UI
  const group = document.getElementById('full-cube-mirror-group');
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
      <span id="mirror-size-val">1.05x</span>
    </div>
    <input type="range" id="mirror-size-slider" min="0.6" max="2.2" step="0.05" value="1.05" oninput="onMirrorSliderChange()" />
    <div style="display: flex; justify-content: space-between; font-size: 0.78rem; color: var(--muted);">
      <span>Mirror Distance</span>
      <span id="mirror-dist-val">2.65</span>
    </div>
    <input type="range" id="mirror-dist-slider" min="1.6" max="4.5" step="0.05" value="2.65" oninput="onMirrorSliderChange()" />
  `;
  canvasEl.parentNode.insertBefore(box, canvasEl.nextSibling);
}

function toggleFactorFilter() {
  factorFilterEnabled = !factorFilterEnabled;
  if (factorFilterEnabled) {
    // Ensure current pieceFilter is valid under current factorRules
    const pieceSel = document.getElementById('piece-filter');
    if (pieceSel && !getPoolForPieceAndRules(pieceSel.value, true, factorRules).valid) {
      const fallback = ['both', 'edges', 'corners', 'pair'].find(v => getPoolForPieceAndRules(v, true, factorRules).valid);
      if (fallback) pieceSel.value = fallback;
    }
  }
  syncFactorFilterUI();
  onSettingsChange();
}

function setFactorRule(prime, rule) {
  const pieceFilter = document.getElementById('piece-filter').value;
  const candidate = { ...factorRules, [prime]: rule };
  if (!getPoolForPieceAndRules(pieceFilter, true, candidate).valid) return;
  factorRules = candidate;
  syncFactorFilterUI();
  onSettingsChange();
}

function resetFactorRules() {
  factorRules = { 2: 'any', 3: 'any', 5: 'any', 7: 'any', 11: 'any', 13: 'any' };
  syncFactorFilterUI();
  onSettingsChange();
}

function syncFactorFilterUI() {
  const fBtn = document.getElementById('toggle-factor-btn');
  const container = document.getElementById('factor-filter-group');
  const pieceSel = document.getElementById('piece-filter');
  const pieceFilter = pieceSel ? pieceSel.value : 'both';

  if (fBtn) {
    fBtn.textContent = factorFilterEnabled ? 'Factors: On' : 'Factors: Off';
    fBtn.style.background = factorFilterEnabled ? '#0284c7' : '';
    fBtn.style.color = factorFilterEnabled ? '#ffffff' : '';
    fBtn.style.borderColor = factorFilterEnabled ? '#0284c7' : '';
  }

  if (pieceSel) {
    [...pieceSel.options].forEach(opt => {
      opt.disabled = factorFilterEnabled && !getPoolForPieceAndRules(opt.value, true, factorRules).valid;
    });
  }

  if (!container) return;
  container.classList.toggle('hidden', !factorFilterEnabled);

  const poolInfo = getPoolForPieceAndRules(pieceFilter, factorFilterEnabled, factorRules);
  const countEl = document.getElementById('factor-match-count');
  if (countEl) countEl.textContent = poolInfo.countText;

  container.querySelectorAll('.fac-row').forEach(row => {
    const prime = parseInt(row.dataset.prime, 10);
    const activeRule = factorRules[prime] || 'any';
    row.querySelectorAll('.seg-btn').forEach(btn => {
      const rule = btn.dataset.rule;
      btn.classList.toggle('active', rule === activeRule);
      if (rule === activeRule) {
        btn.disabled = false;
      } else {
        const testRules = { ...factorRules, [prime]: rule };
        btn.disabled = !getPoolForPieceAndRules(pieceFilter, true, testRules).valid;
      }
    });
  });
}

function configureMobileInputSuppression() {
  const input = document.getElementById('answer-input');
  if (!input || !IS_TOUCH_DEVICE) return;
  input.setAttribute('inputmode', 'none');
  input.addEventListener('pointerdown', () => input.removeAttribute('inputmode'));
  input.addEventListener('blur', () => input.setAttribute('inputmode', 'none'));
}

// 2. Settings & Pair Sequence Preferences
let pairGroupBy = 'piece';
let pairPieceOrder = 'corner_edge';

const STORAGE_KEY = 'rubiks_prime_trainer_settings_v1';
const SETTING_IDS = [
  'display-mode', 'mirror-mode', 'mirror-size-slider', 'mirror-dist-slider',
  'scramble-target', 'orientation-mode', 'random-orient-order', 'top-prime',
  'front-prime', 'fixed-view-angle', 'piece-filter', 'session-mode',
  'deck-basis', 'show-counter', 'input-mode', 'voice-continuous'
];

function setPairPref(type, val, triggerTurn = true) {
  if (type === 'group') pairGroupBy = val;
  if (type === 'order') pairPieceOrder = val;
  syncPairSegUI();
  if (triggerTurn) onSettingsChange();
}

function syncPairSegUI() {
  const grpRow = document.getElementById('seg-group-by');
  const ordRow = document.getElementById('seg-piece-order');
  if (grpRow) grpRow.querySelectorAll('.seg-btn').forEach(b => b.classList.toggle('active', b.dataset.val === pairGroupBy));
  if (ordRow) ordRow.querySelectorAll('.seg-btn').forEach(b => b.classList.toggle('active', b.dataset.val === pairPieceOrder));
  updatePairPreviewText();
}

function updatePairPreviewText() {
  const preview = document.getElementById('pair-seq-preview');
  if (!preview) return;
  const scramTarget = document.getElementById('scramble-target').value;
  const s1 = scramTarget === 'actual_solved' ? 'Actual' : 'Solved';
  const s2 = scramTarget === 'actual_solved' ? 'Solved' : 'Actual';
  const p1 = pairPieceOrder === 'corner_edge' ? 'Corner' : 'Edge';
  const p2 = pairPieceOrder === 'corner_edge' ? 'Edge' : 'Corner';

  preview.textContent = pairGroupBy === 'piece'
    ? `${s1} ${p1} → ${s2} ${p1} → ${s1} ${p2} → ${s2} ${p2}`
    : `${s1} ${p1} → ${s1} ${p2} → ${s2} ${p1} → ${s2} ${p2}`;
}

function saveSettings() {
  try {
    const data = { pairGroupBy, pairPieceOrder, factorFilterEnabled, factorRules };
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

    if (data.pairGroupBy) pairGroupBy = data.pairGroupBy;
    if (data.pairPieceOrder) pairPieceOrder = data.pairPieceOrder;
    if (typeof data.factorFilterEnabled === 'boolean') factorFilterEnabled = data.factorFilterEnabled;
    if (data.factorRules) factorRules = { ...factorRules, ...data.factorRules };

    for (const id of SETTING_IDS) {
      if (id === 'front-prime') continue;
      const el = document.getElementById(id);
      if (el && data[id] !== undefined) el.value = data[id];
    }
    const pieceSel = document.getElementById('piece-filter');
    if (pieceSel && !getPoolForPieceAndRules(pieceSel.value, factorFilterEnabled, factorRules).valid) {
      factorFilterEnabled = false;
    }

    syncAdjacentFrontOptions(false);
    if (data['front-prime'] !== undefined) {
      const frontEl = document.getElementById('front-prime');
      if (frontEl && [...frontEl.options].some(o => o.value === String(data['front-prime']))) {
        frontEl.value = data['front-prime'];
      }
    }
    syncPairSegUI();
    syncFactorFilterUI();
  } catch (e) {}
}

function resetSavedSettings() {
  try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
  location.reload();
}

// 3. Quiz & Orientation State
let visibleCenters = [];
let targetSlotIndices = [];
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
  const pieceFilter = document.getElementById('piece-filter').value;
  const scramTarget = document.getElementById('scramble-target').value;

  if (display === 'nocenters' && orientMode === 'random') {
    document.getElementById('orientation-mode').value = 'fixed_both';
    syncAdjacentFrontOptions(false);
  }

  const activeOrient = document.getElementById('orientation-mode').value;
  if (activeOrient === 'fixed_both') {
    syncAdjacentFrontOptions(false);
  }

  const isFullCube = display === 'full_solved' || display === 'full_scrambled';
  const isScrambledBoth = display === 'full_scrambled' && (scramTarget === 'solved_actual' || scramTarget === 'actual_solved');
  const showPairOrder = pieceFilter === 'pair' && isScrambledBoth;
  const showDeckBasis = sessionMode === 'deck' && display === 'full_scrambled';

  document.getElementById('full-cube-mirror-group').classList.toggle('hidden', !isFullCube);
  updateMirrorSlidersVisibility();
  document.getElementById('scramble-answer-group').classList.toggle('hidden', display !== 'full_scrambled');

  syncFactorFilterUI();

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

function buildDeck() {
  const filter = document.getElementById('piece-filter').value;
  const poolInfo = getPoolForPieceAndRules(filter, factorFilterEnabled, factorRules);

  if (filter === 'pair') {
    const corners = shuffleArray(poolInfo.corners);
    const edges = shuffleArray(poolInfo.edges);
    const len = Math.min(corners.length, edges.length);
    deckQueue = [];
    for (let i = 0; i < len; i++) deckQueue.push([corners[i], edges[i]]);
  } else {
    deckQueue = shuffleArray(poolInfo.items).map(idx => [idx]);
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

function buildRequiredAnswersForTurn(slots) {
  const display = document.getElementById('display-mode').value;
  const scramTarget = document.getElementById('scramble-target').value;
  eitherOrderMode = false;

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

function startTurn() {
  turnLocked = false;
  completedTurnAnswers = [];
  const input = document.getElementById('answer-input');
  input.value = '';
  document.getElementById('feedback').textContent = '';

  const display = document.getElementById('display-mode').value;
  const orientMode = document.getElementById('orientation-mode').value;
  const sessionMode = document.getElementById('session-mode').value;
  const pieceFilter = document.getElementById('piece-filter').value;
  const deckBasisEl = document.getElementById('deck-basis');
  const deckTracksActual = sessionMode === 'deck' && display === 'full_scrambled' && deckBasisEl && deckBasisEl.value === 'actual';

  if (sessionMode === 'deck' && deckQueue.length === 0) {
    turnLocked = true;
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
    if (deckTracksActual) {
      targetSlotIndices = deckItem.map(origIdx => findSlotHoldingActualNumber(STICKERS[origIdx].number));
    } else {
      targetSlotIndices = deckItem;
    }
  } else {
    const poolInfo = getPoolForPieceAndRules(pieceFilter, factorFilterEnabled, factorRules);
    if (pieceFilter === 'pair') {
      targetSlotIndices = [
        poolInfo.corners[Math.floor(Math.random() * poolInfo.corners.length)],
        poolInfo.edges[Math.floor(Math.random() * poolInfo.edges.length)]
      ];
    } else {
      targetSlotIndices = [poolInfo.items[Math.floor(Math.random() * poolInfo.items.length)]];
    }
  }
  updateStatusBar();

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

  const banner = document.getElementById('orientation-banner');
  banner.textContent = display === 'nocenters_header'
    ? `Top: ${FACES[topIdx].prime}   |   Front: ${FACES[frontIdx].prime}`
    : '';

  requiredAnswers = buildRequiredAnswersForTurn(targetSlotIndices);

  updatePromptLabel();
  draw();
  if (!isListening) focusInputIfDesktop();
}

function updatePromptLabel() {
  if (eitherOrderMode && requiredAnswers.length > 0) {
    if (requiredAnswers.length === 2) {
      const display = document.getElementById('display-mode').value;
      const scramTarget = document.getElementById('scramble-target').value;
      const prefix = display === 'full_scrambled' ? (scramTarget === 'actual' ? 'Actual ' : 'Solved ') : '';
      document.getElementById('prompt-label').textContent = `Step 1 of 2: Enter ${prefix}Corner or ${prefix}Edge`;
    } else {
      document.getElementById('prompt-label').textContent = `Step 2 of 2: Enter ${requiredAnswers[0].label}`;
    }
  } else if (requiredAnswers.length > 0) {
    document.getElementById('prompt-label').textContent = requiredAnswers[0].label;
  }
}

// 4. Keyboard & Submission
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

function matchesTarget(raw, mode, target) {
  if (mode === 'number') {
    const parsed = parseInt(raw.replace(/\D/g, ''), 10);
    return parsed === target.number;
  }
  const resolved = resolveSpokenWord(raw);
  return normalizeWord(resolved || raw) === normalizeWord(target.word);
}

function submitGuess(fromVoice = false) {
  if (turnLocked || requiredAnswers.length === 0) return;
  const input = document.getElementById('answer-input');
  const raw = input.value.trim();
  if (!raw) return;

  const mode = document.getElementById('input-mode').value;
  const feedback = document.getElementById('feedback');

  let matchedIdx = -1;
  if (eitherOrderMode) {
    matchedIdx = requiredAnswers.findIndex(ans => matchesTarget(raw, mode, ans));
  } else if (matchesTarget(raw, mode, requiredAnswers[0])) {
    matchedIdx = 0;
  }

  if (matchedIdx !== -1) {
    const matched = requiredAnswers.splice(matchedIdx, 1)[0];
    completedTurnAnswers.push(matched);
    input.value = '';
    draw();

    if (requiredAnswers.length > 0) {
      feedback.style.color = 'var(--good)';
      feedback.textContent = `Got ${matched.kind}: ${matched.number} (${matched.word})!`;
      updatePromptLabel();
      focusInputIfDesktop();
    } else {
      turnLocked = true;
      completedCount++;
      updateStatusBar();
      feedback.style.color = 'var(--good)';
      const summary = completedTurnAnswers.map(a => `${a.number} (${a.word})`).join(' → ');
      feedback.textContent = `Correct! ${summary}`;
      setTimeout(startTurn, 750);
    }
  } else if (!fromVoice) {
    feedback.style.color = 'var(--bad)';
    feedback.textContent = `Not "${raw}" — try again!`;
    focusInputIfDesktop(true);
  }
}

// 5. Phrase-Speed Voice Recognition
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;
let isListening = false;
let wantContinuous = false;
let consumedTokensByResult = {};
let finalizedResults = {};

if (SpeechRecognition) {
  recognition = new SpeechRecognition();
  recognition.lang = 'en-US';
  recognition.interimResults = true;
  recognition.maxAlternatives = 5;

  recognition.onstart = () => {
    isListening = true;
    consumedTokensByResult = {};
    finalizedResults = {};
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
    if (turnLocked || requiredAnswers.length === 0) return;
    const mode = document.getElementById('input-mode').value;
    const input = document.getElementById('answer-input');

    for (let i = event.resultIndex; i < event.results.length; i++) {
      const res = event.results[i];
      const consumedCount = consumedTokensByResult[i] || 0;

      for (let alt = 0; alt < res.length; alt++) {
        const transcript = res[alt].transcript.trim();
        const tokens = transcript.split(/\s+/).filter(Boolean);
        const unconsumed = tokens.slice(consumedCount);
        if (unconsumed.length === 0) continue;

        let localOffset = 0;
        while (localOffset < unconsumed.length && !turnLocked && requiredAnswers.length > 0) {
          const candidatesToMatch = eitherOrderMode ? requiredAnswers : [requiredAnswers[0]];
          let matchedThisStep = false;

          if (mode === 'number') {
            for (let span = Math.min(3, unconsumed.length - localOffset); span >= 1; span--) {
              const phrase = unconsumed.slice(localOffset, localOffset + span).join(' ');
              const num = parseSpokenNumber(phrase);
              const hit = num !== null && candidatesToMatch.find(t => t.number === num);
              if (hit) {
                consumedTokensByResult[i] = consumedCount + localOffset + span;
                localOffset += span;
                input.value = String(num);
                submitGuess(true);
                matchedThisStep = true;
                break;
              }
            }
          } else {
            const word = unconsumed[localOffset];
            const resolved = resolveSpokenWord(word);
            const hit = resolved && candidatesToMatch.find(t => normalizeWord(t.word) === normalizeWord(resolved));
            if (hit) {
              consumedTokensByResult[i] = consumedCount + localOffset + 1;
              localOffset += 1;
              input.value = hit.word;
              submitGuess(true);
              matchedThisStep = true;
            }
          }

          if (!matchedThisStep) break;
        }

        if (turnLocked) {
          if (document.getElementById('voice-continuous').value === 'single') {
            wantContinuous = false;
            try { recognition.stop(); } catch (e) {}
          }
          return;
        }
      }

      const primaryTokens = res[0].transcript.trim().split(/\s+/).filter(Boolean);
      const remaining = primaryTokens.slice(consumedTokensByResult[i] || 0);

      if (remaining.length > 0 && !turnLocked && requiredAnswers.length > 0) {
        const leftoverText = remaining.join(' ');
        if (mode === 'number') {
          const parsed = parseSpokenNumber(leftoverText);
          input.value = parsed !== null ? String(parsed) : leftoverText;
        } else {
          const resolved = resolveSpokenWord(remaining[0]);
          input.value = resolved || leftoverText.toLowerCase();
        }

        if (res.isFinal && !finalizedResults[i]) {
          finalizedResults[i] = true;
          submitGuess(false);
          if (document.getElementById('voice-continuous').value === 'single') {
            wantContinuous = false;
            try { recognition.stop(); } catch (e) {}
          }
        }
      } else if (res.isFinal) {
        finalizedResults[i] = true;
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

// 6. Self-Healing Init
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
  initApp();
})();
