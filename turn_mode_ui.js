// UI Builder, Instant Multi-Syllable Closed-Set Voice Listener, and Live State Renderer for Turning Mode
function ensureTurningModeUI() {
  const modeSel = document.getElementById('quiz-mode');
  if (modeSel && ![...modeSel.options].some(o => o.value === 'turn')) {
    const opt = document.createElement('option');
    opt.value = 'turn';
    opt.textContent = 'Turning Mode (Interactive Cube)';
    modeSel.appendChild(opt);
  }

  const displaySel = document.getElementById('display-mode');
  const displayGroup = displaySel ? displaySel.closest('.control-group') : null;
  if (displayGroup && !document.getElementById('tm-settings-group')) {
    const tGroup = document.createElement('div');
    tGroup.className = 'control-group hidden';
    tGroup.id = 'tm-settings-group';
    tGroup.style.gridColumn = '1 / -1';
    tGroup.innerHTML = `
      <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(145px, 1fr)); gap: 8px; background:#121215; padding:8px; border-radius:8px; border:1px solid var(--border);">
        <div class="control-group">
          <label>Starting State</label>
          <select id="tm-start-mode" onchange="onTurnModeSettingChange(true)">
            <option value="solved">Solved Cube</option>
            <option value="scramble">Random Scramble</option>
            <option value="custom">Custom Setup Moves</option>
          </select>
        </div>
        <div class="control-group">
          <label>Execution Mode</label>
          <select id="tm-exec-mode" onchange="onTurnModeSettingChange(false)">
            <option value="immediate">Immediate (Turn-by-Turn)</option>
            <option value="buffered">Queue Sequence → Apply</option>
          </select>
        </div>
        <div class="control-group" id="tm-batch-style-group">
          <label>Queued Apply Behavior</label>
          <select id="tm-batch-style" onchange="saveSettings()">
            <option value="step">Step Through Turns</option>
            <option value="instant">Jump to End State</option>
          </select>
        </div>
        <div class="control-group">
          <label>Turn Animation</label>
          <select id="tm-anim" onchange="saveSettings()">
            <option value="on">Animated Turns</option>
            <option value="off">Instant Snap</option>
          </select>
        </div>
        <div class="control-group">
          <label>Notation Format</label>
          <select id="tm-notation" onchange="onTurnModeSettingChange(false)">
            <option value="syllable">Syllables (TaRiBu)</option>
            <option value="wca">WCA (U R' B2)</option>
          </select>
        </div>
        <div class="control-group">
          <label>Scramble Display</label>
          <select id="tm-show-scramble" onchange="onTurnModeSettingChange(false)">
            <option value="hide">Hidden</option>
            <option value="show">Show Scramble</option>
          </select>
        </div>
        <div class="control-group">
          <label>Move History Display</label>
          <select id="tm-show-moves" onchange="onTurnModeSettingChange(false)">
            <option value="hide">Hidden</option>
            <option value="show">Show Moves</option>
          </select>
        </div>
        <div class="control-group">
          <label>Cross Color (Markers)</label>
          <select id="tm-cross-color" onchange="onTurnModeSettingChange(false)">
            <option value="off">None</option>
            <option value="2">2 (White)</option>
            <option value="3">3 (Red)</option>
            <option value="5">5 (Blue)</option>
            <option value="7">7 (Green)</option>
            <option value="11">11 (Orange)</option>
            <option value="13">13 (Yellow)</option>
          </select>
        </div>
        <div class="control-group hidden" id="tm-mark-cross-group">
          <label>Mark Solved Cross</label>
          <select id="tm-mark-cross" onchange="onTurnModeSettingChange(false)">
            <option value="on">Mark Cross Edges</option>
            <option value="off">Off</option>
          </select>
        </div>
        <div class="control-group hidden" id="tm-mark-f2l-group">
          <label>Mark Solved F2L</label>
          <select id="tm-mark-f2l" onchange="onTurnModeSettingChange(false)">
            <option value="on">Mark F2L (w/ Adj Cross)</option>
            <option value="off">Off</option>
          </select>
        </div>
      </div>
    `;
    displayGroup.parentNode.insertBefore(tGroup, displayGroup.nextSibling);
  }

  const canvasEl = document.getElementById('cubeCanvas');
  if (canvasEl && !document.getElementById('tm-workspace')) {
    const ws = document.createElement('div');
    ws.id = 'tm-workspace';
    ws.className = 'hidden';
    ws.style.cssText = 'width: 100%; max-width: 400px; margin: 6px auto 12px auto; display: flex; flex-direction: column; gap: 8px;';

    const rows = ['a', 'u', 'i'];
    const gridHtml = rows.map(v => {
      const btns = TURN_CONSONANT_ORDER.map(({ c, name }) => {
        const syl = c + v;
        return `<button type="button" class="btn" style="padding:8px 0; font-weight:700; font-size:0.95rem;" title="${name}" onclick="clickTurnButton('${syl}')">${syl}</button>`;
      }).join('');
      return `<div style="display:grid; grid-template-columns: repeat(6, 1fr); gap: 5px;">${btns}</div>`;
    }).join('');

    ws.innerHTML = `
      <div id="tm-custom-setup-box" class="hidden" style="display:flex; gap:6px;">
        <input type="text" id="tm-custom-setup-input" placeholder="Paste/type setup (TaRi or U R')..." style="flex:1; background:#18181b; color:var(--text); border:1px solid var(--border); border-radius:6px; padding:6px 8px; font-size:0.85rem;" onkeydown="if(event.key==='Enter'){event.preventDefault();applyCustomSetupFromInput();}" />
        <button type="button" class="btn btn-primary" style="padding:6px 10px; font-size:0.82rem;" onclick="applyCustomSetupFromInput()">Set</button>
      </div>

      <div id="tm-buffer-box" class="hidden" style="background:var(--panel); border:1px solid var(--border); border-radius:8px; padding:6px 8px; display:flex; align-items:center; justify-content:space-between; gap:6px;">
        <div id="tm-buffer-text" style="flex:1; font-family:monospace; font-size:0.95rem; color:var(--accent); overflow-x:auto; white-space:nowrap;">(empty queue)</div>
        <button type="button" class="btn" style="padding:5px 9px; font-size:0.8rem;" onclick="deleteBufferedTurn()">Delete</button>
        <button type="button" class="btn btn-primary" style="padding:5px 12px; font-size:0.82rem;" onclick="applyBufferedTurns()">Apply</button>
      </div>

      <div style="display:flex; flex-direction:column; gap:5px;">${gridHtml}</div>

      <div style="display:grid; grid-template-columns: 1fr 1fr 1fr 1fr; gap:6px;">
        <button type="button" class="btn" id="tm-undo-btn" style="padding:7px 4px; font-size:0.84rem;" onclick="undoTurnModeMove()">Undo</button>
        <button type="button" class="btn" id="tm-redo-btn" style="padding:7px 4px; font-size:0.84rem;" onclick="redoTurnModeMove()">Redo</button>
        <button type="button" class="btn" id="tm-mic-btn" style="padding:7px 4px; font-size:0.84rem;" onclick="toggleTurnModeVoice()">Mic</button>
        <button type="button" class="btn" style="padding:7px 4px; font-size:0.84rem;" onclick="initTurnModeSession()">Reset</button>
      </div>

      <div id="tm-feedback" style="min-height:18px; text-align:center; font-size:0.82rem; color:var(--muted);"></div>

      <div id="tm-displays-box" style="display:flex; flex-direction:column; gap:6px;">
        <div id="tm-scramble-display" class="hidden" style="background:#121215; border:1px solid var(--border); border-radius:6px; padding:6px 8px; font-size:0.82rem; word-break:break-word;"></div>
        <div id="tm-moves-display" class="hidden" style="background:#121215; border:1px solid var(--border); border-radius:6px; padding:6px 8px; font-size:0.82rem; word-break:break-word;"></div>
      </div>

      <div style="display:grid; grid-template-columns: 1fr 1fr 1.2fr; gap:6px;">
        <button type="button" class="btn" style="padding:6px 4px; font-size:0.78rem;" onclick="copyTurnModeText('scramble')">Copy Scramble</button>
        <button type="button" class="btn" style="padding:6px 4px; font-size:0.78rem;" onclick="copyTurnModeText('moves')">Copy Moves</button>
        <button type="button" class="btn" style="padding:6px 4px; font-size:0.78rem;" onclick="copyTurnModeText('both')">Copy Both</button>
      </div>
    `;
    canvasEl.parentNode.insertBefore(ws, canvasEl.nextSibling);
  }
}

function clickTurnButton(syllable) {
  const moves = parseMoveNotationString(syllable);
  if (moves.length > 0) {
    handleTurnModeInput(moves[0]);
  }
}

function onTurnModeSettingChange(reinitSession) {
  saveSettings();
  updateTurningModeUI();
  if (reinitSession) {
    initTurnModeSession();
  } else {
    draw();
  }
}

function updateTurningModeUI() {
  const active = isTurningMode();
  const ws = document.getElementById('tm-workspace');
  const settingsGrp = document.getElementById('tm-settings-group');
  if (ws) ws.classList.toggle('hidden', !active);
  if (settingsGrp) settingsGrp.classList.toggle('hidden', !active);
  if (!active) return;

  const startMode = document.getElementById('tm-start-mode')?.value || 'solved';
  const execMode = document.getElementById('tm-exec-mode')?.value || 'immediate';
  const notation = document.getElementById('tm-notation')?.value || 'syllable';
  const showScram = document.getElementById('tm-show-scramble')?.value === 'show';
  const showMoves = document.getElementById('tm-show-moves')?.value === 'show';
  const crossVal = document.getElementById('tm-cross-color')?.value || 'off';

  const setupBox = document.getElementById('tm-custom-setup-box');
  if (setupBox) setupBox.classList.toggle('hidden', startMode !== 'custom');

  const bufBox = document.getElementById('tm-buffer-box');
  const batchGrp = document.getElementById('tm-batch-style-group');
  if (bufBox) bufBox.classList.toggle('hidden', execMode !== 'buffered');
  if (batchGrp) batchGrp.classList.toggle('hidden', execMode !== 'buffered');

  const bufText = document.getElementById('tm-buffer-text');
  if (bufText) {
    bufText.textContent = turnModeState.bufferedMoves.length > 0
      ? formatMoveList(turnModeState.bufferedMoves, notation)
      : '(empty queue)';
  }

  const markCrossGrp = document.getElementById('tm-mark-cross-group');
  const markF2LGrp = document.getElementById('tm-mark-f2l-group');
  if (markCrossGrp) markCrossGrp.classList.toggle('hidden', crossVal === 'off');
  if (markF2LGrp) markF2LGrp.classList.toggle('hidden', crossVal === 'off');

  const undoBtn = document.getElementById('tm-undo-btn');
  const redoBtn = document.getElementById('tm-redo-btn');
  if (undoBtn) undoBtn.disabled = turnModeState.appliedMoves.length === 0;
  if (redoBtn) redoBtn.disabled = turnModeState.redoStack.length === 0;

  const scramEl = document.getElementById('tm-scramble-display');
  if (scramEl) {
    const hasScram = turnModeState.scrambleMoves.length > 0;
    scramEl.classList.toggle('hidden', !showScram || !hasScram);
    if (showScram && hasScram) {
      scramEl.innerHTML = `<strong style="color:var(--muted);">Scramble:</strong> <span style="color:var(--text);">${formatMoveList(turnModeState.scrambleMoves, notation)}</span>`;
    }
  }

  const movesEl = document.getElementById('tm-moves-display');
  if (movesEl) {
    movesEl.classList.toggle('hidden', !showMoves);
    if (showMoves) {
      const txt = turnModeState.appliedMoves.length > 0
        ? formatMoveList(turnModeState.appliedMoves, notation)
        : '(none yet)';
      movesEl.innerHTML = `<strong style="color:var(--muted);">Moves (${turnModeState.appliedMoves.length}):</strong> <span style="color:var(--accent);">${txt}</span>`;
    }
  }
}

// Instant Multi-Syllable Voice Recognition for Turning Mode (say "apply" to execute queued moves)
let tmRecognition = null;
let tmListening = false;
let tmWantListening = false;
let tmAppliedCountByResult = {};
let tmPendingTimers = {};

function processResultWordSlice(resultIdx, rawWords, isFinal) {
  const execMode = document.getElementById('tm-exec-mode')?.value || 'immediate';
  const alreadyDone = tmAppliedCountByResult[resultIdx] || 0;
  if (rawWords.length <= alreadyDone) return;

  // On interim frames, commit all completed words before the currently-forming last word,
  // and commit the last word immediately once it has >= 2 letters (full CV syllable) or on final
  const lastWord = rawWords[rawWords.length - 1];
  const commitLimit = (isFinal || lastWord.length >= 2) ? rawWords.length : rawWords.length - 1;
  if (commitLimit <= alreadyDone) return;

  const newWords = rawWords.slice(alreadyDone, commitLimit).join(' ');
  const actions = parseSpokenTurnSyllables(newWords);
  tmAppliedCountByResult[resultIdx] = commitLimit;

  const fb = document.getElementById('tm-feedback');
  const mappedLabels = [];
  for (const act of actions) {
    if (act.move) {
      handleTurnModeInput(act.move);
      mappedLabels.push(moveToSyllable(act.move));
    } else if (act.command === 'apply' && execMode === 'buffered') {
      applyBufferedTurns();
      mappedLabels.push('Apply');
    }
  }

  const fullText = rawWords.join(' ');
  if (fb && fullText) {
    fb.style.color = 'var(--accent)';
    fb.textContent = mappedLabels.length > 0
      ? `Heard "${fullText}" → ${mappedLabels.join(' ')}`
      : `Heard "${fullText}"`;
  }
}

function toggleTurnModeVoice() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const fb = document.getElementById('tm-feedback');
  if (!SR) {
    if (fb) { fb.style.color = 'var(--bad)'; fb.textContent = 'Voice input not supported in this browser.'; }
    return;
  }

  if (!tmRecognition) {
    tmRecognition = new SR();
    tmRecognition.lang = 'en-US';
    tmRecognition.continuous = true;
    tmRecognition.interimResults = true;
    tmRecognition.maxAlternatives = 1;

    tmRecognition.onstart = () => {
      tmListening = true;
      tmAppliedCountByResult = {};
      const btn = document.getElementById('tm-mic-btn');
      if (btn) { btn.classList.add('listening'); btn.textContent = 'Stop'; }
      if (fb) { fb.style.color = 'var(--muted)'; fb.textContent = 'Listening (say turns, or "apply" to run queue)...'; }
    };

    tmRecognition.onend = () => {
      tmListening = false;
      const btn = document.getElementById('tm-mic-btn');
      if (btn) { btn.classList.remove('listening'); btn.textContent = 'Mic'; }
      if (tmWantListening && isTurningMode()) {
        try { tmRecognition.start(); } catch (e) {}
      }
    };

    tmRecognition.onresult = (event) => {
      if (!isTurningMode()) return;

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const transcript = res[0].transcript.trim();
        const rawWords = transcript.split(/\s+/).filter(Boolean);
        if (rawWords.length === 0) continue;

        if (tmPendingTimers[i]) {
          clearTimeout(tmPendingTimers[i]);
          delete tmPendingTimers[i];
        }

        if (res.isFinal) {
          processResultWordSlice(i, rawWords, true);
        } else {
          // Tiny 110ms settle window so "the" doesn't lock before "ba/ra/ga" finishes forming
          tmPendingTimers[i] = setTimeout(() => {
            processResultWordSlice(i, rawWords, false);
          }, 110);
        }
      }
    };
  }

  if (tmListening || tmWantListening) {
    tmWantListening = false;
    try { tmRecognition.stop(); } catch (e) {}
  } else {
    tmWantListening = true;
    try { tmRecognition.start(); } catch (e) {}
  }
}
