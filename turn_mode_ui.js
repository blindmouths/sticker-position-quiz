// UI Builder, Onset-Aligned 2D Spectrogram CNN Trainer & Rapid-Fire Detector for Turning Mode
function ensureTurningModeUI() {
  loadSavedCnnSamples();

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
        <button type="button" class="btn" id="tm-mic-btn" style="padding:7px 2px; font-size:0.82rem;" onclick="toggleOnsetCnnMic()">Mic</button>
        <button type="button" class="btn" id="tm-train-btn" style="padding:7px 2px; font-size:0.82rem;" onclick="toggleVoiceTrainerPanel()">Train</button>
        <button type="button" class="btn" style="padding:7px 2px; font-size:0.82rem;" onclick="initTurnModeSession()">Reset</button>
      </div>

      <div id="tm-feedback" style="min-height:18px; text-align:center; font-size:0.82rem; color:var(--muted);"></div>

      <div id="tm-quick-fix-bar" class="hidden" style="background:#18181b; border:1px solid var(--border); border-radius:6px; padding:6px; display:flex; flex-direction:column; gap:4px;"></div>

      <div id="tm-trainer-panel" class="hidden" style="background:#121215; border:1px solid var(--border); border-radius:8px; padding:10px; display:flex; flex-direction:column; gap:8px;">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <span style="font-size:0.82rem; font-weight:700; color:var(--text);">Onset-Aligned Neural Trainer</span>
          <label style="font-size:0.76rem; color:var(--muted); display:flex; align-items:center; gap:4px; cursor:pointer;">
            <input type="checkbox" id="tm-train-auto" checked /> Auto-advance
          </label>
        </div>
        <div style="font-size:0.75rem; color:var(--muted);">
          Tap a syllable below to start recording it (3–4 samples each; both "ah" &amp; "uh" for "a"). Tap <strong>Train &amp; Save</strong> when done (automatically stops recording).
        </div>
        <div id="tm-train-grid" style="display:grid; grid-template-columns: repeat(6, 1fr); gap:4px;"></div>
        <div style="display:flex; align-items:center; gap:6px; font-size:0.74rem; color:var(--muted);">
          <span style="white-space:nowrap;">Mic Gate:</span>
          <input type="range" id="tm-mic-gate" min="0.03" max="0.18" step="0.005" value="0.055" style="flex:1;" />
          <div style="width:70px; height:6px; background:#27272a; border-radius:3px; overflow:hidden;">
            <div id="tm-vu-bar" style="width:0%; height:100%; background:#22c55e; transition:width 0.04s;"></div>
          </div>
        </div>
        <div style="display:grid; grid-template-columns: 1.3fr 1fr 1fr 0.8fr; gap:5px;">
          <button type="button" class="btn btn-primary" id="tm-train-model-btn" style="padding:6px 4px; font-size:0.78rem;" onclick="runOnsetCnnTraining()">Train &amp; Save</button>
          <button type="button" class="btn" id="tm-clear-single-btn" style="padding:6px 4px; font-size:0.75rem;" onclick="resetSelectedCnnClass()">Clear Ta</button>
          <button type="button" class="btn" style="padding:6px 4px; font-size:0.75rem;" onclick="resetAllCnnSamples()">Clear All</button>
          <button type="button" class="btn" style="padding:6px 4px; font-size:0.75rem;" onclick="toggleVoiceTrainerPanel(false)">Done</button>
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

  if (active && !window.tf && !tfLoadPromise) {
    ensureOnsetCnnReady().catch(() => {});
  }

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
// WebAudio Onset Detector + Rapid-Fire 2D Spectrogram CNN Engine
// ============================================================================
let audioCtx = null;
let micStream = null;
let analyserNode = null;
let acousticLoopId = null;
let isMicRunning = false;
let trainingTargetLabel = null;
let lastSelectedPillLabel = ALL_VOICE_LABELS[0];
let lastLiveSpectrogram = null;
let lastLiveMatchedLabel = null;
let lastLiveWasBuffered = false;

function renderTrainerPills() {
  const grid = document.getElementById('tm-train-grid');
  if (!grid) return;
  grid.innerHTML = ALL_VOICE_LABELS.map(lbl => {
    const count = (cnnSamples[lbl] || []).length;
    const isActivelyRecording = trainingTargetLabel === lbl && isMicRunning;
    const isSelected = lastSelectedPillLabel === lbl;
    const bg = isActivelyRecording ? '#0284c7' : (isSelected ? '#1e3a5f' : (count > 0 ? '#1e293b' : '#18181b'));
    const border = isActivelyRecording ? '#38bdf8' : (isSelected ? '#60a5fa' : (count > 0 ? '#0284c7' : 'var(--border)'));
    const spanStyle = lbl === 'Go' ? 'grid-column: span 6;' : '';
    return `<button type="button" onclick="selectTrainingTarget('${lbl}')" style="${spanStyle} padding:5px 2px; border-radius:5px; border:1px solid ${border}; background:${bg}; color:var(--text); font-size:0.78rem; font-weight:700; cursor:pointer;">${lbl} <span style="color:var(--accent); font-weight:400;">(${count})</span></button>`;
  }).join('');

  const singleBtn = document.getElementById('tm-clear-single-btn');
  if (singleBtn) {
    const activeLbl = trainingTargetLabel || lastSelectedPillLabel || ALL_VOICE_LABELS[0];
    const activeCount = (cnnSamples[activeLbl] || []).length;
    singleBtn.textContent = `Clear ${activeLbl}`;
    singleBtn.disabled = activeCount === 0;
  }
}

async function toggleVoiceTrainerPanel(forceOpen = null) {
  const panel = document.getElementById('tm-trainer-panel');
  const fixBar = document.getElementById('tm-quick-fix-bar');
  if (!panel) return;
  const shouldOpen = forceOpen !== null ? forceOpen : panel.classList.contains('hidden');
  panel.classList.toggle('hidden', !shouldOpen);
  if (shouldOpen) {
    if (fixBar) fixBar.classList.add('hidden');
    // Stop any live mic when opening trainer so nothing records until user taps a syllable pill
    if (isMicRunning) stopOnsetAudioEngine();
    trainingTargetLabel = null;
    await ensureOnsetCnnReady();
    renderTrainerPills();
    const fb = document.getElementById('tm-feedback');
    if (fb) {
      fb.style.color = 'var(--muted)';
      fb.textContent = 'Tap any syllable pill below to start recording it.';
    }
  } else {
    trainingTargetLabel = null;
    if (isMicRunning) stopOnsetAudioEngine();
    renderTrainerPills();
  }
}

function selectTrainingTarget(lbl) {
  // Tapping the currently recording pill again pauses recording without leaving the trainer
  if (trainingTargetLabel === lbl && isMicRunning) {
    trainingTargetLabel = null;
    stopOnsetAudioEngine();
    renderTrainerPills();
    const fb = document.getElementById('tm-feedback');
    if (fb) {
      fb.style.color = 'var(--muted)';
      fb.textContent = 'Paused recording. Tap a syllable pill to resume or tap Train & Save.';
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
  if (!isMicRunning) startOnsetAudioEngine();
}

function resetSelectedCnnClass() {
  const lbl = trainingTargetLabel || lastSelectedPillLabel || ALL_VOICE_LABELS[0];
  delete cnnSamples[lbl];
  saveCnnSamplesToStorage();
  renderTrainerPills();
  const fb = document.getElementById('tm-feedback');
  if (fb) {
    fb.style.color = 'var(--accent)';
    fb.textContent = `Cleared "${lbl}". Tap "${lbl}" to record new samples.`;
  }
}

async function resetAllCnnSamples() {
  trainingTargetLabel = null;
  if (isMicRunning) stopOnsetAudioEngine();
  await clearAllCnnData();
  renderTrainerPills();
  const fb = document.getElementById('tm-feedback');
  if (fb) { fb.style.color = 'var(--muted)'; fb.textContent = 'Cleared all samples and neural model.'; }
}

async function runOnsetCnnTraining() {
  // Immediately stop training mic so no stray speech or button-tap sounds record during/after training
  trainingTargetLabel = null;
  if (isMicRunning) stopOnsetAudioEngine();
  renderTrainerPills();

  const fb = document.getElementById('tm-feedback');
  const btn = document.getElementById('tm-train-model-btn');
  if (btn) btn.disabled = true;
  try {
    await trainOnsetCnnModel((ep, total, logs) => {
      if (fb) {
        fb.style.color = 'var(--accent)';
        const acc = logs && logs.acc !== undefined ? ` (${Math.round(logs.acc * 100)}% acc)` : '';
        fb.textContent = `Training Onset CNN: ${ep}/${total}${acc}...`;
      }
    });
    if (fb) {
      fb.style.color = 'var(--good)';
      fb.textContent = 'Onset CNN trained & saved (mic stopped)! Tap Done or Mic.';
    }
  } catch (err) {
    if (fb) { fb.style.color = 'var(--bad)'; fb.textContent = err.message || 'Training failed.'; }
  } finally {
    if (btn) btn.disabled = false;
  }
}

function applyQuickVoiceCorrection(correctLabel) {
  if (!lastLiveSpectrogram) return;
  if (!cnnSamples[correctLabel]) cnnSamples[correctLabel] = [];
  cnnSamples[correctLabel].push(lastLiveSpectrogram);
  saveCnnSamplesToStorage();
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

  lastLiveSpectrogram = null;
  lastLiveMatchedLabel = null;
  const fixBar = document.getElementById('tm-quick-fix-bar');
  if (fixBar) fixBar.classList.add('hidden');
  const fb = document.getElementById('tm-feedback');
  if (fb) {
    fb.style.color = 'var(--good)';
    fb.textContent = `Fixed → ${correctLabel} (sample saved; re-train anytime to update CNN)!`;
  }
}

function showQuickFixBar(matchedLabel) {
  const fixBar = document.getElementById('tm-quick-fix-bar');
  if (!fixBar || !lastLiveSpectrogram) return;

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
      <span>Wrong? Tap the syllable you actually said:</span>
      <button type="button" onclick="document.getElementById('tm-quick-fix-bar').classList.add('hidden')" style="background:none; border:none; color:var(--muted); cursor:pointer; font-size:0.8rem;">✕</button>
    </div>
    ${gridHtml}
  `;
  fixBar.classList.remove('hidden');
}

async function toggleOnsetCnnMic() {
  if (isMicRunning) {
    trainingTargetLabel = null;
    stopOnsetAudioEngine();
    renderTrainerPills();
    return;
  }
  await ensureOnsetCnnReady();
  if (!cnnModel) {
    await toggleVoiceTrainerPanel(true);
    const fb = document.getElementById('tm-feedback');
    if (fb) {
      fb.style.color = 'var(--accent)';
      fb.textContent = 'Record samples & tap "Train & Save" first!';
    }
    return;
  }
  const panel = document.getElementById('tm-trainer-panel');
  if (panel) panel.classList.add('hidden');
  trainingTargetLabel = null;
  startOnsetAudioEngine();
}

async function startOnsetAudioEngine() {
  const fb = document.getElementById('tm-feedback');
  try {
    micStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false }
    });
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    audioCtx = new AudioCtx();
    const source = audioCtx.createMediaStreamSource(micStream);
    analyserNode = audioCtx.createAnalyser();
    analyserNode.fftSize = 1024;
    analyserNode.smoothingTimeConstant = 0.15;
    source.connect(analyserNode);

    isMicRunning = true;
    const btn = document.getElementById('tm-mic-btn');
    if (btn) { btn.classList.add('listening'); btn.textContent = 'Stop'; }

    const freqData = new Uint8Array(analyserNode.frequencyBinCount);
    const timeData = new Uint8Array(analyserNode.fftSize);

    const preRoll = [];
    let capturedFrames = [];
    let voicedFrames = 0;
    let inSyllable = false;
    let silenceFrames = 0;
    let cooldownFrames = 0;
    let noiseFloor = 0.025;
    let calibrationFrames = 18;

    function processAudioFrame() {
      if (!isMicRunning || !analyserNode) return;
      analyserNode.getByteTimeDomainData(timeData);
      analyserNode.getByteFrequencyData(freqData);

      let sumSq = 0;
      for (let i = 0; i < timeData.length; i++) {
        const norm = (timeData[i] - 128) / 128;
        sumSq += norm * norm;
      }
      const rms = Math.sqrt(sumSq / timeData.length);

      const gateSlider = document.getElementById('tm-mic-gate');
      const minGate = gateSlider ? parseFloat(gateSlider.value) : 0.055;
      const startThresh = Math.max(minGate, noiseFloor * 2.8);
      const stopThresh = startThresh * 0.65;

      const vu = document.getElementById('tm-vu-bar');
      if (vu) {
        vu.style.width = `${Math.min(100, Math.round(rms * 400))}%`;
        vu.style.background = rms > startThresh ? '#22c55e' : '#52525b';
      }

      const bands = new Array(SPEC_FREQ_BINS).fill(0);
      for (let b = 0; b < SPEC_FREQ_BINS; b++) {
        const lo = Math.floor(3 + Math.pow(b / SPEC_FREQ_BINS, 1.45) * 175);
        const hi = Math.max(lo + 1, Math.floor(3 + Math.pow((b + 1) / SPEC_FREQ_BINS, 1.45) * 175));
        let acc = 0;
        for (let k = lo; k < hi && k < freqData.length; k++) acc += freqData[k];
        bands[b] = acc / (hi - lo);
      }

      if (calibrationFrames > 0) {
        noiseFloor = noiseFloor * 0.8 + rms * 0.2;
        calibrationFrames--;
        acousticLoopId = requestAnimationFrame(processAudioFrame);
        return;
      }

      if (cooldownFrames > 0) {
        cooldownFrames--;
        acousticLoopId = requestAnimationFrame(processAudioFrame);
        return;
      }

      if (!inSyllable) {
        if (rms < startThresh * 0.6) {
          noiseFloor = Math.max(0.015, noiseFloor * 0.96 + rms * 0.04);
        }
        preRoll.push(bands);
        if (preRoll.length > 3) preRoll.shift();

        if (rms > startThresh) {
          inSyllable = true;
          silenceFrames = 0;
          voicedFrames = 1;
          capturedFrames = [...preRoll, bands];
        }
      } else {
        capturedFrames.push(bands);
        if (rms > stopThresh) {
          voicedFrames++;
          silenceFrames = 0;
        } else {
          silenceFrames++;
        }

        if ((silenceFrames >= 3 && capturedFrames.length >= 6) || capturedFrames.length >= 24) {
          if (voicedFrames >= 5) {
            const spec = buildOnsetAlignedSpectrogram(capturedFrames);
            if (spec) onCapturedOnsetSpectrogram(spec);
          }
          inSyllable = false;
          capturedFrames = [];
          voicedFrames = 0;
          silenceFrames = 0;
          preRoll.length = 0;
          cooldownFrames = 4;
        }
      }

      acousticLoopId = requestAnimationFrame(processAudioFrame);
    }

    if (fb && !trainingTargetLabel) {
      fb.style.color = 'var(--muted)';
      fb.textContent = 'Onset CNN mic active — speak single or rapid-fire syllables...';
    }
    acousticLoopId = requestAnimationFrame(processAudioFrame);
  } catch (err) {
    if (fb) { fb.style.color = 'var(--bad)'; fb.textContent = 'Microphone access denied or unavailable.'; }
  }
}

function stopOnsetAudioEngine() {
  isMicRunning = false;
  if (acousticLoopId) {
    cancelAnimationFrame(acousticLoopId);
    acousticLoopId = null;
  }
  if (micStream) {
    micStream.getTracks().forEach(t => t.stop());
    micStream = null;
  }
  if (audioCtx) {
    audioCtx.close().catch(() => {});
    audioCtx = null;
  }
  analyserNode = null;
  const btn = document.getElementById('tm-mic-btn');
  if (btn) { btn.classList.remove('listening'); btn.textContent = 'Mic'; }
  const vu = document.getElementById('tm-vu-bar');
  if (vu) vu.style.width = '0%';
}

function onCapturedOnsetSpectrogram(spec) {
  if (!spec || !isTurningMode()) return;
  const fb = document.getElementById('tm-feedback');

  if (trainingTargetLabel) {
    if (!cnnSamples[trainingTargetLabel]) cnnSamples[trainingTargetLabel] = [];
    cnnSamples[trainingTargetLabel].push(spec);
    saveCnnSamplesToStorage();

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
        : `Saved "${savedLbl}" (${cnnSamples[savedLbl].length} total) — tap "${savedLbl}" to pause or Train & Save.`;
    }
    return;
  }

  const pred = predictOnsetSpectrogram(spec);
  if (!pred || pred.confidence < 0.55) {
    if (fb) {
      fb.style.color = 'var(--muted)';
      fb.textContent = pred
        ? `Low confidence (${pred.label} ${Math.round(pred.confidence * 100)}%) — tap what you said:`
        : 'Train & Save model first.';
    }
    lastLiveSpectrogram = spec;
    lastLiveMatchedLabel = null;
    showQuickFixBar(null);
    return;
  }

  const execMode = document.getElementById('tm-exec-mode')?.value || 'immediate';
  lastLiveSpectrogram = spec;
  lastLiveMatchedLabel = pred.label;
  lastLiveWasBuffered = execMode === 'buffered';

  if (pred.label === 'Go') {
    if (execMode === 'buffered') applyBufferedTurns();
    if (fb) { fb.style.color = 'var(--good)'; fb.textContent = `CNN Match: Go (${Math.round(pred.confidence * 100)}%)`; }
    showQuickFixBar('Go');
    return;
  }

  const moves = parseMoveNotationString(pred.label);
  if (moves.length > 0) {
    handleTurnModeInput(moves[0]);
    if (fb) {
      fb.style.color = 'var(--good)';
      fb.textContent = `CNN Match: ${pred.label} (${Math.round(pred.confidence * 100)}%)`;
    }
    showQuickFixBar(pred.label);
  }
}
