// UI Builder, 48kHz PCM Phonetic Landmark Trainer & Instant-Update Recognizer for Turning Mode
function ensureTurningModeUI() {
  loadPhoneticProfile();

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
            <option value="buffered">Queue Sequence → Go</option>
          </select>
        </div>
        <div class="control-group" id="tm-batch-style-group">
          <label>Queued Go Behavior</label>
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
        <button type="button" class="btn btn-primary" style="padding:5px 12px; font-size:0.82rem;" onclick="applyBufferedTurns()">Go</button>
      </div>

      <div style="display:flex; flex-direction:column; gap:5px;">${gridHtml}</div>

      <div style="display:grid; grid-template-columns: 1fr 1fr 1fr 1fr 1fr; gap:5px;">
        <button type="button" class="btn" id="tm-undo-btn" style="padding:7px 2px; font-size:0.82rem;" onclick="undoTurnModeMove()">Undo</button>
        <button type="button" class="btn" id="tm-redo-btn" style="padding:7px 2px; font-size:0.82rem;" onclick="redoTurnModeMove()">Redo</button>
        <button type="button" class="btn" id="tm-mic-btn" style="padding:7px 2px; font-size:0.82rem;" onclick="togglePhoneticMic()">Mic</button>
        <button type="button" class="btn" id="tm-train-btn" style="padding:7px 2px; font-size:0.82rem;" onclick="toggleVoiceTrainerPanel()">Train</button>
        <button type="button" class="btn" style="padding:7px 2px; font-size:0.82rem;" onclick="initTurnModeSession()">Reset</button>
      </div>

      <div id="tm-feedback" style="min-height:18px; text-align:center; font-size:0.82rem; color:var(--muted);"></div>

      <div id="tm-quick-fix-bar" class="hidden" style="background:#18181b; border:1px solid var(--border); border-radius:6px; padding:6px; display:flex; flex-direction:column; gap:4px;"></div>

      <div id="tm-trainer-panel" class="hidden" style="background:#121215; border:1px solid var(--border); border-radius:8px; padding:10px; display:flex; flex-direction:column; gap:8px;">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <span style="font-size:0.82rem; font-weight:700; color:var(--text);">Phonetic Landmark Trainer (Instant)</span>
          <label style="font-size:0.76rem; color:var(--muted); display:flex; align-items:center; gap:4px; cursor:pointer;">
            <input type="checkbox" id="tm-train-auto" checked /> Auto-advance
          </label>
        </div>
        <div style="font-size:0.75rem; color:var(--muted);">
          Tap a syllable below to record (2–3 samples each; record both "ah" &amp; "uh" for "a"). Model updates instantly (&lt;10ms). Tap <strong>Done</strong> when finished.
        </div>
        <div id="tm-train-grid" style="display:grid; grid-template-columns: repeat(6, 1fr); gap:4px;"></div>
        <div style="display:flex; align-items:center; gap:6px; font-size:0.74rem; color:var(--muted);">
          <span style="white-space:nowrap;">Mic Gate:</span>
          <input type="range" id="tm-mic-gate" min="0.02" max="0.16" step="0.005" value="0.045" style="flex:1;" />
          <div style="width:70px; height:6px; background:#27272a; border-radius:3px; overflow:hidden;">
            <div id="tm-vu-bar" style="width:0%; height:100%; background:#22c55e; transition:width 0.04s;"></div>
          </div>
        </div>
        <div style="display:grid; grid-template-columns: 1fr 1fr 0.9fr; gap:6px;">
          <button type="button" class="btn" id="tm-clear-single-btn" style="padding:6px 4px; font-size:0.76rem;" onclick="resetSelectedPhoneticClass()">Clear Ta</button>
          <button type="button" class="btn" style="padding:6px 4px; font-size:0.76rem;" onclick="resetAllPhoneticSamples()">Clear All</button>
          <button type="button" class="btn btn-primary" style="padding:6px 4px; font-size:0.76rem;" onclick="toggleVoiceTrainerPanel(false)">Done</button>
        </div>
      </div>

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
    renderTrainerPills();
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

// ============================================================================
// 48kHz Raw PCM Capture + Instant-Update Phonetic Landmark Engine
// ============================================================================
let phoneticAudioCtx = null;
let phoneticMicStream = null;
let phoneticProcessor = null;
let isPhoneticMicRunning = false;
let trainingTargetLabel = null;
let lastSelectedPillLabel = ALL_VOICE_LABELS[0];
let lastLiveLandmarks = null;
let lastLiveMatchedLabel = null;
let lastLiveWasBuffered = false;

function renderTrainerPills() {
  const grid = document.getElementById('tm-train-grid');
  if (!grid) return;
  grid.innerHTML = ALL_VOICE_LABELS.map(lbl => {
    const count = (phoneticSamples[lbl] || []).length;
    const isActivelyRecording = trainingTargetLabel === lbl && isPhoneticMicRunning;
    const isSelected = lastSelectedPillLabel === lbl;
    const bg = isActivelyRecording ? '#0284c7' : (isSelected ? '#1e3a5f' : (count > 0 ? '#1e293b' : '#18181b'));
    const border = isActivelyRecording ? '#38bdf8' : (isSelected ? '#60a5fa' : (count > 0 ? '#0284c7' : 'var(--border)'));
    const spanStyle = lbl === 'Go' ? 'grid-column: span 6;' : '';
    return `<button type="button" onclick="selectTrainingTarget('${lbl}')" style="${spanStyle} padding:5px 2px; border-radius:5px; border:1px solid ${border}; background:${bg}; color:var(--text); font-size:0.78rem; font-weight:700; cursor:pointer;">${lbl} <span style="color:var(--accent); font-weight:400;">(${count})</span></button>`;
  }).join('');

  const singleBtn = document.getElementById('tm-clear-single-btn');
  if (singleBtn) {
    const activeLbl = trainingTargetLabel || lastSelectedPillLabel || ALL_VOICE_LABELS[0];
    const activeCount = (phoneticSamples[activeLbl] || []).length;
    singleBtn.textContent = `Clear ${activeLbl}`;
    singleBtn.disabled = activeCount === 0;
  }
}

function toggleVoiceTrainerPanel(forceOpen = null) {
  const panel = document.getElementById('tm-trainer-panel');
  const fixBar = document.getElementById('tm-quick-fix-bar');
  if (!panel) return;
  const shouldOpen = forceOpen !== null ? forceOpen : panel.classList.contains('hidden');
  panel.classList.toggle('hidden', !shouldOpen);
  if (shouldOpen) {
    if (fixBar) fixBar.classList.add('hidden');
    if (isPhoneticMicRunning) stopPhoneticMic();
    trainingTargetLabel = null;
    renderTrainerPills();
    const fb = document.getElementById('tm-feedback');
    if (fb) {
      fb.style.color = 'var(--muted)';
      fb.textContent = 'Tap any syllable pill below to start recording it.';
    }
  } else {
    trainingTargetLabel = null;
    if (isPhoneticMicRunning) stopPhoneticMic();
    renderTrainerPills();
  }
}

function selectTrainingTarget(lbl) {
  if (trainingTargetLabel === lbl && isPhoneticMicRunning) {
    trainingTargetLabel = null;
    stopPhoneticMic();
    renderTrainerPills();
    const fb = document.getElementById('tm-feedback');
    if (fb) {
      fb.style.color = 'var(--muted)';
      fb.textContent = 'Paused recording. Tap a syllable pill to resume or tap Done.';
    }
    return;
  }

  lastSelectedPillLabel = lbl;
  trainingTargetLabel = lbl;
  renderTrainerPills();
  const fb = document.getElementById('tm-feedback');
  if (fb) {
    fb.style.color = 'var(--accent)';
    fb.textContent = `Recording "${lbl}" — speak clearly now (tap "${lbl}" again to pause)...`;
  }
  if (!isPhoneticMicRunning) startPhoneticMic();
}

function resetSelectedPhoneticClass() {
  const lbl = trainingTargetLabel || lastSelectedPillLabel || ALL_VOICE_LABELS[0];
  delete phoneticSamples[lbl];
  savePhoneticProfile();
  retrainPhoneticModels();
  renderTrainerPills();
  const fb = document.getElementById('tm-feedback');
  if (fb) {
    fb.style.color = 'var(--accent)';
    fb.textContent = `Cleared "${lbl}". Tap "${lbl}" to record new samples.`;
  }
}

function resetAllPhoneticSamples() {
  trainingTargetLabel = null;
  if (isPhoneticMicRunning) stopPhoneticMic();
  phoneticSamples = {};
  trainedVowelModel = null;
  trainedConsonantModel = null;
  savePhoneticProfile();
  renderTrainerPills();
  const fb = document.getElementById('tm-feedback');
  if (fb) { fb.style.color = 'var(--muted)'; fb.textContent = 'Cleared all voice samples.'; }
}

function applyQuickVoiceCorrection(correctLabel) {
  if (!lastLiveLandmarks) return;
  if (!phoneticSamples[correctLabel]) phoneticSamples[correctLabel] = [];
  phoneticSamples[correctLabel].push(lastLiveLandmarks);
  savePhoneticProfile();
  retrainPhoneticModels();
  renderTrainerPills();

  const hadWrongMove = Boolean(lastLiveMatchedLabel && lastLiveMatchedLabel !== 'Go');
  const execMode = document.getElementById('tm-exec-mode')?.value || 'immediate';

  if (correctLabel === 'Go') {
    replaceLastVoiceMoveCleanly(lastLiveWasBuffered, hadWrongMove, null);
    if (execMode === 'buffered') applyBufferedTurns();
  } else {
    const moves = parseMoveNotationString(correctLabel);
    const replacementMove = moves.length > 0 ? moves[0] : null;
    replaceLastVoiceMoveCleanly(lastLiveWasBuffered, hadWrongMove, replacementMove);
  }

  lastLiveLandmarks = null;
  lastLiveMatchedLabel = null;
  const fixBar = document.getElementById('tm-quick-fix-bar');
  if (fixBar) fixBar.classList.add('hidden');
  const fb = document.getElementById('tm-feedback');
  if (fb) {
    fb.style.color = 'var(--good)';
    fb.textContent = `Fixed → ${correctLabel} & updated model immediately!`;
  }
}

function showQuickFixBar(matchedLabel) {
  const fixBar = document.getElementById('tm-quick-fix-bar');
  if (!fixBar || !lastLiveLandmarks) return;

  const rows = ['a', 'u', 'i'];
  const gridHtml = rows.map(v => {
    const btns = TURN_CONSONANT_ORDER.map(({ c }) => {
      const syl = c + v;
      const isCur = syl === matchedLabel;
      const bg = isCur ? '#0284c7' : '#27272a';
      return `<button type="button" onclick="applyQuickVoiceCorrection('${syl}')" style="background:${bg}; color:var(--text); border:1px solid var(--border); border-radius:4px; padding:3px 0; font-size:0.74rem; font-weight:700; cursor:pointer;">${syl}</button>`;
    }).join('');
    return `<div style="display:grid; grid-template-columns: repeat(6, 1fr); gap:3px;">${btns}</div>`;
  }).join('');

  fixBar.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.72rem; color:var(--muted);">
      <span>Wrong? Tap the syllable you actually said (updates model instantly):</span>
      <button type="button" onclick="document.getElementById('tm-quick-fix-bar').classList.add('hidden')" style="background:none; border:none; color:var(--muted); cursor:pointer; font-size:0.8rem;">✕</button>
    </div>
    ${gridHtml}
  `;
  fixBar.classList.remove('hidden');
}

function togglePhoneticMic() {
  if (isPhoneticMicRunning) {
    trainingTargetLabel = null;
    stopPhoneticMic();
    renderTrainerPills();
    return;
  }
  if (!trainedVowelModel || !trainedConsonantModel) {
    toggleVoiceTrainerPanel(true);
    const fb = document.getElementById('tm-feedback');
    if (fb) {
      fb.style.color = 'var(--accent)';
      fb.textContent = 'Record at least 2 syllables first — tap a pill below!';
    }
    return;
  }
  const panel = document.getElementById('tm-trainer-panel');
  if (panel) panel.classList.add('hidden');
  trainingTargetLabel = null;
  startPhoneticMic();
}

async function startPhoneticMic() {
  const fb = document.getElementById('tm-feedback');
  try {
    phoneticMicStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false, channelCount: 1 }
    });
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    phoneticAudioCtx = new AudioCtx();
    const source = phoneticAudioCtx.createMediaStreamSource(phoneticMicStream);
    const sampleRate = phoneticAudioCtx.sampleRate;

    phoneticProcessor = phoneticAudioCtx.createScriptProcessor(1024, 1, 1);

    const preRoll = [];
    let activeChunks = [];
    let inSpeech = false;
    let silenceMs = 0;
    let voicedMs = 0;
    let noiseFloor = 0.015;
    let calibBlocks = 15;

    phoneticProcessor.onaudioprocess = (e) => {
      if (!isPhoneticMicRunning) return;
      const input = e.inputBuffer.getChannelData(0);
      const blockMs = (input.length / sampleRate) * 1000;

      let sumSq = 0;
      for (let i = 0; i < input.length; i++) sumSq += input[i] * input[i];
      const rms = Math.sqrt(sumSq / input.length);

      const gateSlider = document.getElementById('tm-mic-gate');
      const minGate = gateSlider ? parseFloat(gateSlider.value) : 0.045;
      const startThresh = Math.max(minGate, noiseFloor * 2.6);
      const stopThresh = startThresh * 0.65;

      const vu = document.getElementById('tm-vu-bar');
      if (vu) {
        vu.style.width = `${Math.min(100, Math.round(rms * 420))}%`;
        vu.style.background = rms > startThresh ? '#22c55e' : '#52525b';
      }

      if (calibBlocks > 0) {
        noiseFloor = noiseFloor * 0.8 + rms * 0.2;
        calibBlocks--;
        return;
      }

      const copy = new Float32Array(input);
      if (!inSpeech) {
        if (rms < startThresh * 0.6) {
          noiseFloor = Math.max(0.008, noiseFloor * 0.96 + rms * 0.04);
        }
        preRoll.push(copy);
        if (preRoll.length > 3) preRoll.shift();

        if (rms > startThresh) {
          inSpeech = true;
          silenceMs = 0;
          voicedMs = blockMs;
          activeChunks = [...preRoll, copy];
        }
      } else {
        activeChunks.push(copy);
        if (rms > stopThresh) {
          voicedMs += blockMs;
          silenceMs = 0;
        } else {
          silenceMs += blockMs;
        }

        const totalMs = activeChunks.length * blockMs;
        if (silenceMs >= 65 || totalMs >= 500) {
          if (voicedMs >= 75) {
            const totalSamples = activeChunks.reduce((sum, c) => sum + c.length, 0);
            const merged = new Float32Array(totalSamples);
            let offset = 0;
            for (const c of activeChunks) {
              merged.set(c, offset);
              offset += c.length;
            }
            const landmarks = extractPhoneticLandmarks(merged, sampleRate);
            if (landmarks) onCapturedPhoneticLandmarks(landmarks);
          }
          inSpeech = false;
          activeChunks = [];
          silenceMs = 0;
          voicedMs = 0;
          preRoll.length = 0;
        }
      }
    };

    source.connect(phoneticProcessor);
    phoneticProcessor.connect(phoneticAudioCtx.destination);

    isPhoneticMicRunning = true;
    const btn = document.getElementById('tm-mic-btn');
    if (btn) {
      btn.classList.add('listening');
      btn.textContent = 'Stop';
    }
    if (fb && !trainingTargetLabel) {
      fb.style.color = 'var(--muted)';
      fb.textContent = 'Phonetic Landmark Mic active — speak individual or rapid syllables...';
    }
  } catch (err) {
    if (fb) { fb.style.color = 'var(--bad)'; fb.textContent = 'Microphone access denied or unavailable.'; }
  }
}

function stopPhoneticMic() {
  isPhoneticMicRunning = false;
  if (phoneticProcessor) {
    try { phoneticProcessor.disconnect(); } catch (e) {}
    phoneticProcessor = null;
  }
  if (phoneticMicStream) {
    phoneticMicStream.getTracks().forEach(t => t.stop());
    phoneticMicStream = null;
  }
  if (phoneticAudioCtx) {
    phoneticAudioCtx.close().catch(() => {});
    phoneticAudioCtx = null;
  }
  const btn = document.getElementById('tm-mic-btn');
  if (btn) {
    btn.classList.remove('listening');
    btn.textContent = 'Mic';
  }
  const vu = document.getElementById('tm-vu-bar');
  if (vu) vu.style.width = '0%';
}

function onCapturedPhoneticLandmarks(landmarks) {
  if (!landmarks || !isTurningMode()) return;
  const fb = document.getElementById('tm-feedback');

  if (trainingTargetLabel) {
    if (!phoneticSamples[trainingTargetLabel]) phoneticSamples[trainingTargetLabel] = [];
    phoneticSamples[trainingTargetLabel].push(landmarks);
    savePhoneticProfile();
    retrainPhoneticModels();

    const savedLbl = trainingTargetLabel;
    const autoAdv = document.getElementById('tm-train-auto')?.checked;
    if (autoAdv) {
      const idx = ALL_VOICE_LABELS.indexOf(savedLbl);
      trainingTargetLabel = ALL_VOICE_LABELS[(idx + 1) % ALL_VOICE_LABELS.length];
      lastSelectedPillLabel = trainingTargetLabel;
    }
    renderTrainerPills();
    if (fb) {
      fb.style.color = 'var(--good)';
      fb.textContent = autoAdv
        ? `Saved "${savedLbl}"! Next: say "${trainingTargetLabel}"...`
        : `Saved "${savedLbl}" (${phoneticSamples[savedLbl].length} total) — tap "${savedLbl}" to pause or Done.`;
    }
    return;
  }

  const pred = classifyPhoneticLandmarks(landmarks);
  if (!pred) {
    if (fb) { fb.style.color = 'var(--muted)'; fb.textContent = 'Train at least 2 syllables first.'; }
    return;
  }

  const execMode = document.getElementById('tm-exec-mode')?.value || 'immediate';
  lastLiveLandmarks = landmarks;
  lastLiveMatchedLabel = pred.label;
  lastLiveWasBuffered = execMode === 'buffered';

  if (pred.label === 'Go') {
    if (execMode === 'buffered') applyBufferedTurns();
    if (fb) { fb.style.color = 'var(--good)'; fb.textContent = `Match: Go (${Math.round(pred.confidence * 100)}%)`; }
    showQuickFixBar('Go');
    return;
  }

  const moves = parseMoveNotationString(pred.label);
  if (moves.length > 0) {
    handleTurnModeInput(moves[0]);
    if (fb) {
      fb.style.color = 'var(--good)';
      fb.textContent = `Match: ${pred.label} (${Math.round(pred.confidence * 100)}%)`;
    }
    showQuickFixBar(pred.label);
  }
}
