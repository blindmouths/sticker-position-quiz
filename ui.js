// Dynamic UI Controls, Trace & Turning Settings, Mirror Block Cube Controls, Factor Filter Matrix & Persistence
const PRIME_FACES_ORDERED = [
  { prime: 2,  name: 'White',  rgb: '255, 255, 255' },
  { prime: 3,  name: 'Red',    rgb: '185, 0, 0' },
  { prime: 5,  name: 'Blue',   rgb: '0, 69, 173' },
  { prime: 7,  name: 'Green',  rgb: '0, 155, 72' },
  { prime: 11, name: 'Orange', rgb: '255, 89, 0' },
  { prime: 13, name: 'Yellow', rgb: '255, 213, 0' }
];

// Default GAN-like Mirror Block face distances from center, strictly ordered: 2 < 3 < 5 < 7 < 11 < 13
const DEFAULT_MIRROR_BLOCK_DISTS = {
  2:  0.62, // White (shallowest)
  3:  0.76, // Red
  5:  0.90, // Blue
  7:  1.04, // Green
  11: 1.18, // Orange
  13: 1.32  // Yellow (deepest)
};
let mirrorBlockDists = { ...DEFAULT_MIRROR_BLOCK_DISTS };

let factorFilterEnabled = false;
let factorRules = { 2: 'any', 3: 'any', 5: 'any', 7: 'any', 11: 'any', 13: 'any' };
let pairGroupBy = 'piece';
let pairPieceOrder = 'corner_edge';

const STORAGE_KEY = 'rubiks_prime_trainer_settings_v1';
const SETTING_IDS = [
  'quiz-mode', 'display-mode', 'cube-style', 'mb-finish', 'mirror-mode', 'mirror-size-slider', 'mirror-dist-slider',
  'scramble-target', 'orientation-mode', 'random-orient-order', 'top-prime',
  'front-prime', 'fixed-view-angle', 'piece-filter', 'trace-corner-count', 'trace-edge-count', 'trace-any-count',
  'session-mode', 'deck-basis', 'show-counter', 'input-mode', 'voice-continuous',
  'trace-len-min', 'trace-len-max', 'trace-chunk-size', 'trace-active-only', 'trace-cue-highlight', 'trace-cue-text',
  'trace-review-flow', 'trace-turn-anim',
  'tm-start-mode', 'tm-exec-mode', 'tm-batch-style', 'tm-anim', 'tm-notation',
  'tm-show-scramble', 'tm-show-moves', 'tm-cross-color', 'tm-mark-cross', 'tm-mark-f2l'
];

function isMirrorBlockStyle() {
  const val = document.getElementById('cube-style')?.value || 'stickers';
  return val === 'mirror_block' || val.startsWith('mirror_block_');
}

function getMirrorBlockDists() {
  return { ...mirrorBlockDists };
}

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

function countDistinctPieces(slotIndices) {
  const seen = new Set();
  for (const idx of slotIndices) {
    seen.add(typeof getPhysicalPieceId === 'function' ? getPhysicalPieceId(idx) : idx);
  }
  return seen.size;
}

function getTraceCounts() {
  const reqC = Math.max(0, Math.min(8, parseInt(document.getElementById('trace-corner-count')?.value, 10) || 0));
  const reqE = Math.max(0, Math.min(12, parseInt(document.getElementById('trace-edge-count')?.value, 10) || 0));
  const reqAny = Math.max(0, Math.min(20 - reqC - reqE, parseInt(document.getElementById('trace-any-count')?.value, 10) || 0));
  return { reqC, reqE, reqAny };
}

function isTraceCountsValidForPool(reqC, reqE, reqAny, pool) {
  const totalReq = reqC + reqE + reqAny;
  if (totalReq < 1) return false;
  if (pool.distinctCorners < reqC) return false;
  if (pool.distinctEdges < reqE) return false;
  const remCorners = Math.min(8, pool.distinctCorners) - reqC;
  const remEdges = Math.min(12, pool.distinctEdges) - reqE;
  return (remCorners + remEdges) >= reqAny;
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

  const distinctCorners = countDistinctPieces(corners);
  const distinctEdges = countDistinctPieces(edges);

  if (typeof isTraceMode === 'function' && isTraceMode()) {
    const { reqC, reqE, reqAny } = getTraceCounts();
    const valid = isTraceCountsValidForPool(reqC, reqE, reqAny, { distinctCorners, distinctEdges });
    return {
      items: [...edges, ...corners],
      corners,
      edges,
      distinctCorners,
      distinctEdges,
      valid,
      countText: `${distinctCorners}C, ${distinctEdges}E pieces available`
    };
  }

  if (pieceFilter === 'edges') return { items: edges, corners, edges, distinctCorners, distinctEdges, valid: edges.length > 0, countText: `${edges.length} edge${edges.length === 1 ? '' : 's'}` };
  if (pieceFilter === 'corners') return { items: corners, corners, edges, distinctCorners, distinctEdges, valid: corners.length > 0, countText: `${corners.length} corner${corners.length === 1 ? '' : 's'}` };
  if (pieceFilter === 'pair') {
    const pairCount = Math.min(corners.length, edges.length);
    return { corners, edges, distinctCorners, distinctEdges, valid: pairCount > 0, countText: `${pairCount} pair${pairCount === 1 ? '' : 's'} (${corners.length}C, ${edges.length}E)` };
  }
  const both = [...edges, ...corners];
  return { items: both, corners, edges, distinctCorners, distinctEdges, valid: both.length > 0, countText: `${both.length} sticker${both.length === 1 ? '' : 's'}` };
}

function syncMirrorModeOptions() {
  const mirrorSel = document.getElementById('mirror-mode');
  if (!mirrorSel) return;
  const isMb = isMirrorBlockStyle();
  const prevVal = mirrorSel.value;

  const mirrorOpt = [...mirrorSel.options].find(o => o.value === 'mirrors');
  if (mirrorOpt) mirrorOpt.textContent = 'Mirrors';

  const existingColorOpt = [...mirrorSel.options].find(o => o.value === 'mirrors_colors');
  if (isMb) {
    if (!existingColorOpt) {
      const opt = document.createElement('option');
      opt.value = 'mirrors_colors';
      opt.textContent = 'Mirrors (Colors)';
      mirrorSel.appendChild(opt);
    } else {
      existingColorOpt.textContent = 'Mirrors (Colors)';
    }
  } else if (existingColorOpt) {
    existingColorOpt.remove();
    if (prevVal === 'mirrors_colors') {
      mirrorSel.value = 'mirrors';
    }
  }
}

function ensureDynamicUI() {
  const mirrorSel = document.getElementById('mirror-mode');
  if (mirrorSel) {
    syncMirrorModeOptions();
  }

  const displaySel = document.getElementById('display-mode');
  const displayGroup = displaySel ? displaySel.closest('.control-group') : null;
  if (displayGroup && !document.getElementById('quiz-mode-group')) {
    const modeGroup = document.createElement('div');
    modeGroup.className = 'control-group';
    modeGroup.id = 'quiz-mode-group';
    modeGroup.style.gridColumn = '1 / -1';
    modeGroup.innerHTML = `
      <label>Mode</label>
      <select id="quiz-mode" onchange="onSettingsChange()">
        <option value="identify">Identify Sticker (Type or Speak)</option>
        <option value="find">Find on Cube (Tap Sticker)</option>
        <option value="trace">Trace Sequences (Turn Notation)</option>
      </select>
    `;
    displayGroup.parentNode.insertBefore(modeGroup, displayGroup);
  }

  if (typeof ensureTurningModeUI === 'function') {
    ensureTurningModeUI();
  }

  if (displayGroup && !document.getElementById('trace-settings-group')) {
    const chunkOpts = [
      `<option value="0" selected>No Spaces</option>`,
      ...Array.from({ length: 12 }, (_, i) => {
        const n = i + 1;
        return `<option value="${n}">${n} turn${n === 1 ? '' : 's'} / chunk</option>`;
      })
    ].join('');

    const tGroup = document.createElement('div');
    tGroup.className = 'control-group hidden';
    tGroup.id = 'trace-settings-group';
    tGroup.style.cssText = 'grid-column: 1 / -1; min-width: 0; max-width: 100%;';
    tGroup.innerHTML = `
      <div class="trace-subgrid" style="display:grid; grid-template-columns: repeat(auto-fit, minmax(135px, 1fr)); gap: 8px; background:#121215; padding:8px; border-radius:8px; border:1px solid var(--border); min-width:0; max-width:100%; box-sizing:border-box;">
        <div class="control-group" style="min-width:0;">
          <label>Sequence Length</label>
          <div style="display:flex; align-items:center; gap:5px; min-width:0;">
            <input type="number" id="trace-len-min" min="1" max="99" value="2" style="flex:1; min-width:0; width:0; background:#18181b; color:var(--text); border:1px solid var(--border); border-radius:6px; padding:5px 6px;" onchange="onTraceLengthChange()" />
            <span style="color:var(--muted); flex-shrink:0;">to</span>
            <input type="number" id="trace-len-max" min="1" max="99" value="4" style="flex:1; min-width:0; width:0; background:#18181b; color:var(--text); border:1px solid var(--border); border-radius:6px; padding:5px 6px;" onchange="onTraceLengthChange()" />
          </div>
        </div>
        <div class="control-group" style="min-width:0;">
          <label>Sequence Spacing</label>
          <select id="trace-chunk-size" style="width:100%; min-width:0;" onchange="onTraceChunkSizeChange()">
            ${chunkOpts}
          </select>
        </div>
        <div class="control-group" style="min-width:0;">
          <label>Turn Selection</label>
          <select id="trace-active-only" style="width:100%; min-width:0;" onchange="onSettingsChange()">
            <option value="any">Any Valid Turn</option>
            <option value="active_only">Always Moves Active Sticker</option>
          </select>
        </div>
        <div class="control-group" style="min-width:0;">
          <label>Position Highlight</label>
          <select id="trace-cue-highlight" style="width:100%; min-width:0;" onchange="onTraceCueChange()">
            <option value="on">Highlighted on Cube</option>
            <option value="off">No Highlight</option>
          </select>
        </div>
        <div class="control-group" style="min-width:0;">
          <label>Written Position Cue</label>
          <select id="trace-cue-text" style="width:100%; min-width:0;" onchange="onTraceCueChange()">
            <option value="none">None (Highlight Only)</option>
            <option value="number">Number Only</option>
            <option value="word">Mnemonic Only</option>
            <option value="both">Number + Mnemonic</option>
          </select>
        </div>
        <div class="control-group" style="min-width:0;">
          <label>Post-Answer Review</label>
          <select id="trace-review-flow" style="width:100%; min-width:0;" onchange="saveSettings()">
            <option value="end_first">Jump to End (Optional Step)</option>
            <option value="step_first">Always Step Through Turns</option>
          </select>
        </div>
        <div class="control-group" style="min-width:0;">
          <label>Turn Animation</label>
          <select id="trace-turn-anim" style="width:100%; min-width:0;" onchange="saveSettings()">
            <option value="on">Animated Turns</option>
            <option value="off">Instant Snap</option>
          </select>
        </div>
      </div>
    `;
    displayGroup.parentNode.insertBefore(tGroup, displayGroup.nextSibling);
  }

  const pieceSel = document.getElementById('piece-filter');
  const pieceGroup = pieceSel ? pieceSel.closest('.control-group') : null;
  if (pieceSel && ![...pieceSel.options].some(o => o.value === 'pair')) {
    const opt = document.createElement('option');
    opt.value = 'pair';
    opt.textContent = '1 Corner + 1 Edge';
    pieceSel.appendChild(opt);
  }

  if (pieceGroup && !document.getElementById('trace-sticker-set-box')) {
    const cornerOpts = Array.from({ length: 9 }, (_, i) => `<option value="${i}" ${i === 0 ? 'selected' : ''}>${i}C</option>`).join('');
    const edgeOpts = Array.from({ length: 13 }, (_, i) => `<option value="${i}" ${i === 0 ? 'selected' : ''}>${i}E</option>`).join('');
    const anyOpts = Array.from({ length: 21 }, (_, i) => `<option value="${i}" ${i === 1 ? 'selected' : ''}>${i} Any</option>`).join('');

    const tBox = document.createElement('div');
    tBox.id = 'trace-sticker-set-box';
    tBox.className = 'hidden';
    tBox.style.cssText = 'display: flex; align-items: center; gap: 4px; flex: 1; min-width: 0;';
    tBox.innerHTML = `
      <select id="trace-corner-count" title="Corner stickers" style="flex:1; min-width:0; padding-left:4px; padding-right:4px;" onchange="onTraceStickerCountChange('corner')">${cornerOpts}</select>
      <span style="color:var(--muted); font-weight:700; font-size:0.8rem;">+</span>
      <select id="trace-edge-count" title="Edge stickers" style="flex:1; min-width:0; padding-left:4px; padding-right:4px;" onchange="onTraceStickerCountChange('edge')">${edgeOpts}</select>
      <span style="color:var(--muted); font-weight:700; font-size:0.8rem;">+</span>
      <select id="trace-any-count" title="Random stickers (either corner or edge)" style="flex:1.25; min-width:0; padding-left:4px; padding-right:4px;" onchange="onTraceStickerCountChange('any')">${anyOpts}</select>
    `;
    pieceSel.parentNode.insertBefore(tBox, pieceSel.nextSibling);
  }

  if (pieceGroup && !document.getElementById('toggle-factor-btn')) {
    const row = document.createElement('div');
    row.style.cssText = 'display: flex; gap: 6px; width: 100%; min-width: 0;';
    pieceSel.parentNode.insertBefore(row, pieceSel);
    row.appendChild(pieceSel);
    const tBox = document.getElementById('trace-sticker-set-box');
    if (tBox) row.appendChild(tBox);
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

  const scrambleGroup = document.getElementById('scramble-answer-group');
  if (scrambleGroup && !document.getElementById('pair-order-group')) {
    const style = document.createElement('style');
    style.textContent = `
      html, body { max-width: 100%; overflow-x: hidden; }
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

  const group = document.getElementById('full-cube-mirror-group');
  const canvasEl = document.getElementById('cubeCanvas');
  if (!group || !mirrorSel || !canvasEl) return;

  if (group && !document.getElementById('cube-style-group')) {
    const styleGroup = document.createElement('div');
    styleGroup.className = 'control-group hidden';
    styleGroup.id = 'cube-style-group';
    styleGroup.innerHTML = `
      <label>Cube Style</label>
      <select id="cube-style" onchange="onCubeStyleChange()">
        <option value="stickers">Stickers (Black Borders)</option>
        <option value="stickerless">Stickerless (Flush Tiles)</option>
        <option value="mirror_block">Mirror Block (3D Bump)</option>
      </select>
    `;
    group.parentNode.insertBefore(styleGroup, group);

    const mbFinishGroup = document.createElement('div');
    mbFinishGroup.className = 'control-group hidden';
    mbFinishGroup.id = 'mb-finish-group';
    mbFinishGroup.innerHTML = `
      <label>Mirror Block Finish</label>
      <div style="display: flex; gap: 6px; width: 100%; min-width: 0;">
        <select id="mb-finish" style="flex:1; min-width:0;" onchange="onCubeStyleChange()">
          <option value="silver">Shiny Mirror Silver</option>
          <option value="gold">Metallic Gold</option>
          <option value="purple">Metallic Purple</option>
          <option value="green">Emerald Green</option>
          <option value="pink">Rose Pink</option>
          <option value="blue">Cobalt Blue</option>
          <option value="red">Crimson Red</option>
          <option value="black">Obsidian Black</option>
          <option value="rubiks">Rubik's Colors (2→13)</option>
        </select>
        <button type="button" class="btn" id="toggle-mb-sliders-btn" style="padding: 6px 8px; font-size: 0.82rem; flex-shrink: 0; white-space: nowrap;" onclick="toggleMirrorBlockSliders()">Sizes</button>
      </div>
    `;
    group.parentNode.insertBefore(mbFinishGroup, group);
  }

  if (!document.getElementById('mb-sliders-box')) {
    const mbRowsHtml = PRIME_FACES_ORDERED.map(({ prime, name, rgb }) => `
      <div style="display:flex; align-items:center; gap:6px; font-size:0.74rem;">
        <span style="display:inline-block; width:9px; height:9px; border-radius:50%; background:rgb(${rgb}); border:1px solid rgba(255,255,255,0.4); flex-shrink:0;"></span>
        <span style="min-width:64px; color:var(--text);"><strong>${prime}</strong> (${name})</span>
        <input type="range" id="mb-dist-${prime}" min="0.45" max="1.60" step="0.01" value="${mirrorBlockDists[prime]}" style="flex:1; min-width:0;" oninput="onMirrorBlockSliderInput(${prime})" />
        <span id="mb-val-${prime}" style="min-width:34px; text-align:right; color:var(--accent); font-family:monospace;">${mirrorBlockDists[prime].toFixed(2)}</span>
      </div>
    `).join('');

    const mbBox = document.createElement('div');
    mbBox.id = 'mb-sliders-box';
    mbBox.className = 'hidden';
    mbBox.style.cssText = 'width: 100%; max-width: 380px; margin: 4px 0 8px 0; display: flex; flex-direction: column; gap: 5px; background: var(--panel); padding: 8px 12px; border-radius: 8px; border: 1px solid var(--border);';
    mbBox.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2px;">
        <span style="font-size:0.76rem; font-weight:700; color:var(--muted);">Mirror Block Face Distances (2 &lt; 3 &lt; 5 &lt; 7 &lt; 11 &lt; 13)</span>
        <button type="button" class="btn" style="padding:2px 7px; font-size:0.72rem;" onclick="resetMirrorBlockDists()">Reset</button>
      </div>
      ${mbRowsHtml}
    `;
    canvasEl.parentNode.insertBefore(mbBox, canvasEl.nextSibling);
  }

  if (!document.getElementById('trace-review-bar')) {
    const revBar = document.createElement('div');
    revBar.id = 'trace-review-bar';
    revBar.className = 'hidden';
    revBar.style.cssText = 'width: 100%; max-width: 380px; margin: 4px 0 8px 0; background: var(--panel); padding: 10px 12px; border-radius: 8px; border: 1px solid var(--border); text-align: center;';
    canvasEl.parentNode.insertBefore(revBar, canvasEl.nextSibling);
  }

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
  mirrorSel.onchange = () => { saveSettings(); updateMirrorSlidersVisibility(); draw(); };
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

function updateMirrorBlockControlsVisibility() {
  const display = document.getElementById('display-mode')?.value || '';
  const isFullCube = display === 'full_solved' || display === 'full_scrambled';
  const showMb = isFullCube && isMirrorBlockStyle();
  const finishGrp = document.getElementById('mb-finish-group');
  const box = document.getElementById('mb-sliders-box');
  if (finishGrp) finishGrp.classList.toggle('hidden', !showMb);
  if (!showMb && box) box.classList.add('hidden');
  syncMirrorModeOptions();
  if (typeof updateMirrorSlidersVisibility === 'function') {
    updateMirrorSlidersVisibility();
  }
}

function toggleMirrorBlockSliders() {
  const box = document.getElementById('mb-sliders-box');
  if (box) box.classList.toggle('hidden');
}

function syncMirrorBlockSliderUI() {
  const primes = [2, 3, 5, 7, 11, 13];
  for (const p of primes) {
    const sl = document.getElementById(`mb-dist-${p}`);
    const vl = document.getElementById(`mb-val-${p}`);
    if (sl) sl.value = mirrorBlockDists[p].toFixed(2);
    if (vl) vl.textContent = mirrorBlockDists[p].toFixed(2);
  }
}

function onMirrorBlockSliderInput(prime) {
  const primes = [2, 3, 5, 7, 11, 13];
  const idx = primes.indexOf(prime);
  const sl = document.getElementById(`mb-dist-${prime}`);
  if (!sl || idx === -1) return;

  const minAllowed = idx === 0 ? 0.45 : +(mirrorBlockDists[primes[idx - 1]] + 0.03).toFixed(2);
  const maxAllowed = idx === primes.length - 1 ? 1.60 : +(mirrorBlockDists[primes[idx + 1]] - 0.03).toFixed(2);
  let val = parseFloat(sl.value);
  val = Math.max(minAllowed, Math.min(maxAllowed, val));
  mirrorBlockDists[prime] = +val.toFixed(2);
  syncMirrorBlockSliderUI();
  saveSettings();
  draw();
}

function resetMirrorBlockDists() {
  mirrorBlockDists = { ...DEFAULT_MIRROR_BLOCK_DISTS };
  syncMirrorBlockSliderUI();
  saveSettings();
  draw();
}

function onCubeStyleChange() {
  updateMirrorBlockControlsVisibility();
  saveSettings();
  draw();
}

function onTraceStickerCountChange(changedType) {
  const cEl = document.getElementById('trace-corner-count');
  const eEl = document.getElementById('trace-edge-count');
  const aEl = document.getElementById('trace-any-count');
  if (!cEl || !eEl || !aEl) return;

  let cVal = parseInt(cEl.value, 10) || 0;
  let eVal = parseInt(eEl.value, 10) || 0;
  let aVal = parseInt(aEl.value, 10) || 0;

  const maxAny = Math.max(0, 20 - cVal - eVal);
  if (aVal > maxAny) {
    aVal = maxAny;
    aEl.value = String(aVal);
  }

  if (cVal + eVal + aVal === 0) {
    if (changedType === 'any') eEl.value = '1';
    else aEl.value = '1';
  }
  onSettingsChange();
}

function onTraceLengthChange() {
  const minEl = document.getElementById('trace-len-min');
  const maxEl = document.getElementById('trace-len-max');
  if (!minEl || !maxEl) return;
  let lo = Math.max(1, parseInt(minEl.value, 10) || 1);
  let hi = Math.max(lo, parseInt(maxEl.value, 10) || lo);
  minEl.value = lo;
  maxEl.value = hi;
  onSettingsChange();
}

function onTraceChunkSizeChange() {
  saveSettings();
  if (typeof isTraceMode === 'function' && isTraceMode() && traceState.active) {
    updatePromptLabel();
  }
}

function onTraceCueChange() {
  const hlEl = document.getElementById('trace-cue-highlight');
  const txtEl = document.getElementById('trace-cue-text');
  if (hlEl && txtEl && hlEl.value === 'off' && txtEl.value === 'none') {
    txtEl.value = 'number';
  }
  saveSettings();
  if (typeof isTraceMode === 'function' && isTraceMode() && traceState.active) {
    updatePromptLabel();
    renderTraceReviewBar();
    draw();
  }
}

function isPieceOptionValid(optVal, pool) {
  if (typeof isTraceMode === 'function' && isTraceMode()) {
    const { reqC, reqE, reqAny } = getTraceCounts();
    return isTraceCountsValidForPool(reqC, reqE, reqAny, pool);
  }
  if (optVal === 'edges') return pool.edges.length >= 1;
  if (optVal === 'corners') return pool.corners.length >= 1;
  if (optVal === 'both') return pool.items.length >= 1;
  if (optVal === 'pair') return pool.corners.length >= 1 && pool.edges.length >= 1;
  return pool.items.length >= 1;
}

function toggleFactorFilter() {
  factorFilterEnabled = !factorFilterEnabled;
  if (factorFilterEnabled) {
    const pool = getPoolForPieceAndRules('both', true, factorRules);
    if (typeof isTraceMode === 'function' && isTraceMode()) {
      const cEl = document.getElementById('trace-corner-count');
      const eEl = document.getElementById('trace-edge-count');
      const aEl = document.getElementById('trace-any-count');
      let cVal = Math.min(parseInt(cEl?.value, 10) || 0, pool.distinctCorners);
      let eVal = Math.min(parseInt(eEl?.value, 10) || 0, pool.distinctEdges);
      const maxRem = Math.max(0, (Math.min(8, pool.distinctCorners) - cVal) + (Math.min(12, pool.distinctEdges) - eVal));
      let aVal = Math.min(parseInt(aEl?.value, 10) || 0, maxRem);
      if (cVal + eVal + aVal === 0 && maxRem >= 1) aVal = 1;
      if (cEl) cEl.value = String(cVal);
      if (eEl) eEl.value = String(eVal);
      if (aEl) aEl.value = String(aVal);
    } else {
      const pieceSel = document.getElementById('piece-filter');
      if (pieceSel && !isPieceOptionValid(pieceSel.value, pool)) {
        const fallback = [...pieceSel.options].map(o => o.value).find(v => isPieceOptionValid(v, pool));
        if (fallback) pieceSel.value = fallback;
      }
    }
  }
  syncFactorFilterUI();
  onSettingsChange();
}

function setFactorRule(prime, rule) {
  const pieceFilter = document.getElementById('piece-filter').value;
  const candidate = { ...factorRules, [prime]: rule };
  const pool = getPoolForPieceAndRules('both', true, candidate);
  if (!isPieceOptionValid(pieceFilter, pool)) return;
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
  const traceSetBox = document.getElementById('trace-sticker-set-box');
  const pieceLabel = pieceSel?.closest('.control-group')?.querySelector('label');
  const pieceFilter = pieceSel ? pieceSel.value : 'both';
  const traceActive = typeof isTraceMode === 'function' && isTraceMode();

  if (pieceSel) pieceSel.classList.toggle('hidden', traceActive);
  if (traceSetBox) traceSetBox.classList.toggle('hidden', !traceActive);
  if (pieceLabel) pieceLabel.textContent = traceActive ? 'Traced Sticker Set (C + E + Any)' : 'Piece Filter';

  if (fBtn) {
    fBtn.textContent = factorFilterEnabled ? 'Factors: On' : 'Factors: Off';
    fBtn.style.background = factorFilterEnabled ? '#0284c7' : '';
    fBtn.style.color = factorFilterEnabled ? '#ffffff' : '';
    fBtn.style.borderColor = factorFilterEnabled ? '#0284c7' : '';
  }

  const basePool = getPoolForPieceAndRules('both', factorFilterEnabled, factorRules);
  if (traceActive) {
    const cEl = document.getElementById('trace-corner-count');
    const eEl = document.getElementById('trace-edge-count');
    const aEl = document.getElementById('trace-any-count');
    const { reqC, reqE, reqAny } = getTraceCounts();
    if (cEl) {
      [...cEl.options].forEach(opt => {
        const val = parseInt(opt.value, 10);
        opt.disabled = (val + reqE + reqAny === 0) || (val + reqE + reqAny > 20) || (factorFilterEnabled && !isTraceCountsValidForPool(val, reqE, reqAny, basePool));
      });
    }
    if (eEl) {
      [...eEl.options].forEach(opt => {
        const val = parseInt(opt.value, 10);
        opt.disabled = (reqC + val + reqAny === 0) || (reqC + val + reqAny > 20) || (factorFilterEnabled && !isTraceCountsValidForPool(reqC, val, reqAny, basePool));
      });
    }
    if (aEl) {
      [...aEl.options].forEach(opt => {
        const val = parseInt(opt.value, 10);
        opt.disabled = (reqC + reqE + val === 0) || (reqC + reqE + val > 20) || (factorFilterEnabled && !isTraceCountsValidForPool(reqC, reqE, val, basePool));
      });
    }
  } else if (pieceSel) {
    [...pieceSel.options].forEach(opt => {
      opt.hidden = false;
      opt.disabled = factorFilterEnabled && !isPieceOptionValid(opt.value, basePool);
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
        const testPool = getPoolForPieceAndRules('both', true, testRules);
        btn.disabled = !isPieceOptionValid(pieceFilter, testPool);
      }
    });
  });
}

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
    const data = { pairGroupBy, pairPieceOrder, factorFilterEnabled, factorRules, mirrorBlockDists };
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
    if (data.mirrorBlockDists) {
      const primes = [2, 3, 5, 7, 11, 13];
      let validOrder = true;
      for (let i = 0; i < primes.length; i++) {
        const v = Number(data.mirrorBlockDists[primes[i]]);
        if (!Number.isFinite(v) || (i > 0 && v <= Number(data.mirrorBlockDists[primes[i - 1]]))) {
          validOrder = false;
          break;
        }
      }
      if (validOrder) mirrorBlockDists = { ...mirrorBlockDists, ...data.mirrorBlockDists };
    }

    for (const id of SETTING_IDS) {
      if (id === 'front-prime') continue;
      const el = document.getElementById(id);
      if (el && data[id] !== undefined) {
        if (id === 'cube-style' && String(data[id]).startsWith('mirror_block_')) {
          el.value = 'mirror_block';
          const finEl = document.getElementById('mb-finish');
          if (finEl) finEl.value = String(data[id]).replace('mirror_block_', '');
        } else {
          el.value = data[id];
        }
      }
    }
    updateMirrorBlockControlsVisibility();
    if (data['mirror-mode'] !== undefined) {
      const mirrorEl = document.getElementById('mirror-mode');
      if (mirrorEl && [...mirrorEl.options].some(o => o.value === String(data['mirror-mode']))) {
        mirrorEl.value = data['mirror-mode'];
      }
    }

    const pieceSel = document.getElementById('piece-filter');
    const pool = getPoolForPieceAndRules('both', factorFilterEnabled, factorRules);
    if (pieceSel && !isPieceOptionValid(pieceSel.value, pool)) {
      factorFilterEnabled = false;
    }

    syncAdjacentFrontOptions(false);
    if (data['front-prime'] !== undefined) {
      const frontEl = document.getElementById('front-prime');
      if (frontEl && [...frontEl.options].some(o => o.value === String(data['front-prime']))) {
        frontEl.value = data['front-prime'];
      }
    }
    syncMirrorBlockSliderUI();
    updateMirrorBlockControlsVisibility();
    syncPairSegUI();
    syncFactorFilterUI();
  } catch (e) {}
}

function resetSavedSettings() {
  try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
  location.reload();
}
